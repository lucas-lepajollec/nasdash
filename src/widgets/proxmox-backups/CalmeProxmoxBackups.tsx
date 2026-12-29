'use client';

import React, { useState } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxBackup, ProxmoxBackups, ProxmoxSummary } from '@/lib/widgetData/contracts';
import type { WidgetSettings } from '@/lib/pages/types';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import CustomSelect from '@/components/shared/CustomSelect';
import type { KitTools } from '@/components/widgets/content/KitWidget';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { Switch } from '@/components/ui/Checks';
import { Figure, Figures, StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';
import { useGuestActions, type GuestSource } from '../proxmox/guest';
import { PressLine } from '../proxmox/PressLine';
import { ProxmoxKit } from '../proxmox/ProxmoxKit';
import { type ProxmoxWidgetProps } from '../proxmox/shared';
import { TaskLine } from '../proxmox/CalmeProxmox';
import { BackupsDialog } from './BackupsDialog';

const DAY = 86_400_000;
const LATE = [1, 2, 3, 7, 14, 31];
const pace = (data: ProxmoxSummary | undefined) => (data?.guests.some(guest => guest.pending === 'backup') ? 3_000 : 5 * 60_000);
const lateAfter = (settings: WidgetSettings) => (typeof settings.late === 'number' && LATE.includes(settings.late) ? settings.late : 2);

/**
 * Whether the guests of a Proxmox server are backed up: how many are, the
 * latest and the next run, then the ones to look at first (never saved, late,
 * a check that failed). One pressed opens its backups, and makes one more.
 * What the API token may not read is said, not guessed; so is a Proxmox that
 * saves nothing, where another tool may do it.
 */
export default function CalmeProxmoxBackups(props: ProxmoxWidgetProps) {
  const { t } = useI18n();
  return (
    <ProxmoxKit widget="proxmox-backups" refreshMs={pace} skeleton={[44, 30, 30, 30, 30]} {...props}
      extraSettings={(draft, change) => (
        <>
          <CalmeRow label={t('widgets.proxmox.late')} info={t('widgets.proxmox.lateHint')}>
            <div style={{ width: 160 }}><CustomSelect ariaLabel={t('widgets.proxmox.late')} value={String(lateAfter(draft))} options={LATE.map(days => ({ value: String(days), label: t(days === 1 ? 'widgets.proxmox.day' : 'widgets.proxmox.days', { count: days }) }))} onChange={value => change({ late: value === '2' ? null : Number(value) })} /></div>
          </CalmeRow>
          <CalmeRow label={t('widgets.proxmox.onlyProblems')}><Switch label={t('widgets.proxmox.onlyProblems')} checked={draft.onlyProblems === true} onChange={on => change({ onlyProblems: on || null })} /></CalmeRow>
          <CalmeRow label={t('widgets.proxmox.failures')}><Switch label={t('widgets.proxmox.failures')} checked={draft.failures !== false} onChange={on => change({ failures: on ? null : false })} /></CalmeRow>
        </>
      )}>
      {(data, tools) => (data.backups ? <Backups data={data} tools={tools} backups={data.backups} now={data.fetchedAt} {...props} /> : <WidgetState title={t('widgets.proxmox.noGuest')} />)}
    </ProxmoxKit>
  );
}

type Health = 'bad' | 'warn' | 'ok';
export function backupHealth(backup: ProxmoxBackup, lateMs: number, now: number): Health {
  if (!backup.lastAt || backup.verified === false) return 'bad';
  return now - backup.lastAt > lateMs ? 'warn' : 'ok';
}

function Backups({ data, tools, backups, widgetId, settings, editMode, now }: ProxmoxWidgetProps & { data: ProxmoxSummary; tools: KitTools; backups: ProxmoxBackups; now: number }) {
  const { t, language } = useI18n();
  const { user } = useConfig();
  const source: GuestSource = { widget: 'proxmox-backups', widgetId, settings };
  const { act, question } = useGuestActions(tools, source);
  const [open, setOpen] = useState<number | null>(null);
  const opened = data.guests.find(guest => guest.vmid === open), admin = user?.role === 'admin' && !editMode;
  const ago = useRelativeTime();
  // An hour of grace: a nightly backup does not finish at the same minute every day.
  const late = lateAfter(settings) * DAY + 3_600_000, order: Record<Health, number> = { bad: 0, warn: 1, ok: 2 };
  const list = backups.guests.map(backup => ({ backup, health: backupHealth(backup, late, now) })).sort((a, b) => order[a.health] - order[b.health] || (b.backup.lastAt ?? 0) - (a.backup.lastAt ?? 0));
  const fine = list.filter(item => item.health === 'ok').length, last = Math.max(0, ...backups.guests.map(backup => backup.lastAt ?? 0));
  const shown = settings.onlyProblems === true ? list.filter(item => item.health !== 'ok') : list;
  // Nothing readable at all: saying "never saved" of every guest would be a false alarm.
  const blind = !last && backups.unreadable.length > 0;
  if (!list.length) return <WidgetState title={t('widgets.proxmox.noGuest')} />;
  if (blind) return <WidgetState title={t('widgets.proxmox.backupsUnreadable')} text={t('widgets.proxmox.backupsUnreadableText', { storages: backups.unreadable.join(', ') })} />;
  // Saved elsewhere, or not yet: a list of alarms would say neither.
  if (!last && backups.jobs === 0) return <WidgetState title={t('widgets.proxmox.noBackups')} text={t('widgets.proxmox.noBackupsText')} />;
  return (
    <div className="ndw-kit ndw-pve">
      <Figures>
        <Figure value={fine} unit={`/ ${list.length}`} label={t('widgets.proxmox.upToDate')} tone={fine < list.length ? 'warn' : undefined} />
        {last > 0 && <Figure value={ago(last, now)} label={t('widgets.proxmox.lastBackup')} />}
        {backups.nextAt && <Figure value={ago(backups.nextAt, now)} label={t('widgets.proxmox.nextBackup')} />}
      </Figures>
      {shown.length > 0
        ? <ul className="ndw-pve-backups">{shown.map(({ backup, health }) => (
          <PressLine key={`${backup.kind}.${backup.vmid}`} label={t('widgets.proxmox.saves.of', { name: backup.name })} onOpen={admin ? () => setOpen(backup.vmid) : undefined}>
            <StatusDot state={health} />
            <span className="ndw-pve-task-text">{backup.name}<small>{[backup.scheduled === false ? t('widgets.proxmox.unscheduled') : '', backup.verified === false ? t('widgets.proxmox.checkFailed') : '', backup.sizeBytes ? formatBytes(backup.sizeBytes, language) : '', backup.storage ?? ''].filter(Boolean).join(' · ')}</small></span>
            <span className={`ndw-kit-row-value ${health === 'bad' ? 'is-bad' : ''}`}>{data.guests.find(guest => guest.vmid === backup.vmid)?.pending === 'backup' ? t('widgets.proxmox.pending.backup') : backup.lastAt ? ago(backup.lastAt, now) : t('widgets.proxmox.never')}</span>
          </PressLine>
        ))}</ul>
        : <WidgetState title={t('widgets.proxmox.allFine')} />}
      {settings.failures !== false && backups.failures.length > 0 && (
        <section>
          <h4 className="nd-type-label">{t('widgets.proxmox.failures')}</h4>
          <ul className="ndw-pve-tasks">{backups.failures.map(task => <TaskLine key={task.id} task={task} />)}</ul>
        </section>
      )}
      {backups.unreadable.length > 0 && <p className="ndw-note">{t('widgets.proxmox.someUnreadable', { storages: backups.unreadable.join(', ') })}</p>}
      {opened && <BackupsDialog guest={opened} source={source} control={data.canControl === true} act={act} onClose={() => setOpen(null)} />}
      {question}
    </div>
  );
}
