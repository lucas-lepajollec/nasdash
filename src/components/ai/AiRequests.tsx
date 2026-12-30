'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useHidden } from '@/hooks/useHidden';
import { useI18n } from '@/i18n/I18nProvider';
import type { McpRequest } from '@/lib/mcp/areas';
import { usePages } from '@/providers/PagesProvider';
import { useAiRequests } from './useAiRequests';
import { requestText } from './words';

/** One thing an AI wants to do, and the two answers. */
export function AiRequestLine({ request, className }: { request: McpRequest; className: string }) {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const { answer } = useAiRequests();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 15_000); return () => window.clearInterval(timer); }, []);
  const what = hideIn(requestText(request, t)), minutes = Math.max(1, Math.round((request.until - now) / 60_000));
  return (
    <div className={`nd-ai-request ${className}`}>
      <span className="nd-notif-text"><span className="nd-notif-title">{what}</span><span className="nd-notif-detail">{t('mcp.request.from', { name: request.name, count: minutes })}</span></span>
      <span className="nd-ai-request-answers">
        <Button size="s" aria-label={t('mcp.request.declineNamed', { what })} onClick={() => void answer(request.id, false)}>{t('mcp.request.decline')}</Button>
        <Button size="s" variant="primary" aria-label={t('mcp.request.agreeNamed', { what })} onClick={() => void answer(request.id, true)}>{t('mcp.request.agree')}</Button>
      </span>
    </div>
  );
}

/** Over the page, until answered. Also reads the dashboard again when an AI changed it, so that it is seen as it is built. */
export function AiRequestCards() {
  const { requests, changedAt } = useAiRequests();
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
  return <>{requests.slice(0, 3).map(request => <AiRequestLine key={request.id} request={request} className="nd-toast" />)}</>;
}
