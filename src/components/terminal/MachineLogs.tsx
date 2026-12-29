'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TerminalMachine } from '@/lib/terminal/machines';
import { demoJournal } from './demoShell';
import { TerminalLink, type LinkState } from './link';
import { logStream, type LogLine } from './logText';
import { LogView, type LogLook } from './LogView';
import { TerminalNotice } from './TerminalNotice';

/** Wide enough for what cuts its lines to the window it is given. */
const COLUMNS = 240, ROWS = 50;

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
  const { id, name, ssh: { address, username } } = machine;
  useEffect(() => {
    const stream = logStream(), write = (text: string) => setLines(stream.write(text));
    if (demo) return demoJournal({ name, address, username }, write);
    const link = new TerminalLink(id, { write, reset: () => setLines(stream.reset()) }, next => { if (next.status === 'ended') setLines(stream.end()); setState(next); }, 'logs');
    retry.current = () => void link.open();
    link.start(COLUMNS, ROWS);
    return () => link.dispose();
  }, [id, demo, name, address, username]);
  return (
    <>
      <span className="ndw-terminal-sr" role="status">{t(`widgets.terminal.status.${state.status}`)}</span>
      <LogView lines={lines} look={look} empty={state.status === 'connecting' ? t('widgets.terminal.status.connecting') : t('Aucun log disponible')}
        over={<TerminalNotice state={state} kind="logs" onSettings={onSettings} onRetry={() => retry.current()} />} />
    </>
  );
}
