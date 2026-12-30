'use client';

import { useCallback } from 'react';
import useSWR from 'swr';
import { useConfig } from '@/hooks/useConfig';
import type { McpRequest } from '@/lib/mcp/areas';

interface Feed { enabled: boolean; requests: McpRequest[]; changedAt: number }

/** What AIs wait for, shared by everything that shows it. Administrators only; asked often only once an AI may be there. */
export function useAiRequests() {
  const { user, authLoading } = useConfig();
  const allowed = !authLoading && user?.role === 'admin' && !user.isAnonymous;
  const { data, mutate } = useSWR<Feed>(allowed ? '/api/mcp/requests' : null, async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    return await response.json() as Feed;
  }, { refreshInterval: latest => (latest?.enabled ? 4_000 : 20_000), dedupingInterval: 1_500 });
  /** Agrees or declines. The message to show when it could not be answered any more. */
  const answer = useCallback(async (id: string, agreed: boolean): Promise<string | null> => {
    void mutate(current => current && { ...current, requests: current.requests.filter(request => request.id !== id) }, { revalidate: false });
    const response = await fetch('/api/mcp/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer: id, agreed }) }).catch(() => null);
    const body = response?.ok ? null : await response?.json().catch(() => null) as { error?: string } | null;
    void mutate();
    return response?.ok ? null : body?.error ?? 'widgets.error.network';
  }, [mutate]);
  /** Looks at once: the feature was just turned on, or off. */
  const look = useCallback(() => { void mutate(); }, [mutate]);
  return { requests: data?.requests ?? [], changedAt: data?.changedAt ?? 0, answer, look };
}
