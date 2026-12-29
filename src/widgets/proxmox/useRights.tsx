'use client';

import React, { useState } from 'react';
import { LockKeyhole, Shield, ShieldCheck } from 'lucide-react';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { IconButton } from '@/components/ui/Button';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { isProtected, reaches, type ProxmoxLevel } from '@/integrations/proxmox/rights';
import { demoFetch } from '@/lib/demoTransport';
import type { WidgetSettings } from '@/lib/pages/types';
import type { ProxmoxGuest } from '@/lib/widgetData/contracts';
import { useGuestSelection } from './selection';

/** What the connection of a widget lets NasDash do, and which machines are protected (the server checks both again). */
export function useProxmoxRights(settings: WidgetSettings) {
  const { config } = useConfig();
  const { connection } = useGuestSelection(settings);
  const saved = config?.integrations?.find(instance => instance.id === connection)?.settings;
  return { connection, may: (level: ProxmoxLevel) => reaches(saved, level), isProtected: (guest: string) => isProtected(saved, guest) };
}

/** Protects one machine against accidents, in one press; asks before taking it away. On a connection that only looks, says so instead. */
export function ProtectButton({ guest, settings }: { guest: ProxmoxGuest; settings: WidgetSettings }) {
  const { t } = useI18n();
  const { refresh } = useConfig();
  const { openIntegrations } = useOpenSettings();
  const rights = useProxmoxRights(settings);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!rights.may('power')) return <IconButton size="m" label={t('widgets.proxmox.onlyLooks')} onClick={() => openIntegrations('monitoring')}><LockKeyhole /></IconButton>;
  const on = rights.isProtected(guest.id);
  const save = async (next: boolean) => {
    setBusy(true);
    try {
      const response = await demoFetch('/api/config', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'guestProtection', integrationId: rights.connection, guest: guest.id, on: next }) });
      if (!response.ok) throw new Error(t('widgets.proxmox.access.failed'));
      await refresh();
    } finally { setBusy(false); }
  };
  return (
    <>
      <IconButton size="m" pressed={on} busy={busy} label={t(on ? 'widgets.proxmox.protected' : 'widgets.proxmox.protect')} onClick={() => { if (on) setAsking(true); else void save(true).catch(() => undefined); }}>{on ? <ShieldCheck /> : <Shield />}</IconButton>
      <ConfirmModal isOpen={asking} onClose={() => setAsking(false)} onConfirm={() => save(false)} tone="normal" title={t('widgets.proxmox.unprotect', { name: guest.name })} description={t('widgets.proxmox.unprotectText')} confirmLabel={t('widgets.proxmox.unprotectConfirm')} cancelLabel={t('Annuler')} />
    </>
  );
}
