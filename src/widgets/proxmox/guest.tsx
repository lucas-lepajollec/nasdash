'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { Button } from '@/components/ui/Button';
import { Figure, Figures } from '@/components/ui/Parts';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import type { KitTools } from '@/components/widgets/content/KitWidget';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { demoFetch } from '@/lib/demoTransport';
import type { WidgetSettings } from '@/lib/pages/types';
import { guestAccessId } from '@/lib/terminal/machines';
import type { ProxmoxAction, ProxmoxGuest, ProxmoxGuestBackup, ProxmoxGuestDetail } from '@/lib/widgetData/contracts';
import { decimal, percentText, rateParts } from '@/widgets/devices/format';
import { useGuestSelection } from './selection';
import { shareOf, usedOf } from './shared';
import { GuestAccessDialog } from './GuestAccessDialog';

/**
 * What the detail widget and the dialog of a virtual machine or container
 * share: its state in words, its readings, its actions and the questions
 * asked before them.
 */

/** Which widget asks: the route checks that this one may be seen. */
export interface GuestSource { widget: 'proxmox' | 'proxmox-guests' | 'proxmox-guest' | 'proxmox-backups'; widgetId: string; settings: WidgetSettings }

/** One guest read apart from the list, or one part of it (`part`). */
export function useGuestReading<T>({ widget, widgetId, settings }: GuestSource, guest: string, { part, refreshInterval = 0, enabled = true }: { part?: string; refreshInterval?: number; enabled?: boolean }) {
  const { user } = useConfig();
  const { connection, follows } = useGuestSelection(settings);
  return useSWR(enabled ? ['proxmox-guest', widgetId, connection, guest, part ?? ''] : null, async () => {
    const query = new URLSearchParams({ widget, widgetId, detail: guest, ...(follows ? { connection: follows } : {}) });
    if (part) query.set('part', part);
    if (user?.role === 'admin') query.set('draft', JSON.stringify(settings));
    const response = await demoFetch(`/api/widgets/kit?${query}`);
    if (!response.ok) throw new Error((await response.json().catch(() => null) as { error?: string } | null)?.error || 'widgets.error.network');
    return await response.json() as T;
  }, { refreshInterval, revalidateOnFocus: false });
}

/** Its state in words, when it is not simply running. */
export function useGuestState() {
  const { t } = useI18n();
  return (guest: ProxmoxGuest) => {
    if (guest.failure) return t('widgets.proxmox.failed', { reason: guest.failure });
    if (guest.pending) return t(`widgets.proxmox.pending.${guest.pending}`);
    if (guest.lock) return ['backup', 'migrate', 'snapshot', 'clone', 'create'].includes(guest.lock) ? t(`widgets.proxmox.lock.${guest.lock}`) : guest.lock;
    return guest.state === 'running' ? '' : t(`widgets.proxmox.state.${guest.state}`);
  };
}

type Asked = { guest: ProxmoxGuest; action: Exclude<ProxmoxAction, 'start' | 'snapshot' | 'backup'>; /** The snapshot it is about. */ about?: { name: string; label: string } };

/** Runs the actions, after the question the settings ask for; `question` is to be drawn. */
export function useGuestActions(tools: KitTools, source: GuestSource) {
  const { t } = useI18n();
  const { settings } = source;
  const [asking, setAsking] = useState<Asked | null>(null);
  // Opened from the very machine it would stop: worth a warning (behind a domain name, there is no telling).
  const { data: detail } = useGuestReading<ProxmoxGuestDetail>(source, asking?.guest.id ?? '', { enabled: asking !== null });
  const itself = asking !== null && typeof window !== 'undefined' && detail?.addresses.includes(window.location.hostname) === true && asking.action !== 'forget';
  const run = ({ guest, action, about }: { guest: ProxmoxGuest; action: ProxmoxAction; about?: { name: string } }) => void tools.run(action, about ? `${guest.id}:${about.name}` : guest.id);
  const act = (guest: ProxmoxGuest, action: ProxmoxAction, about?: Asked['about']) => {
    // What loses something always asks; the rest unless the settings say otherwise. What only adds never does.
    if (action === 'start' || action === 'snapshot' || action === 'backup' || (settings.confirm === false && (action === 'shutdown' || action === 'reboot'))) run({ guest, action, about });
    else setAsking({ guest, action, about });
  };
  const words = { name: asking?.guest.name ?? '', snapshot: asking?.about?.label ?? '' };
  const question = (
    <ConfirmModal
      isOpen={asking !== null}
      onClose={() => setAsking(null)}
      onConfirm={() => { const target = asking; setAsking(null); if (target) run(target); }}
      title={asking ? t(`widgets.proxmox.confirm.${asking.action}`, words) : ''}
      description={asking ? [t(`widgets.proxmox.confirmText.${asking.action}`, words), itself ? t('widgets.proxmox.itself') : ''].filter(Boolean).join(' ') : ''}
      confirmLabel={asking ? t(`widgets.proxmox.action.${asking.action}`) : ''}
      tone={asking?.action === 'reboot' ? 'normal' : 'danger'}
      // Going back loses what came since, and pulling the plug on NasDash's own machine cuts it off.
      typed={asking && (asking.action === 'rollback' || itself) ? asking.guest.name : undefined}
      cancelLabel={t('Annuler')}
    />
  );
  return { act, question };
}

