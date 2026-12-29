'use client';

import React, { useEffect, useImperativeHandle, useRef } from 'react';
import type { Terminal } from '@xterm/xterm';
import '@xterm/xterm/css/xterm.css';
import { TerminalLink, type LinkState } from './link';
import { createDemoShell, type DemoMachine } from './demoShell';
import { goesOnAlone, stopsNasDash, typedLine, WRAP_KEYS, wrapped } from './selfStop';
import { terminalScroll } from './terminalScroll';

export interface TerminalPaneHandle {
  reconnect(): void;
  close(): void;
  focus(): void;
  /** The command held back (`onHeld`): run as it is, or rewritten on its line to go on without this terminal. */
  runHeld(): void;
  wrapHeld(): void;
}

/** `asked`: a command that would stop NasDash waits; `wrapped`: rewritten, it waits for Enter. */
export type Held = 'asked' | 'wrapped' | null;

/** The page's colours and monospace font, read where the terminal is drawn. */
function themeOf(element: HTMLElement) {
  const style = getComputedStyle(element);
  const value = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const text = value('--nd-text', '#e6e6e6');
  const accent = value('--nd-accent', '#5ec8d8');
  return {
    fontFamily: `${value('--font-geist-mono', '')}${value('--font-geist-mono', '') ? ', ' : ''}ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`,
    theme: {
      background: '#00000000',
      foreground: text,
      cursor: accent,
      cursorAccent: value('--nd-bg-surface', '#111'),
      selectionBackground: `color-mix(in srgb, ${accent} 35%, transparent)`,
    },
  };
}

/** The line the cursor is on, whole when it wraps, with its prompt. */
function currentLine(term: Terminal): string {
  const buffer = term.buffer.active;
  let row = buffer.baseY + buffer.cursorY;
  while (row > 0 && buffer.getLine(row)?.isWrapped) row--;
  let text = buffer.getLine(row)?.translateToString(true) ?? '';
  while (buffer.getLine(++row)?.isWrapped) text += buffer.getLine(row)!.translateToString(true);
  return text;
}

/**
 * One machine's terminal: an xterm.js view joined to its shell on the server,
 * or, in the public demo, to a simulated shell in the browser. It stays
 * mounted while another machine is shown, so switching back finds it as it was.
 */
