'use client';

import React, { useEffect, useState } from 'react';
import { Camera, History, Trash2 } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxGuest, ProxmoxGuestSaves } from '@/lib/widgetData/contracts';
import { useGuestReading, type GuestSource, type useGuestActions } from '../proxmox/guest';
import { useProxmoxRights } from '../proxmox/useRights';

const SHOWN = 3;

/**
 * What a machine can go back to in one press, on its own card: taken before a
 * change, undone after it. Nothing is drawn where there is none and none can
 * be taken. Its backups are the backups widget's.
 */
export function Snapshots({ guest, source, control, act }: { guest: ProxmoxGuest; source: GuestSource; control: boolean; act: ReturnType<typeof useGuestActions>['act'] }) {
  const { t, locale } = useI18n();
  const ago = useRelativeTime();
  const rights = useProxmoxRights(source.settings);
  const busy = !!guest.pending || !!guest.lock;
  const { data, mutate } = useGuestReading<ProxmoxGuestSaves>(source, guest.id, { part: 'snapshots', refreshInterval: busy ? 5_000 : 60_000 });
  const [all, setAll] = useState(false);
  // What was asked is done: the list says so at once.
  useEffect(() => { if (!busy) void mutate(); }, [busy, mutate]);
  const save = control && rights.may('save') && data?.snapshotable !== false && data?.token?.snapshot !== false;
  if (!data || (!data.snapshots.length && !save)) return null;
  const restore = control && rights.may('restore') && !rights.isProtected(guest.id) && data.token?.restore !== false;
  const when = (at: number | undefined, name: string) => (at ? new Date(at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : name);
  return (
    <section className="ndw-pve-saves">
      <header>
        <h4 className="nd-docker-detail-label">{t('widgets.proxmox.fact.snapshots')}</h4>
        {save && <Button size="s" disabled={busy} onClick={() => act(guest, 'snapshot')}><Camera />{t('widgets.proxmox.action.snapshot')}</Button>}
      </header>
      {data.snapshots.length === 0 ? <p className="ndw-pve-saves-hint">{t('widgets.proxmox.saves.snapshotHint')}</p> : (
        <ul>{(all ? data.snapshots : data.snapshots.slice(0, SHOWN)).map(item => {
          const label = when(item.at, item.name), about = { name: item.name, label };
          return (
            <li key={item.name} className="ndw-pve-task">
              <span className="ndw-pve-task-text" title={item.name}>{label}<small>{[item.note && item.note !== 'NasDash' ? item.note : item.name.startsWith('nasdash-') ? 'NasDash' : item.name, item.memory ? t('widgets.proxmox.saves.memory') : ''].filter(Boolean).join(' · ')}</small></span>
              {item.at && <span className="ndw-kit-row-value">{ago(item.at)}</span>}
              {restore && (
                <span className="ndw-pve-actions">
                  <IconButton label={t('widgets.proxmox.actionOf.rollback', { name: label })} title={t('widgets.proxmox.action.rollback')} disabled={busy} onClick={() => act(guest, 'rollback', about)}><History /></IconButton>
                  <IconButton tone="danger" label={t('widgets.proxmox.actionOf.forget', { name: label })} title={t('widgets.proxmox.action.forget')} disabled={busy} onClick={() => act(guest, 'forget', about)}><Trash2 /></IconButton>
                </span>
              )}
            </li>
          );
        })}</ul>
      )}
      {data.snapshots.length > SHOWN && !all && <Button variant="link" onClick={() => setAll(true)}>{t('widgets.proxmox.saves.all', { count: data.snapshots.length })}</Button>}
    </section>
  );
}