const OS: Record<string, string> = { l26: 'Linux', l24: 'Linux', win11: 'Windows 11 / 2022', win10: 'Windows 10 / 2016', win8: 'Windows 8 / 2012', win7: 'Windows 7 / 2008', solaris: 'Solaris', other: '', unmanaged: '' };

/** What the list does not say of a guest: its traffic, addresses, system and notes. */
export const useGuestDetail = (source: GuestSource, guest: string) => useGuestReading<ProxmoxGuestDetail>(source, guest, { refreshInterval: 60_000 }).data;

/** What is known of a machine or a server, each under its name; what is not is left out. */
export const Facts = ({ facts }: { facts: readonly [string, React.ReactNode][] }) => (
  <dl className="ndw-pve-facts">{facts.filter(([, value]) => value).map(([name, value]) => <div key={name}><dt className="nd-docker-detail-label">{name}</dt><dd>{value}</dd></div>)}</dl>
);

/** One guest at a glance, drawn as the Docker explorer draws a container: now, then what it is. Its curves are the machines widgets'. */
export function GuestOverview({ guest, source, detail, offerAccess = false, counts = true, load = true, facts: about = true }: { /** Its processor, memory and traffic now. */ load?: boolean; /** What it is: address, system, disk, tags… */ facts?: boolean; /** How many snapshots it has: left out where they are listed. */ counts?: boolean; guest: ProxmoxGuest; source: GuestSource; detail?: ProxmoxGuestDetail; /** Where nothing else leads to the terminal access. */ offerAccess?: boolean }) {
  const { t, language } = useI18n();
  const { hide, hideIn } = useHidden();
  const { config, user } = useConfig();
  const ago = useRelativeTime();
  const { data: saved } = useGuestReading<ProxmoxGuestBackup>(source, guest.id, { part: 'backup' });
  const [editingAccess, setEditingAccess] = useState(false);
  const running = guest.state === 'running', rate = rateParts(detail?.received, language), sent = rateParts(detail?.sent, language);
  const os = detail?.os === undefined ? '' : OS[detail.os] ?? `${detail.os.charAt(0).toUpperCase()}${detail.os.slice(1)}`;
  const { connection } = useGuestSelection(source.settings);
  const access = config?.guestAccess?.find(item => item.id === guestAccessId(connection, guest.id));
  const backup = saved?.backup;
  const tags = (list: readonly string[]) => list.length > 0 && <span className="ndw-pve-tags">{list.map(item => <span key={item} className="nd-port-pill">{item}</span>)}</span>;
  const facts: [string, React.ReactNode][] = [
    [t('widgets.proxmox.fact.address'), tags((detail?.addresses ?? []).map(hide))],
    [t('widgets.proxmox.fact.system'), os],
    [t('widgets.proxmox.fact.disk'), guest.diskBytes ? usedOf(guest.diskBytes, guest.diskTotal, language) : guest.diskTotal ? usedOf(undefined, guest.diskTotal, language).replace(/^– \/ /, '') : ''],
    [t('widgets.proxmox.fact.backup'), backup?.lastAt ? ago(backup.lastAt) : backup?.scheduled === false ? t('widgets.proxmox.unscheduled') : ''],
    [t('widgets.proxmox.fact.snapshots'), counts && detail?.snapshots ? String(detail.snapshots) : ''],
    [t('widgets.proxmox.fact.boot'), detail?.onBoot === undefined ? '' : t(detail.onBoot ? 'widgets.proxmox.yes' : 'widgets.proxmox.no')],
    [t('widgets.proxmox.fact.pool'), guest.pool ?? ''],
    [t('widgets.proxmox.fact.ha'), guest.ha ? t('widgets.proxmox.yes') : ''],
    [t('widgets.proxmox.fact.tags'), tags(guest.tags)],
    [t('terminal.machine.title'), offerAccess && user?.role === 'admin' && connection ? <Button variant="link" onClick={() => setEditingAccess(true)}>{t(access ? 'widgets.proxmox.access.edit' : 'widgets.proxmox.access.setUp')}</Button> : ''],
  ];
  return (
    <>
      {load && <Figures className="is-tiles nd-docker-stats">
        <Figure value={running && guest.cpuPercent !== undefined ? decimal(guest.cpuPercent, guest.cpuPercent < 10 ? 1 : 0, language) : '–'} unit={running ? '%' : undefined} label={['CPU', guest.cores ? t(guest.cores === 1 ? 'widgets.proxmox.core' : 'widgets.proxmox.cores', { count: guest.cores }) : ''].filter(Boolean).join(' · ')} />
        <Figure value={running ? percentText(shareOf(guest.memoryBytes, guest.memoryTotal), language).replace(/\s*%$/, '') : '–'} unit={running ? '%' : undefined} label={['RAM', usedOf(guest.memoryBytes, guest.memoryTotal, language)].join(' · ')} />
        <Figure value={running ? rate.value : '–'} unit={running ? rate.unit : undefined} label={t('↓ Réseau (IN)')} />
        <Figure value={running ? sent.value : '–'} unit={running ? sent.unit : undefined} label={t('↑ Réseau (OUT)')} />
      </Figures>}
      {about && <Facts facts={facts} />}
      {about && detail?.notes && <p className="ndw-pve-notes">{hideIn(detail.notes)}</p>}
      {editingAccess && <GuestAccessDialog integrationId={connection} guest={guest.id} name={guest.name} addresses={detail?.addresses} onClose={() => setEditingAccess(false)} />}
    </>
  );
}