export const TerminalPane = React.forwardRef<TerminalPaneHandle, {
  deviceId: string;
  machine: DemoMachine;
  demo: boolean;
  active: boolean;
  /** Raised each time the machine is picked: the terminal then takes the keyboard. */
  focusRequest: number;
  /** On: new output brings the view to the last line. Off: the view stays where it is. */
  autoScroll: boolean;
  /** Scrolled up by hand (off) or back to the last line (on). */
  onAutoScrollChange: (value: boolean) => void;
  onState: (state: LinkState) => void;
  /** A command that would stop NasDash, and this terminal with it, waits for a decision. */
  onHeld: (held: Held) => void;
}>(function TerminalPane({ deviceId, machine, demo, active, focusRequest, autoScroll, onAutoScrollChange, onState, onHeld }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const fitRef = useRef<{ fit(): void } | null>(null);
  const link = useRef<TerminalLink | null>(null);
  const restart = useRef<() => void>(() => {});
  const stateRef = useRef(onState);
  useEffect(() => { stateRef.current = onState; }, [onState]);
  const machineRef = useRef(machine);
  const heldRef = useRef(onHeld);
  useEffect(() => { heldRef.current = onHeld; }, [onHeld]);
  const send = useRef<(data: string) => void>(() => {});
  const typed = useRef('');
  const followRef = useRef(autoScroll);
  const followChangeRef = useRef(onAutoScrollChange);
  useEffect(() => { followChangeRef.current = onAutoScrollChange; }, [onAutoScrollChange]);
  useEffect(() => {
    followRef.current = autoScroll;
    if (autoScroll) terminal.current?.scrollToBottom();
  }, [autoScroll]);

  useImperativeHandle(ref, () => ({
    reconnect: () => restart.current(),
    close: () => { void link.current?.close(); },
    focus: () => terminal.current?.focus(),
    runHeld: () => { typed.current = ''; send.current('\r'); heldRef.current(null); terminal.current?.focus(); },
    wrapHeld: () => {
      // The demo's little shell only knows how to erase.
      send.current(demo ? '\x7f'.repeat(typed.current.length) + wrapped(typed.current) : WRAP_KEYS);
      typed.current = wrapped(typed.current);
      heldRef.current('wrapped');
      terminal.current?.focus();
    },
  }), [demo]);

  useEffect(() => {
    let disposed = false;
    let observer: ResizeObserver | null = null;
    let stopScroll = () => {};
    void Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]).then(([{ Terminal }, { FitAddon }]) => {
      const element = host.current;
      if (disposed || !element) return;
      const { fontFamily, theme } = themeOf(element);
      const term = new Terminal({ fontFamily, fontSize: 13, lineHeight: 1.15, cursorBlink: true, allowTransparency: true, scrollback: 5000, theme });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(element);
      terminal.current = term;
      fitRef.current = fit;
      // Output either follows the last line or leaves the view where it is.
      const show = (text: string) => {
        const kept = followRef.current ? null : term.buffer.active.viewportY;
        term.write(text, () => {
          if (disposed) return;
          if (kept === null) term.scrollToBottom();
          else if (term.buffer.active.viewportY !== kept) term.scrollToLine(kept);
        });
      };
      // Scrolling up by hand stops following; back at the last line, it follows again.
      stopScroll = terminalScroll(element, term, () => {
        const buffer = term.buffer.active;
        const atEnd = buffer.viewportY >= buffer.baseY;
        if (atEnd !== followRef.current) followChangeRef.current(atEnd);
      });
      const refit = () => { if (element.offsetWidth > 0) { try { fit.fit(); } catch { /* not laid out yet */ } } };
      refit();
      observer = new ResizeObserver(refit);
      observer.observe(element);

      let title = '';
      term.onTitleChange(next => { title = next; });
      /** What is typed goes to the shell, except the Enter of a command that would stop NasDash. */
      const type = (data: string) => {
        // The screen may still show the line as it was before it was prepared.
        if (data === '\r' && term.buffer.active.type === 'normal' && !goesOnAlone(typed.current) && [typed.current, currentLine(term)].some(line => stopsNasDash(line, `${title}\n${currentLine(term)}`))) { heldRef.current('asked'); return; }
        typed.current = typedLine(typed.current, data);
        heldRef.current(null);
        send.current(data);
      };

      if (demo) {
        let shell = createDemoShell(machineRef.current);
        const begin = () => { shell = createDemoShell(machineRef.current); term.reset(); show(shell.banner); stateRef.current({ status: 'open' }); };
        restart.current = begin;
        link.current = null;
        send.current = data => {
          if (shell.ended) return;
          show(shell.write(data));
          if (shell.ended) stateRef.current({ status: 'ended' });
        };
        term.onData(type);
        begin();
        return;
      }

      const live = new TerminalLink(deviceId, { write: show, reset: () => term.reset() }, state => stateRef.current(state));
      link.current = live;
      restart.current = () => void live.open();
      send.current = data => live.input(data);
      term.onData(type);
      term.onResize(({ cols, rows }) => live.resize(cols, rows));
      live.start(term.cols, term.rows);
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      stopScroll();
      link.current?.dispose();
      link.current = null;
      const gone = terminal.current;
      terminal.current = null;
      // xterm measures itself just after it opens: let go at once, it would fail on what is no longer there.
      gone?.element?.remove();
      window.setTimeout(() => gone?.dispose(), 50);
    };
  }, [deviceId, demo]);

  // Shown again: it fits the size it has now.
  useEffect(() => {
    if (!active) return;
    const frame = requestAnimationFrame(() => { try { fitRef.current?.fit(); } catch { /* not laid out yet */ } });
    return () => cancelAnimationFrame(frame);
  }, [active]);

  // Picked from the list: it takes the keyboard (once it exists). Never on the page's first display.
  useEffect(() => {
    if (!active || !focusRequest) return;
    let tries = 0;
    let frame = 0;
    const grab = () => {
      if (terminal.current) { terminal.current.focus(); return; }
      if (tries++ < 60) frame = requestAnimationFrame(grab);
    };
    grab();
    return () => cancelAnimationFrame(frame);
  }, [active, focusRequest]);

  return <div ref={host} className="ndw-terminal-screen" hidden={!active} data-no-widget-drag />;
});
