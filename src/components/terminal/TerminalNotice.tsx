'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { WidgetState } from '@/components/ui/WidgetState';
import type { LinkState } from './link';
import { LOG_FILE } from './selfStop';
import type { Held } from './TerminalPane';

/** Over a command that would stop NasDash from its own terminal: what would happen, and the way to have it finish. */
export function HeldNotice({ held, onRun, onWrap, onCancel }: { held: Exclude<Held, null>; onRun: () => void; onWrap: () => void; onCancel: () => void }) {
  const { t } = useI18n();
  if (held === 'wrapped') return <div className="ndw-terminal-notice" role="status"><span className="ndw-terminal-notice-text">{t('terminal.selfStop.wrapped', { file: LOG_FILE })}</span></div>;
  return (
    <div className="ndw-terminal-notice" role="alert">
      <span className="ndw-terminal-notice-text">{t('terminal.selfStop.text')}</span>
      <span className="ndw-terminal-notice-actions">
        <Button onClick={onCancel}>{t('Annuler')}</Button>
        <Button onClick={onRun}>{t('terminal.selfStop.run')}</Button>
        <Button variant="primary" onClick={onWrap}>{t('terminal.selfStop.wrap')}</Button>
      </span>
    </div>
  );
}

/** What the machine's settings can put right. */
const FROM_SETTINGS = ['hostKeyChanged', 'authFailed', 'notConfigured', 'notInstalled', 'unreachable', 'timeout'];

/** Logs that show nothing: why, and what to do, in their place rather than over them. */
export function LogsState({ state, container, onSettings, onRetry }: { state: LinkState & { status: 'ended' | 'error' }; /** A Proxmox container: its journal often stops for one known reason. */ container: boolean; onSettings: () => void; onRetry: () => void }) {
  const { t } = useI18n();
  const failed = state.status === 'error';
  return (
    <WidgetState title={t(failed ? 'terminal.logs.failed' : 'terminal.logs.noneTitle')} text={failed ? t(state.message, { fingerprint: state.fingerprint ?? '' }) : t(container ? 'terminal.logs.noneContainer' : 'terminal.logs.none')}>
      {(!failed || FROM_SETTINGS.includes(state.code)) && <Button size="s" onClick={onSettings}>{t('widgets.proxmox.access.edit')}</Button>}
      <Button size="s" variant="link" onClick={onRetry}>{t('widgets.terminal.retry')}</Button>
    </WidgetState>
  );
}

/** What is said over a terminal, or under the last lines of a machine's logs, that stopped: why, and what to do. */
export function TerminalNotice({ state, logs = false, onSettings, onRetry }: { state: LinkState; logs?: boolean; onSettings: () => void; onRetry: () => void }) {
  const { t } = useI18n();
  const place = `ndw-terminal-notice ${logs ? 'is-under' : ''}`;
  if (state.status === 'error') {
    return (
      <div className={place} role="alert">
        <span className="ndw-terminal-notice-text">{t(state.message, { fingerprint: state.fingerprint ?? '' })}</span>
        <span className="ndw-terminal-notice-actions">
          {FROM_SETTINGS.includes(state.code) && <Button onClick={onSettings}>{t('widgets.terminal.machineSettings')}</Button>}
          <Button variant="primary" onClick={onRetry}>{t('widgets.terminal.retry')}</Button>
        </span>
      </div>
    );
  }
  if (state.status !== 'ended') return null;
  return (
    <div className={place}>
      <span className="ndw-terminal-notice-text">{t(logs ? 'terminal.logs.ended' : 'widgets.terminal.endedText')}</span>
      <Button variant="primary" onClick={onRetry}>{t(logs ? 'widgets.terminal.retry' : 'widgets.terminal.newSession')}</Button>
    </div>
  );
}
