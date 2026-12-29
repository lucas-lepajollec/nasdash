import type { ProxmoxAction } from '@/lib/widgetData/contracts';

/**
 * What NasDash itself accepts to do on a Proxmox connection, whatever its
 * token may do: chosen on the connection, nothing by default. Each level
 * holds the ones before it. Checked by the server on every action
 * (`kit.ts`); the interface only leaves out what would be refused.
 */
export const PROXMOX_LEVELS = ['read', 'power', 'save', 'restore'] as const;
export type ProxmoxLevel = (typeof PROXMOX_LEVELS)[number];
type Settings = Record<string, string | undefined> | undefined;

export const levelOf = (settings: Settings): ProxmoxLevel => PROXMOX_LEVELS.find(level => level === settings?.access) ?? 'read';
export const reaches = (settings: Settings, level: ProxmoxLevel) => PROXMOX_LEVELS.indexOf(levelOf(settings)) >= PROXMOX_LEVELS.indexOf(level);

/** The level an action needs, and whether it stops a machine or loses something: refused on a protected one. */
export const PROXMOX_ACTIONS: Record<ProxmoxAction, { level: ProxmoxLevel; risky: boolean }> = {
  start: { level: 'power', risky: false },
  shutdown: { level: 'power', risky: true },
  reboot: { level: 'power', risky: true },
  stop: { level: 'power', risky: true },
  snapshot: { level: 'save', risky: false },
  backup: { level: 'save', risky: false },
  rollback: { level: 'restore', risky: true },
  forget: { level: 'restore', risky: true },
};

/** The machines an administrator protected against accidents: `lxc.101,qemu.100` on their connection. */
export const protectedGuests = (settings: Settings) => (settings?.protected ?? '').split(',').filter(Boolean);
export const isProtected = (settings: Settings, guest: string) => protectedGuests(settings).includes(guest);
export const withProtection = (settings: Settings, guest: string, on: boolean) => [...protectedGuests(settings).filter(id => id !== guest), ...(on ? [guest] : [])].join(',');
