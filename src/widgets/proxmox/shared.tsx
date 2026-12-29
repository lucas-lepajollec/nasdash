'use client';

import type { UiLanguage } from '@/i18n/messages';
import { formatBytes } from '@/components/widgets/deviceReadings';
import type { ProxmoxGuest, ProxmoxSummary, ProxmoxTask } from '@/lib/widgetData/contracts';
import type { WidgetSettings } from '@/lib/pages/types';

export interface ProxmoxWidgetProps { widgetId: string; settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void }

/** Close to live while an action runs, every fifteen seconds otherwise. */
export const proxmoxPace = (data: ProxmoxSummary | undefined) => (data?.guests.some(guest => guest.pending) ? 3_000 : 15_000);

export const shareOf = (used: number | undefined, total: number | undefined) => (used !== undefined && total ? Math.min(100, used / total * 100) : undefined);

export const usedOf = (used: number | undefined, total: number | undefined, language: UiLanguage) => (total ? `${used === undefined ? '–' : formatBytes(used, language)} / ${formatBytes(total, language)}` : '');

export const guestTone = (guest: ProxmoxGuest) => (guest.failure ? 'bad' as const : guest.pending || guest.state === 'paused' ? 'warn' as const : guest.state === 'running' ? 'ok' as const : 'off' as const);

/** The guest a detail widget shows: the one picked, or the first one running. */
export const shownGuest = (guests: readonly ProxmoxGuest[], picked: string | undefined) => guests.find(guest => guest.id === picked) ?? guests.find(guest => guest.state === 'running') ?? guests[0];

/** Consoles opened from Proxmox's page are tasks too: nothing worth telling. */
const QUIET = /^(vncproxy|vncshell|termproxy|spiceproxy|spiceshell)$/;
export const worthTelling = (task: ProxmoxTask) => !QUIET.test(task.type);

const TASKS: Record<string, string> = {
  vzdump: 'backup', aptupdate: 'updates', qmrestore: 'restore', vzrestore: 'restore', startall: 'startAll', stopall: 'stopAll',
  push_file: 'upload', pull_file: 'download', download: 'download', imgcopy: 'upload', verificationjob: 'verify', prune: 'prune', prunebackups: 'prune', garbage_collection: 'prune', zfscreate: 'storage', lvmcreate: 'storage', dircreate: 'storage',
};
const GUEST_TASKS = new Set(['start', 'stop', 'shutdown', 'reboot', 'reset', 'suspend', 'resume', 'snapshot', 'rollback', 'migrate', 'create', 'clone', 'destroy']);
/** What a Proxmox task is, in words; its own name when NasDash does not know it. */
export function taskName(type: string, t: (key: string) => string): string {
  const guest = /^(?:qm|vz)(.+)$/.exec(type)?.[1];
  const known = TASKS[type] ?? (guest && GUEST_TASKS.has(guest) ? guest : guest === 'delsnapshot' ? 'snapshotDelete' : guest === 'igrate' ? 'migrate' : undefined);
  return known ? t(`widgets.proxmox.task.${known}`) : type;
}
