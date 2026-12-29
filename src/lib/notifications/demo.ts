import type { NotificationChannel } from './channelTypes';
import { DEFAULT_SETTINGS, type NotificationEvent, type NotificationSettings } from './rules';

/** The public demo: what a homelab's week looks like in the bell. Nothing is watched or sent. */
export function demoEvents(time = Date.now()): { events: NotificationEvent[]; unread: number; open: number; seenAt: number } {
  const minute = 60_000, hour = 60 * minute;
  // Moments that hold still: an event that kept being "just now" would be told again at every reading.
  const now = Math.floor(time / (6 * hour)) * 6 * hour;
  const event = (id: string, rule: NotificationEvent['rule'], level: NotificationEvent['level'], name: string, ago: number, rest: Partial<NotificationEvent> = {}): NotificationEvent => ({ id: `demo-${id}`, key: `${rule}:demo-${id}`, rule, level, name, at: now - ago, ...rest });
  const events = [
    event('service', 'service-down', 'critical', 'Readarr', 52 * minute, { detail: 'http://readarr-offline.demo.invalid:8787' }),
    event('late', 'proxmox-late', 'warning', 'dev-box', 26 * hour, { value: 3 }),
    event('container', 'container-stopped', 'warning', 'metube', 3 * hour, { endedAt: now - 3 * hour + 6 * minute }),
    event('failed', 'proxmox-failed', 'warning', 'dev-box', 47 * hour, { once: true, detail: 'job errors' }),
    event('machine', 'machine-offline', 'critical', 'Nova Workstation', 30 * hour, { endedAt: now - 21 * hour }),
    event('disk', 'machine-disk', 'warning', 'Atlas NAS', 74 * hour, { value: 91, detail: 'Data', endedAt: now - 70 * hour }),
    event('power', 'power-battery', 'critical', 'Back-UPS 900', 98 * hour, { value: 88, endedAt: now - 98 * hour + 4 * minute }),
  ];
  return { events, unread: 1, open: 2, seenAt: now - 2 * hour };
}
export const demoChoices = (): { settings: NotificationSettings; channels: NotificationChannel[] } => ({
  settings: structuredClone(DEFAULT_SETTINGS),
  channels: [{ id: 'demo-ntfy', type: 'ntfy', name: 'ntfy', enabled: true, from: 'warning', settings: { url: 'https://ntfy.demo.invalid' }, secrets: { topic: '' }, last: { at: Date.now() - 3 * 3_600_000, ok: true } }],
});
