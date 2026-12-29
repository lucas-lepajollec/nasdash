import type { DashboardConfig } from '@/lib/types';
import { proxmoxGuest } from '@/integrations/proxmox/kit';
import { guestMachine, terminalMachines, type TerminalMachine } from './machines';

const GUEST = /^(.+):((?:qemu|lxc)\.\d{1,9})$/;

/**
 * The machine a browser asked for (server only). A guest reached through its
 * Proxmox server is looked up in what Proxmox itself lists: which server it is
 * on now is never taken from the request.
 */
export async function findTerminalMachine(config: DashboardConfig, id: string): Promise<TerminalMachine | undefined> {
  const own = terminalMachines(config).find(machine => machine.id === id);
  if (own) return own;
  const [, integrationId, target] = GUEST.exec(id) ?? [];
  const instance = config.integrations?.find(item => item.id === integrationId && item.type === 'proxmox');
  if (!instance || !config.guestAccess?.some(access => access.integrationId === integrationId)) return undefined;
  const guest = await proxmoxGuest(instance, target).catch(() => undefined);
  return guest && guestMachine(config, instance.id, guest);
}
