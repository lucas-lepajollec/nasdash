'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { Button } from '@/components/ui/Button';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { guestAccessId, isNodeTarget, nodeTarget } from '@/lib/terminal/machines';
import type { IntegrationInstance } from '@/lib/types';
import type { ProxmoxNode } from '@/lib/widgetData/contracts';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { GuestAccessDialog } from './GuestAccessDialog';
import { readProxmox } from './useServerMachines';

/** The access to a Proxmox server, which opens every machine on it; the rest of its cluster can join at once. */
export function ServerAccessDialog({ integrationId, node, nodes, onClose }: { integrationId: string; node: Pick<ProxmoxNode, 'id' | 'address'>; nodes: readonly Pick<ProxmoxNode, 'id' | 'address'>[]; onClose: () => void }) {
  const { config } = useConfig();
  const saved = config?.integrations?.find(instance => instance.id === integrationId)?.settings.ip?.replace(/^https?:\/\//, '');
  // Alone, a server answers where NasDash already asks it.
  const address = node.address ?? (nodes.length < 2 ? saved : undefined);
  return <GuestAccessDialog integrationId={integrationId} guest={nodeTarget(node.id)} name={node.id} addresses={address ? [address] : []} others={nodes.filter(item => item.id !== node.id)} onClose={onClose} />;
}

/** Every access of a connection: its servers, then the machines that have one of their own. */
export function ProxmoxServersDialog({ instance, onClose }: { instance: IntegrationInstance; onClose: () => void }) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const { config } = useConfig();
  const [open, setOpen] = useState<string | null>(null);
  const { data, error } = useSWR(['proxmox-servers', instance.id], () => readProxmox(instance.id), { revalidateOnFocus: false });
  const nodes = data?.nodes ?? [];
  const own = (config?.guestAccess ?? []).filter(access => access.integrationId === instance.id && !isNodeTarget(access.guest));
  const alone = nodes.length === 1 && !own.length, back = alone ? onClose : () => setOpen(null);
  const chosen = alone ? nodes[0] : nodes.find(node => nodeTarget(node.id) === open), machine = own.find(access => access.guest === open);
  if (chosen) return <ServerAccessDialog integrationId={instance.id} node={chosen} nodes={nodes} onClose={back} />;
  if (machine) return <GuestAccessDialog integrationId={instance.id} guest={machine.guest} name={machine.name} onClose={back} />;
  const given = ({ ssh }: (typeof own)[number]) => t('widgets.proxmox.access.given', { username: hide(ssh.username), address: hide(ssh.address) });
  const title = t('widgets.proxmox.access.servers', { name: instance.name });
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={t('widgets.proxmox.access.manageHint')} width={480} onClose={onClose} footer={<Button onClick={onClose}>{t('Fermer')}</Button>}>
          {nodes.map(node => {
            const access = config?.guestAccess?.find(item => item.id === guestAccessId(instance.id, nodeTarget(node.id)));
            return (
              <CalmeRow key={node.id} label={node.id} value={access ? given(access) : t('widgets.proxmox.access.none')}>
                <Button size="s" onClick={() => setOpen(nodeTarget(node.id))}>{t(access ? 'Modifier' : 'widgets.proxmox.access.setUp')}</Button>
              </CalmeRow>
            );
          })}
          {own.map(access => <CalmeRow key={access.id} label={access.name} value={given(access)}><Button size="s" onClick={() => setOpen(access.guest)}>{t('Modifier')}</Button></CalmeRow>)}
          {!data && (error ? <WidgetState error title={t((error as Error).message)} /> : <WidgetLoading rows={[40, 40]} />)}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
