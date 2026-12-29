'use client';

import React from 'react';
import { ExternalLink, Play, Power, PowerOff, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxGuest, ProxmoxGuestAction } from '@/lib/widgetData/contracts';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { uptimeText } from '@/widgets/devices/format';
import { GuestOverview, useGuestDetail, useGuestState, type GuestSource } from '../proxmox/guest';
import { guestTone } from '../proxmox/shared';

/** One virtual machine or container opened from a list that has no detail widget beside it: now, what it is, and every action on it. */
export function GuestDialog({ guest, source, control, safe, busy, onAction, onClose }: {
  guest: ProxmoxGuest; source: GuestSource; control: boolean; safe: boolean; busy: boolean; onAction: (action: ProxmoxGuestAction) => void; onClose: () => void;
}) {
  const { t } = useI18n();
  const stateOf = useGuestState();
  const detail = useGuestDetail(source, guest.id);
  const running = guest.state === 'running', held = busy || !!guest.pending || !!guest.lock;
  const state = stateOf(guest) || (guest.uptimeSeconds ? t('widgets.games.upFor', { time: uptimeText(guest.uptimeSeconds, t) }) : t('widgets.proxmox.state.running'));
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={guest.name} width={600} onClose={onClose} className="ndw-pve-dialog"
          title={<span className="ndw-pve-name"><StatusDot state={guestTone(guest)} />{guest.name}</span>}
          subtitle={`${guest.kind === 'lxc' ? t('widgets.proxmox.aContainer') : t('widgets.proxmox.aVm')} ${guest.vmid} · ${state}`}
          danger={control && running && !safe ? <Button variant="danger-quiet" disabled={held} onClick={() => onAction('stop')}><PowerOff />{t('widgets.proxmox.action.stop')}</Button> : undefined}
          footer={<>
            {detail?.link && <Button href={detail.link} target="_blank" rel="noopener noreferrer"><ExternalLink />{t('widgets.proxmox.openIn')}</Button>}
            {control && (running
              ? !safe && <><Button disabled={held} onClick={() => onAction('shutdown')}><Power />{t('widgets.proxmox.action.shutdown')}</Button><Button disabled={held} busy={guest.pending === 'reboot'} onClick={() => onAction('reboot')}><RotateCw />{t('widgets.proxmox.action.reboot')}</Button></>
              : <Button variant="primary" disabled={held} busy={guest.pending === 'start'} onClick={() => onAction('start')}><Play />{t('widgets.proxmox.action.start')}</Button>)}
          </>}>
          <GuestOverview guest={guest} source={source} detail={detail} offerAccess />
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
