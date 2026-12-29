'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { useConfig } from '@/hooks/useConfig';
import { guestAccessId, guestMachine, isNodeTarget, terminalMachines, type TerminalMachine } from '@/lib/terminal/machines';
import type { ProxmoxGuest, ProxmoxSummary } from '@/lib/widgetData/contracts';

/** What a Proxmox connection lists, read as its widgets do (administrators only: outside any widget). */
export async function readProxmox(integrationId: string): Promise<ProxmoxSummary> {
  const query = new URLSearchParams({ widget: 'proxmox-guests', widgetId: 'terminal', draft: JSON.stringify({ integrationId }) });
  const response = await fetch(`/api/widgets/kit?${query}`);
  const answer = await response.json().catch(() => null) as (ProxmoxSummary & { error?: string }) | null;
  if (!response.ok || !answer) throw new Error(answer?.error ?? 'widgets.error.network');
  return answer;
}

/** The last list of each connection: a Proxmox that stops answering for a moment closes no terminal. */
const last = new Map<string, readonly ProxmoxGuest[]>();

/**
 * Every machine the terminal can open: those with an access of their own,
 * then the running containers of the Proxmox servers NasDash may enter. A
 * virtual machine keeps needing its own: its server cannot give a shell on it.
 */
export function useServerMachines(wanted: boolean, isVisible: boolean): { machines: TerminalMachine[]; loading: boolean; hasServers: boolean } {
  const { config, user } = useConfig();
  // Nothing is asked before the terminal is first on screen.
  const [seen, setSeen] = useState(isVisible);
  if (isVisible && !seen) setSeen(true);
  // An access to the logs alone opens no terminal.
  const own = terminalMachines(config).filter(machine => !machine.ssh.only);
  const connections = [...new Set((config?.guestAccess ?? []).filter(access => isNodeTarget(access.guest) && !access.ssh.only).map(access => access.integrationId))];
  const hasServers = connections.length > 0, enabled = wanted && hasServers && user?.role === 'admin';
  const { data } = useSWR(enabled && seen ? ['terminal-guests', ...connections] : null, () => Promise.all(connections.map(async integrationId => {
    try { last.set(integrationId, (await readProxmox(integrationId)).guests); } catch { /* the list known before */ }
    return { integrationId, guests: last.get(integrationId) ?? [] };
  })), { refreshInterval: isVisible ? 30_000 : 0, revalidateOnFocus: false });
  const inside = enabled ? (data ?? []).flatMap(({ integrationId, guests }) => guests
    .filter(guest => guest.kind === 'lxc' && guest.state === 'running' && !own.some(machine => machine.id === guestAccessId(integrationId, guest.id)))
    .flatMap(guest => guestMachine(config, integrationId, guest) ?? [])) : [];
  return { machines: [...own, ...inside], loading: enabled && !data, hasServers };
}
