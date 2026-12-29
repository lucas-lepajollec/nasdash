'use client';

import React, { useEffect, useState } from 'react';
import { Archive, Lock } from 'lucide-react';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxGuest, ProxmoxGuestSaves } from '@/lib/widgetData/contracts';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { useGuestReading, useGuestState, type GuestSource, type useGuestActions } from '../proxmox/guest';
import { useProxmoxRights } from '../proxmox/useRights';

/** The backups Proxmox keeps of one machine, and one more now. Restoring and deleting them stay in Proxmox. */
export function BackupsDialog({ guest, source, control, act, onClose }: { guest: ProxmoxGuest; source: GuestSource; control: boolean; act: ReturnType<typeof useGuestActions>['act']; onClose: () => void }) {
  const { t, locale, language } = useI18n();
  const ago = useRelativeTime();
  const stateOf = useGuestState();
  const rights = useProxmoxRights(source.settings);
  const busy = !!guest.pending || !!guest.lock;
  const { data, error, mutate } = useGuestReading<ProxmoxGuestSaves>(source, guest.id, { part: 'saves', refreshInterval: busy ? 5_000 : 60_000 });
  const [storage, setStorage] = useState('');
  useEffect(() => { if (!busy) void mutate(); }, [busy, mutate]);
  const allowed = control && rights.may('save');
  const target = data && (data.storages.includes(storage) ? storage : data.storages[0]);
  const save = allowed && target && data.token?.backup !== false;
  // Why there is no button, in words.
  const why = !control || !data || save ? '' : !allowed ? 'widgets.proxmox.saves.off' : data.closed || data.token?.backup === false ? 'widgets.proxmox.saves.token' : 'widgets.proxmox.saves.nowhere';
  const state = busy || guest.failure ? stateOf(guest) : '';
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={t('widgets.proxmox.saves.of', { name: guest.name })} title={t('widgets.proxmox.saves.of', { name: guest.name })} subtitle={[`${guest.kind === 'lxc' ? 'LXC' : 'VM'} ${guest.vmid}`, state].filter(Boolean).join(' · ')} width={560} onClose={onClose}
          danger={save && data.storages.length > 1 ? <CustomSelect inline ariaLabel={t('widgets.proxmox.saves.where')} value={target} onChange={setStorage} options={data.storages.map(name => ({ value: name, label: name }))} /> : undefined}
          footer={<>
            <Button onClick={onClose}>{t('Fermer')}</Button>
            {save && <Button variant="primary" busy={guest.pending === 'backup'} disabled={busy} onClick={() => act(guest, 'backup', { name: target, label: target })}><Archive />{t('widgets.proxmox.action.backup')}</Button>}
          </>}>
          {!data ? (error ? <WidgetState error title={t(error instanceof Error ? error.message : 'widgets.error.network')} /> : <WidgetLoading rows={[28, 28, 28, 28]} />) : (
            <div className="ndw-pve-saves">
              {data.backups.length === 0 ? <p className="ndw-pve-saves-hint">{t('widgets.proxmox.saves.none')}</p> : (
                <ul>{data.backups.map(item => (
                  <li key={item.id} className="ndw-pve-task">
                    <StatusDot state={item.verified === false ? 'bad' : 'ok'} title={item.verified === false ? t('widgets.proxmox.checkFailed') : item.verified ? t('widgets.proxmox.saves.checked') : undefined} />
                    <span className="ndw-pve-task-text">{new Date(item.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })}<small>{[item.sizeBytes ? formatBytes(item.sizeBytes, language) : '', item.storage, item.verified === false ? t('widgets.proxmox.checkFailed') : ''].filter(Boolean).join(' · ')}</small></span>
                    {item.kept && <Lock className="nd-container-safe" aria-label={t('widgets.proxmox.saves.kept')} />}
                    <span className="ndw-kit-row-value">{ago(item.at)}</span>
                  </li>
                ))}</ul>
              )}
              {why && <p className="ndw-pve-saves-hint">{t(why)}</p>}
            </div>
          )}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
