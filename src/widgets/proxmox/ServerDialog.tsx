'use client';

import React from 'react';
import { ExternalLink } from 'lucide-react';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { guestAccessId, nodeTarget, terminalMachines } from '@/lib/terminal/machines';
import type { ProxmoxNode, ProxmoxNodeDetail, ProxmoxSummary } from '@/lib/widgetData/contracts';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { percentText, uptimeText } from '@/widgets/devices/format';
import { Facts, useGuestReading, type GuestSource } from './guest';
import { ProxmoxLogs } from './ProxmoxLogs';
import { useGuestSelection } from './selection';

/** One Proxmox server, opened from the widget that lists them: what it is, its physical disks, its own logs. Its load is in the machines widgets. */
export function ServerDialog({ node, data, source, hidden, onClose }: { node: ProxmoxNode; data: ProxmoxSummary; source: GuestSource; /** What is sensitive is hidden for now. */ hidden: boolean; onClose: () => void }) {
  const { t, language } = useI18n();
  const { hide } = useHidden();
  const { config } = useConfig();
  const { connection } = useGuestSelection(source.settings);
  const { data: detail } = useGuestReading<ProxmoxNodeDetail>(source, nodeTarget(node.id), { refreshInterval: 5 * 60_000, enabled: node.online });
  const state = node.online ? (node.uptimeSeconds ? t('widgets.games.upFor', { time: uptimeText(node.uptimeSeconds, t) }) : '') : t('widgets.proxmox.offline');
  const facts: [string, string][] = [
    [t('widgets.proxmox.fact.updates'), detail?.updates === undefined ? '' : detail.updates ? t('widgets.proxmox.updatesWaiting', { count: detail.updates }) : t('widgets.proxmox.upToDateServer')],
    [t('widgets.proxmox.fact.address'), hide(node.address ?? '')],
    [t('widgets.proxmox.fact.processor'), detail?.processor ?? ''],
    [t('widgets.proxmox.fact.kernel'), detail?.kernel ?? ''],
  ];
  const disks = detail?.disks ?? [];
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={node.id} width={720} onClose={onClose} className="ndw-pve-dialog"
          title={<span className="ndw-pve-name"><StatusDot state={node.online ? 'ok' : 'bad'} />{node.id}</span>}
          subtitle={[detail?.version ? `Proxmox VE ${detail.version}` : t('widgets.proxmox.tab.server'), state].filter(Boolean).join(' · ')}
          footer={data.link ? <Button href={`${data.link}/#v1:0:=${encodeURIComponent(`node/${node.id}`)}:4`} target="_blank" rel="noopener noreferrer"><ExternalLink />{t('widgets.proxmox.openIn')}</Button> : <Button onClick={onClose}>{t('Fermer')}</Button>}>
          <div className="ndw-pve-stack">
            <div>
              <Facts facts={facts} />
              {disks.length > 0 && (
                <section className="ndw-pve-disks">
                  <h4 className="nd-docker-detail-label">{t('widgets.proxmox.disks')}</h4>
                  <ul>{disks.map(disk => (
                    <li key={disk.id} className="ndw-pve-task">
                      <StatusDot state={disk.healthy === false ? 'bad' : (disk.wornPercent ?? 0) >= 90 ? 'warn' : disk.healthy ? 'ok' : 'off'} />
                      <span className="ndw-pve-task-text">{disk.name}<small>{[disk.kind === 'other' ? '' : disk.kind === 'nvme' ? 'NVMe' : disk.kind.toUpperCase(), disk.sizeBytes ? formatBytes(disk.sizeBytes, language) : ''].filter(Boolean).join(' · ')}</small></span>
                      <span className={`ndw-kit-row-value ${disk.healthy === false ? 'is-bad' : ''}`}>
                        {[disk.healthy === false ? t('widgets.proxmox.disk.failing') : disk.healthy ? t('widgets.proxmox.disk.healthy') : t('widgets.proxmox.disk.unknown'), disk.wornPercent === undefined ? '' : t('widgets.proxmox.disk.worn', { percent: percentText(disk.wornPercent, language) })].filter(Boolean).join(' · ')}
                      </span>
                    </li>
                  ))}</ul>
                </section>
              )}
            </div>
            {node.online && <ProxmoxLogs machine={terminalMachines(config).find(item => item.id === guestAccessId(connection, nodeTarget(node.id)))} source={source} isVisible height={280} hidden={hidden} server={{ node, nodes: data.nodes }} />}
          </div>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
