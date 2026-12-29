'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import type { LinkKind, LinkState } from './link';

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
