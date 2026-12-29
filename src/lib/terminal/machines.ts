import type { DashboardConfig, DeviceSsh } from '@/lib/types';
import type { ProxmoxGuest } from '@/lib/widgetData/contracts';

/** A machine the terminal reaches: one of the user's machines, a Proxmox server, or a guest of one. */
export interface TerminalMachine {
  id: string;
  name: string;
  icon: string;
  ssh: DeviceSsh;
  /** Set for Proxmox: which connection, and which of its guests or servers (`node.pve`). */
  guest?: { integrationId: string; id: string };
  /** A guest reached from inside its Proxmox server, whose own access (`accessId`) serves them all. */
  through?: { kind: ProxmoxGuest['kind']; vmid: number; accessId: string };
}

type Access = Pick<DashboardConfig, 'devices' | 'guestAccess'> | null | undefined;

export const guestAccessId = (integrationId: string, guest: string) => `${integrationId}:${guest}`;
/** What a Proxmox server is called where its guests are `qemu.100` and `lxc.101`. */
export const nodeTarget = (node: string) => `node.${node}`;
export const isNodeTarget = (guest: string) => guest.startsWith('node.');

const iconOf = (guest: string) => (isNodeTarget(guest) ? 'lucide:Server' : guest.startsWith('lxc.') ? 'lucide:Box' : 'lucide:Monitor');

/** Every machine with an access of its own: the user's machines, Proxmox's servers, then its guests, by name. */
export function terminalMachines(config: Access): TerminalMachine[] {
  const own = (config?.devices ?? []).flatMap(({ id, name, icon, ssh }): TerminalMachine[] => (ssh ? [{ id, name, icon, ssh }] : []));
  const guests = (config?.guestAccess ?? []).map(({ id, integrationId, guest, name, ssh }): TerminalMachine => ({ id, name, icon: iconOf(guest), ssh, guest: { integrationId, id: guest } }));
  return [...own, ...guests.sort((a, b) => Number(isNodeTarget(b.guest!.id)) - Number(isNodeTarget(a.guest!.id)) || a.name.localeCompare(b.name, undefined, { numeric: true }))];
}

/** The machine of a Proxmox guest: through its own access when it has one, through its server otherwise. */
export function guestMachine(config: Access, integrationId: string, guest: Pick<ProxmoxGuest, 'id' | 'name' | 'kind' | 'vmid' | 'node'>): TerminalMachine | undefined {
  const id = guestAccessId(integrationId, guest.id);
  const own = terminalMachines(config).find(machine => machine.id === id);
  if (own) return own;
  const server = config?.guestAccess?.find(access => access.id === guestAccessId(integrationId, nodeTarget(guest.node)));
  return server && { id, name: guest.name, icon: iconOf(guest.id), ssh: server.ssh, guest: { integrationId, id: guest.id }, through: { kind: guest.kind, vmid: guest.vmid, accessId: server.id } };
}
