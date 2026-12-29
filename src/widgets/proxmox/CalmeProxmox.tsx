'use client';

import React, { useState } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxNode, ProxmoxStorage, ProxmoxSummary, ProxmoxTask } from '@/lib/widgetData/contracts';
import type { WidgetSettings } from '@/lib/pages/types';
import { UsageBar } from '@/components/charts/Gauges';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { IntegrationLogo } from '@/components/integrations/IntegrationLogo';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { CheckRow, Switch } from '@/components/ui/Checks';
import { Figure, Figures, StatusDot } from '@/components/ui/Parts';
import { percentText, uptimeText } from '@/widgets/devices/format';
import type { GuestSource } from './guest';
import { PressLine } from './PressLine';
import { ProxmoxKit } from './ProxmoxKit';
import { useGuestSelection } from './selection';
import { ServerDialog } from './ServerDialog';
import { proxmoxPace, shareOf, taskName, usedOf, worthTelling, type ProxmoxWidgetProps } from './shared';

const hiddenStorages = (settings: WidgetSettings) => (Array.isArray(settings.hiddenStorages) ? settings.hiddenStorages.filter((id): id is string => typeof id === 'string') : []);
const PARTS = ['counts', 'nodes', 'storage', 'tasks'] as const;
type Props = ProxmoxWidgetProps & { showSensitive?: boolean };

/**
 * The user's Proxmox servers, as the Docker hosts widget lists Docker's: the
 * one chosen here is the one the other Proxmox widgets of the page show. Then
 * how much runs on it, its nodes (one pressed opens: disks, updates, logs), the
 * storages, the latest tasks. Each part can be left out.
 */
export default function CalmeProxmox(props: Props) {
  const { t } = useI18n();
  const shows = (part: (typeof PARTS)[number]) => props.settings[part] !== false;
  // Placed a second time for its storages or tasks: named after them.
  const only = shows('counts') || shows('nodes') ? undefined : shows('storage') ? (shows('tasks') ? 'activity' : 'storage') : 'tasks';
  return (
    <ProxmoxKit widget="proxmox" title={only && t(`widgets.proxmox.title.${only}`)} head={shows('counts') && <ServerChoice {...props} />} refreshMs={proxmoxPace} skeleton={[44, 56, 56, 40]} {...props}
      aside={data => (data.cluster && <span className={`ndc-title-note ${data.cluster.quorate ? '' : 'ndw-down'}`}>{data.cluster.quorate ? data.cluster.name : t('widgets.proxmox.noQuorum')}</span>)}
      extraSettings={(draft, change, data) => (
        <>
          {PARTS.map(part => (
            <CalmeRow key={part} label={t(`widgets.proxmox.part.${part}`)}>
              <Switch label={t(`widgets.proxmox.part.${part}`)} checked={draft[part] !== false} onChange={on => change({ [part]: on ? null : false })} />
            </CalmeRow>
          ))}
          {draft.storage !== false && data && data.storages.length > 1 && (
            <CalmeField label={t('widgets.proxmox.storages')}>
              <div>
                {data.storages.map(item => {
                  const hidden = hiddenStorages(draft), shown = !hidden.includes(item.id);
                  return <CheckRow key={item.id} checked={shown} onChange={() => change({ hiddenStorages: shown ? [...hidden, item.id] : hidden.filter(id => id !== item.id) })}>{[item.name, item.node].filter(Boolean).join(' · ')}</CheckRow>;
                })}
              </div>
            </CalmeField>
          )}
        </>
      )}>
      {data => <Cluster data={data} {...props} />}
    </ProxmoxKit>
  );
}

/** Which Proxmox the page shows, chosen as a Docker host is. A widget with a connection of its own only says which. */
function ServerChoice({ settings }: Props) {
  const { t } = useI18n();
  const { config } = useConfig();
  const { connection, follows, pickServer } = useGuestSelection(settings);
  const servers = (config?.integrations ?? []).filter(instance => instance.type === 'proxmox' && (follows || instance.id === connection));
  if (!servers.length) return null;
  return (
    <div className="ndc-hosts">
      <CustomSelect inline value={connection} onChange={pickServer} ariaLabel={t('widget.proxmox.name')}
        options={servers.map(instance => ({ value: instance.id, label: <span className="ndc-host-label"><IntegrationLogo id="proxmox" size={16} /><span className="ndc-host-name">{instance.name}</span></span> }))} />
    </div>
  );
}

