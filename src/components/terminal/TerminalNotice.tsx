'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import type { LinkKind, LinkState } from './link';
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

/** What is said over a terminal, or a machine's logs, that stopped: why, and what to do. */
export function TerminalNotice({ state, kind = 'shell', onSettings, onRetry }: { state: LinkState; kind?: LinkKind; onSettings: () => void; onRetry: () => void }) {
  const { t } = useI18n();
  if (state.status === 'error') {
    return (
      <div className="ndw-terminal-notice" role="alert">
        <span className="ndw-terminal-notice-text">{t(state.message, { fingerprint: state.fingerprint ?? '' })}</span>
        <span className="ndw-terminal-notice-actions">
          {['hostKeyChanged', 'authFailed', 'notConfigured', 'unreachable', 'timeout'].includes(state.code) && <Button onClick={onSettings}>{t('widgets.terminal.machineSettings')}</Button>}
          <Button variant="primary" onClick={onRetry}>{t('widgets.terminal.retry')}</Button>
        </span>
      </div>
    );
  }
  if (state.status !== 'ended') return null;
  return (
    <div className="ndw-terminal-notice">
      <span className="ndw-terminal-notice-text">{t(kind === 'shell' ? 'widgets.terminal.endedText' : state.silent ? 'terminal.logs.none' : 'terminal.logs.ended')}</span>
      <Button variant="primary" onClick={onRetry}>{t(kind === 'shell' ? 'widgets.terminal.newSession' : 'widgets.terminal.retry')}</Button>
    </div>
  );
}
