'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TerminalMachine } from '@/lib/terminal/machines';
import { demoJournal } from './demoShell';
import { TerminalLink, type LinkState } from './link';
import { logStream, type LogLine } from './logText';
import { LogsHead, LogView, type LogLook } from './LogView';
import { LogsState, TerminalNotice } from './TerminalNotice';

/** Wide enough for what cuts its lines to the window it is given. */
const COLUMNS = 240, ROWS = 50;
/** A machine that does not answer is asked again by itself, at this pace. */
const AGAIN_MS = 30_000;

/** A machine's system logs, live, inside another widget. Mounted per machine (`key`). */
export function MachineLogs({ machine, demo, look, onSettings }: {
  machine: TerminalMachine;
  demo: boolean;
  look: LogLook;
  /** Opens the machine's access, when that is what went wrong. */
  onSettings: () => void;
}) {
  const { t } = useI18n();
  const [state, setState] = useState<LinkState>({ status: demo ? 'open' : 'connecting' });
  const [lines, setLines] = useState<readonly LogLine[]>([]);
  const retry = useRef<() => void>(() => {});
  const { id, name, ssh: { address, username, port, only } } = machine;
  useEffect(() => {
    const stream = logStream(), write = (text: string) => setLines(stream.write(text));
    if (demo) return demoJournal({ name, address, username }, write);
    const link = new TerminalLink(id, { write, reset: () => setLines(stream.reset()) }, next => { if (next.status === 'ended') setLines(stream.end()); setState(next); }, 'logs');
    retry.current = () => void link.open();
    link.start(COLUMNS, ROWS);
    return () => link.dispose();
    // Another access (its port, what it opens): connected again with it.
  }, [id, demo, name, address, username, port, only]);

  const stopped = state.status === 'ended' || state.status === 'error' ? state : null;
  const away = stopped?.status === 'error' && ['unreachable', 'timeout', 'closed'].includes(stopped.code);
  useEffect(() => {
    if (!stopped || demo) return;
    // Back from the machine, where something was just put right: seen at once.
    const back = () => { if (document.visibilityState === 'visible') retry.current(); };
    const timer = away ? window.setInterval(back, AGAIN_MS) : 0;
    document.addEventListener('visibilitychange', back);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [stopped, away, demo]);

  if (stopped && lines.length === 0) return <><LogsHead /><div className="ndc-box"><LogsState state={stopped} container={Boolean(machine.guest?.id.startsWith('lxc.'))} onSettings={onSettings} onRetry={() => retry.current()} /></div></>;
  return (
    <>
      <span className="ndw-terminal-sr" role="status">{t(`widgets.terminal.status.${state.status}`)}</span>
      <LogView lines={lines} look={look} empty={state.status === 'connecting' ? t('widgets.terminal.status.connecting') : t('Aucun log disponible')}
        over={<TerminalNotice state={state} logs onSettings={onSettings} onRetry={() => retry.current()} />} />
    </>
  );
}
