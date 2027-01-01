'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useHidden } from '@/hooks/useHidden';
import { useI18n } from '@/i18n/I18nProvider';
import type { McpRequest } from '@/lib/mcp/areas';
import { usePages } from '@/providers/PagesProvider';
import { AiChanges, AiRequestDialog } from './AiAnswer';
import { useAiRequests, useRequestsShown } from './useAiRequests';
import { requestText } from './words';

/** One thing an AI waits for: the two answers of an action, or a way to the window of its question. */
export function AiRequestLine({ request, className }: { request: McpRequest; className: string }) {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const { answer } = useAiRequests();
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 15_000); return () => window.clearInterval(timer); }, []);
  const what = hideIn(requestText(request, t)), minutes = Math.max(1, Math.round((request.until - now) / 60_000));
  const detail = request.kind === 'deed' ? t('mcp.request.from', { name: request.name, count: minutes }) : request.kind === 'join' ? (request.machine ? t('mcp.join.from', { machine: request.machine }) : t('mcp.join.unknown')) : t('mcp.ask.from', { name: request.name });
  return (
    <div className={`nd-ai-request ${request.changes?.length ? 'has-changes' : ''} ${className}`}>
      <span className="nd-notif-text"><span className="nd-notif-title">{what}</span><span className="nd-notif-detail">{detail}</span></span>
      {request.changes && <AiChanges changes={request.changes} most={5} />}
      <span className="nd-ai-request-answers">
        {request.kind === 'deed' ? <>
          <Button size="s" aria-label={t('mcp.request.declineNamed', { what })} onClick={() => void answer(request.id, false)}>{t('mcp.request.decline')}</Button>
          <Button size="s" variant="primary" aria-label={t('mcp.request.agreeNamed', { what })} onClick={() => void answer(request.id, true)}>{t('mcp.request.agree')}</Button>
        </> : <Button size="s" variant="primary" aria-label={t('mcp.ask.openNamed', { what })} onClick={() => setOpen(true)}>{t(request.kind === 'join' ? 'mcp.join.look' : 'mcp.ask.open')}</Button>}
      </span>
      {open && <AiRequestDialog request={request} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Over the page, until answered. Also reads the dashboard again when an AI changed it, so that it is seen as it is built. */
export function AiRequestCards() {
  const { requests, changedAt } = useAiRequests();
  const elsewhere = useRequestsShown();
  const { refresh } = useConfig();
  const { refreshPages, editing } = usePages();
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (seen.current === null) { if (changedAt) seen.current = changedAt; else seen.current = 0; return; }
    if (changedAt <= seen.current || editing) return;
    seen.current = changedAt;
    void refresh();
    void refreshPages();
  }, [changedAt, editing, refresh, refreshPages]);
  if (elsewhere) return null;
  return <>{requests.slice(0, 3).map(request => <AiRequestLine key={request.id} request={request} className="nd-toast" />)}</>;
}