function Cluster({ data, widgetId, settings, editMode, showSensitive }: Props & { data: ProxmoxSummary }) {
  const { t } = useI18n();
  const { user } = useConfig();
  const [open, setOpen] = useState<string | null>(null);
  const source: GuestSource = { widget: 'proxmox', widgetId, settings };
  const opened = data.nodes.find(node => node.id === open), admin = user?.role === 'admin' && !editMode;
  const count = (kind: 'vm' | 'lxc') => { const own = data.guests.filter(guest => guest.kind === kind); return { running: own.filter(guest => guest.state === 'running').length, total: own.length }; };
  const vm = count('vm'), lxc = count('lxc');
  const hidden = hiddenStorages(settings);
  const storages = data.storages.filter(item => !hidden.includes(item.id));
  const tasks = data.tasks.filter(worthTelling).slice(0, 5);
  const online = data.nodes.filter(node => node.online).length;
  return (
    <div className="ndw-kit ndw-pve">
      {settings.counts !== false && (
        <Figures>
          {vm.total > 0 && <Figure value={vm.running} unit={`/ ${vm.total}`} label={t('widgets.proxmox.vms')} />}
          {lxc.total > 0 && <Figure value={lxc.running} unit={`/ ${lxc.total}`} label={t('widgets.proxmox.containers')} />}
          {data.nodes.length > 1 && settings.nodes === false && <Figure value={online} unit={`/ ${data.nodes.length}`} label={t('widgets.proxmox.nodes')} tone={online < data.nodes.length ? 'bad' : undefined} />}
        </Figures>
      )}
      {settings.nodes !== false && data.nodes.length > 0 && (
        <section>
          {data.nodes.length > 1 && <h4 className="nd-type-label">{t('widgets.proxmox.part.nodes')}</h4>}
          <ul className="ndw-pve-tasks">{data.nodes.map(node => <Node key={node.id} node={node} onOpen={admin ? () => setOpen(node.id) : undefined} />)}</ul>
        </section>
      )}
      {settings.storage !== false && storages.length > 0 && (
        <section>
          <h4 className="nd-type-label">{t('widgets.proxmox.part.storage')}</h4>
          <div className="ndw-pve-storages">{storages.map(item => <Storage key={item.id} storage={item} many={data.nodes.length > 1} />)}</div>
        </section>
      )}
      {settings.tasks !== false && tasks.length > 0 && (
        <section>
          <h4 className="nd-type-label">{t('widgets.proxmox.part.tasks')}</h4>
          <ul className="ndw-pve-tasks">{tasks.map(task => <TaskLine key={task.id} task={task} />)}</ul>
        </section>
      )}
      {opened && <ServerDialog node={opened} data={data} source={source} hidden={!showSensitive} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Whether a node answers, since when, and how much runs on it (its load is in the machines widgets). */
function Node({ node, onOpen }: { node: ProxmoxNode; onOpen?: () => void }) {
  const { t } = useI18n();
  const sub = node.online ? [node.uptimeSeconds ? uptimeText(node.uptimeSeconds, t) : '', node.cores ? t(node.cores === 1 ? 'widgets.proxmox.core' : 'widgets.proxmox.cores', { count: node.cores }) : ''].filter(Boolean).join(' · ') : t('widgets.proxmox.offline');
  return (
    <PressLine label={t('widgets.proxmox.open', { name: node.id })} onOpen={onOpen}>
      <StatusDot state={node.online ? 'ok' : 'bad'} />
      <span className="ndw-pve-task-text">{node.id}<small>{sub}</small></span>
      {node.online && <span className="ndw-kit-row-value">{t('widgets.proxmox.onNode', { running: node.running, total: node.total })}</span>}
    </PressLine>
  );
}

function Storage({ storage, many }: { storage: ProxmoxStorage; many: boolean }) {
  const { t, language } = useI18n();
  const share = shareOf(storage.usedBytes, storage.totalBytes);
  return (
    <div className={`ndw-kit-row ${storage.online ? '' : 'is-off'}`}>
      <span className="ndw-kit-row-head">
        <span className="ndw-kit-row-name" title={storage.kind}>{storage.name}{many && <small>{storage.node ?? t('widgets.proxmox.shared')}</small>}</span>
        <span className={`ndw-kit-row-value ${storage.online ? '' : 'is-bad'}`}>{!storage.online ? t('widgets.proxmox.offline') : share === undefined ? '' : <>{usedOf(storage.usedBytes, storage.totalBytes, language)}<b>{percentText(share, language)}</b></>}</span>
      </span>
      <UsageBar percent={share ?? 0} color={share !== undefined && share >= 90 ? 'var(--ndc-kind-alert)' : 'var(--ndc-kind-disk)'} />
    </div>
  );
}

/** One task: what, on what, when; its words when it went wrong. */
export function TaskLine({ task }: { task: ProxmoxTask }) {
  const { t } = useI18n();
  const ago = useRelativeTime();
  const where = task.guest ?? (task.vmid ? String(task.vmid) : task.node);
  return (
    <li className="ndw-pve-task">
      <StatusDot state={task.state === 'ok' ? 'ok' : task.state === 'error' ? 'bad' : 'warn'} />
      <span className="ndw-pve-task-text" title={task.message}>{taskName(task.type, t)}<small>{[where, task.state === 'error' ? task.message : ''].filter(Boolean).join(' · ')}</small></span>
      <span className="ndw-kit-row-value">{task.state === 'running' ? t('widgets.proxmox.taskRunning') : ago(task.endedAt ?? task.startedAt)}</span>
    </li>
  );
}

