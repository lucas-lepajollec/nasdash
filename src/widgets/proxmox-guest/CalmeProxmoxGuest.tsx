'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, ExternalLink, Play, PowerOff, RotateCcw, Square } from 'lucide-react';
import { CalmeHeading, CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import CustomSelect from '@/components/shared/CustomSelect';
import { LogFields, showsLogs } from '@/components/terminal/LogView';
import { Button, IconButton } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';
import type { KitTools } from '@/components/widgets/content/KitWidget';
import { shows, ShowSwitches } from '@/components/widgets/content/ShowSwitches';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { guestMachine } from '@/lib/terminal/machines';
import type { ProxmoxGuest, ProxmoxGuestTasks, ProxmoxNode, ProxmoxSummary, ProxmoxTask, ProxmoxTaskLog } from '@/lib/widgetData/contracts';
import { uptimeText } from '@/widgets/devices/format';
import { GuestOverview, useGuestActions, useGuestDetail, useGuestReading, useGuestState, type GuestSource } from '../proxmox/guest';
import { ProxmoxKit } from '../proxmox/ProxmoxKit';
import { ProxmoxLogs } from '../proxmox/ProxmoxLogs';
import { ProxmoxServersDialog } from '../proxmox/ServerAccessDialog';
import { ProtectButton, useProxmoxRights } from '../proxmox/useRights';
import { Snapshots } from './Snapshots';
import { useGuestSelection } from '../proxmox/selection';
import { guestTone, proxmoxPace, shownGuest, taskName, worthTelling, type ProxmoxWidgetProps } from '../proxmox/shared';

type Props = ProxmoxWidgetProps & { showSensitive: boolean };
/** How long a task that failed is still told on its machine. */
const RECENT_MS = 3 * 86_400_000;

/**
 * One virtual machine or container of a Proxmox server, beside its list and
 * drawn with the Docker explorer's own parts: the machine's card, with its
 * snapshots, and its logs under it. Only that machine: its server opens from
 * the servers widget, its backups from the backups widget, its terminal is in
 * the Terminal widget and its load in the machines widgets. Without a list on
 * the page, it chooses its machine itself.
 */
export default function CalmeProxmoxGuest(props: Props) {
  const { t } = useI18n();
  return (
    <ProxmoxKit widget="proxmox-guest" title={t('widgets.terminal.machine')} refreshMs={proxmoxPace} skeleton={[40, 70, 120]} bare {...props}
      extraSettings={(draft, change) => (
        <>
          <CalmeHeading>{t('widgets.proxmox.settings.card')}</CalmeHeading>
          <ShowSwitches draft={draft} change={change} parts={[
            { id: 'load', label: t('widgets.explorer.load') },
            { id: 'facts', label: t('widgets.proxmox.settings.facts'), info: t('widgets.proxmox.settings.factsHint') },
            { id: 'snapshots', label: t('widgets.proxmox.fact.snapshots') },
            { id: 'actions', label: t('widgets.explorer.actions'), info: t('widgets.proxmox.settings.actionsHint') },
          ]} />
          {shows(draft, 'actions') && <CalmeRow label={t('widgets.proxmox.confirmSetting')} info={t('widgets.proxmox.confirmHint')}><Switch label={t('widgets.proxmox.confirmSetting')} checked={draft.confirm !== false} onChange={on => change({ confirm: on ? null : false })} /></CalmeRow>}
          <CalmeHeading>{t('Logs')}</CalmeHeading>
          <LogFields draft={draft} change={change}><AccessRow settings={draft} /></LogFields>
        </>
      )}>
      {(data, tools) => <Detail data={data} tools={tools} {...props} />}
    </ProxmoxKit>
  );
}

/** Where NasDash may read the logs of the machines: the same window as on the connection. */
function AccessRow({ settings }: { settings: Props['settings'] }) {
  const { t } = useI18n();
  const { config } = useConfig();
  const { connection } = useGuestSelection(settings);
  const [open, setOpen] = useState(false);
  const instance = config?.integrations?.find(item => item.id === connection);
  if (!instance) return null;
  return (
    <CalmeRow label={t('widgets.proxmox.access.manage')} info={t('widgets.proxmox.access.manageHint')}>
      <Button size="s" onClick={() => setOpen(true)}>{t('widgets.proxmox.access.manageOpen')}</Button>
      {open && <ProxmoxServersDialog instance={instance} onClose={() => setOpen(false)} />}
    </CalmeRow>
  );
}

function Detail({ data, tools, widgetId, settings, editMode, isVisible, showSensitive }: Props & { data: ProxmoxSummary; tools: KitTools }) {
  const { t } = useI18n();
  const { user } = useConfig();
  const selection = useGuestSelection(settings);
  const root = useRef<HTMLDivElement>(null);
  // Picked in a list placed above (a phone): the detail comes into view.
  const seen = useRef(selection.revealed);
  useEffect(() => {
    if (seen.current === selection.revealed) return;
    seen.current = selection.revealed;
    const box = root.current?.getBoundingClientRect();
    if (box && (box.top > window.innerHeight - 200 || box.bottom < 120)) root.current!.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [selection.revealed]);
  const guest = shownGuest(data.guests, selection.picked);
  const source: GuestSource = { widget: 'proxmox-guest', widgetId, settings };
  const { act, question } = useGuestActions(tools, source);
  if (!guest) return <div className="ndc-box"><WidgetState title={t('widgets.proxmox.noGuest')} /></div>;
  const control = data.canControl === true && !editMode && shows(settings, 'actions');
  const head = <Head guest={guest} data={data} act={act} busy={tools.busy !== null} settings={settings} control={control} choice={selection.hasList ? undefined : id => selection.pick(id)} />;
  return (
    <div ref={root} className="ndw-pve-detail">
      <Machine key={guest.id} head={head} guest={guest} nodes={data.nodes} source={source} admin={user?.role === 'admin'} control={control} act={act} isVisible={isVisible} showSensitive={showSensitive} />
      {question}
    </div>
  );
}

/** Which machine, how it is, and what can be done to it. */
function Head({ guest, data, act, busy, settings, control, choice }: { guest: ProxmoxGuest; data: ProxmoxSummary; act: ReturnType<typeof useGuestActions>['act']; busy: boolean; settings: Props['settings']; control: boolean; choice?: (id: string) => void }) {
  const { t } = useI18n();
  const stateOf = useGuestState();
  const rights = useProxmoxRights(settings), power = control && rights.may('power'), safe = rights.isProtected(guest.id);
  const running = guest.state === 'running', held = busy || !!guest.pending || !!guest.lock;
  const state = stateOf(guest) || (guest.uptimeSeconds ? t('widgets.games.upFor', { time: uptimeText(guest.uptimeSeconds, t) }) : t('widgets.proxmox.state.running'));
  const label = (item: ProxmoxGuest) => <span className="ndw-pve-name"><StatusDot state={guestTone(item)} /><span>{item.name}</span></span>;
  const link = data.link ? `${data.link}/#v1:0:=${encodeURIComponent(`${guest.kind === 'lxc' ? 'lxc' : 'qemu'}/${guest.vmid}`)}:4` : undefined;
  return (
    <header className="nd-docker-detail-header ndw-pve-head">
      <div className="ndw-pve-id">
        {choice
          ? <CustomSelect inline ariaLabel={t('widgets.terminal.machine')} value={guest.id} onChange={choice} options={data.guests.map(item => ({ value: item.id, label: label(item) }))} />
          : <h3 className="nd-docker-detail-title">{label(guest)}</h3>}
        <span className="nd-docker-detail-image">{[`${guest.kind === 'lxc' ? 'LXC' : 'VM'} ${guest.vmid}`, guest.node, state].join(' · ')}</span>
      </div>
      <span className="ndw-pve-actions">
        {(busy || guest.pending) && <span className="nd-spinner" aria-hidden="true" />}
        {link && <IconButton size="m" label={t('widgets.proxmox.openIn')} href={link} target="_blank" rel="noopener noreferrer"><ExternalLink /></IconButton>}
        {control && <ProtectButton guest={guest} settings={settings} />}
        {power && (running ? !safe && (
          <>
            <IconButton size="m" label={t('widgets.proxmox.actionOf.reboot', { name: guest.name })} title={t('widgets.proxmox.action.reboot')} disabled={held} onClick={() => act(guest, 'reboot')}><RotateCcw /></IconButton>
            <IconButton size="m" tone="danger" label={t('widgets.proxmox.actionOf.shutdown', { name: guest.name })} title={t('widgets.proxmox.action.shutdown')} disabled={held} onClick={() => act(guest, 'shutdown')}><Square /></IconButton>
            <IconButton size="m" tone="danger" label={t('widgets.proxmox.actionOf.stop', { name: guest.name })} title={t('widgets.proxmox.action.stop')} disabled={held} onClick={() => act(guest, 'stop')}><PowerOff /></IconButton>
          </>
        ) : <IconButton size="m" label={t('widgets.proxmox.actionOf.start', { name: guest.name })} title={t('widgets.proxmox.action.start')} disabled={held} onClick={() => act(guest, 'start')}><Play /></IconButton>)}
      </span>
    </header>
  );
}

/** The card of a machine with its snapshots, then its logs, as for a container. */
function Machine({ head, guest, nodes, source, admin, control, act, isVisible, showSensitive }: { head: React.ReactNode; guest: ProxmoxGuest; nodes: readonly ProxmoxNode[]; source: GuestSource; /** Its snapshots and logs are for administrators only. */ admin: boolean; control: boolean; act: ReturnType<typeof useGuestActions>['act']; isVisible: boolean; showSensitive: boolean }) {
  const { config } = useConfig();
  const { connection } = useGuestSelection(source.settings);
  const detail = useGuestDetail(source, guest.id);
  const machine = guestMachine(config, connection, guest);
  return (
    <div className="ndw-pve-stack">
      <div className="nd-docker-detail">
        {head}
        <GuestOverview guest={guest} source={source} detail={detail} load={shows(source.settings, 'load')} facts={shows(source.settings, 'facts')} counts={!admin && shows(source.settings, 'snapshots')} />
        {admin && <LatestTask guest={guest} source={source} />}
        {admin && shows(source.settings, 'snapshots') && <Snapshots guest={guest} source={source} control={control} act={act} />}
      </div>
      {admin && guest.state === 'running' && showsLogs(source.settings) && (
        <ProxmoxLogs machine={machine} source={source} isVisible={isVisible} hidden={!showSensitive}
          // A virtual machine is read through its guest agent: without one, only an access of its own shows its logs.
          mute={machine?.through?.kind === 'vm' && detail?.agent === false}
          server={{ node: nodes.find(node => node.id === guest.node) ?? { id: guest.node }, nodes }} own={{ guest: guest.id, name: guest.name, addresses: detail?.addresses }} />
      )}
    </div>
  );
}

const worthShowing = (task: ProxmoxTask) => task.state === 'running' || (task.state === 'error' && Date.now() - (task.endedAt ?? task.startedAt) < RECENT_MS);

/** What Proxmox is doing with this machine now, or did and failed at lately: one line, and what the task wrote. */
function LatestTask({ guest, source }: { guest: ProxmoxGuest; source: GuestSource }) {
  const [open, setOpen] = useState(false);
  const { data } = useGuestReading<ProxmoxGuestTasks>(source, guest.id, { part: 'tasks', refreshInterval: guest.pending || guest.lock ? 3_000 : 30_000 });
  const latest = data?.tasks.find(worthTelling);
  // Failed since, then done: nothing to tell any more.
  if (!latest || !worthShowing(latest)) return null;
  return <div className="ndw-pve-latest"><HistoryLine key={latest.id} task={latest} guest={guest} source={source} open={open} onToggle={() => setOpen(!open)} /></div>;
}

function HistoryLine({ task, guest, source, open, onToggle }: { task: ProxmoxTask; guest: ProxmoxGuest; source: GuestSource; open: boolean; onToggle: () => void }) {
  const { t, locale } = useI18n();
  const ago = useRelativeTime();
  const running = task.state === 'running';
  const { data, error } = useGuestReading<ProxmoxTaskLog>(source, guest.id, { part: task.id, enabled: open, refreshInterval: running ? 3_000 : 0 });
  // What a task ends with says how it went.
  const log = useCallback((element: HTMLDivElement | null) => { if (element && data) element.scrollTop = element.scrollHeight; }, [data]);
  const tone = (line: string) => (/^(?:TASK )?ERROR/i.test(line) ? 'nd-terminal-line--error' : /^(?:TASK )?WARN/i.test(line) ? 'nd-terminal-line--warn' : '');
  return (
    <>
      <button type="button" className={`ndw-pve-history-line ${open ? 'is-open' : ''}`} aria-expanded={open} onClick={onToggle}>
        <ChevronRight aria-hidden="true" />
        <StatusDot state={task.state === 'ok' ? 'ok' : task.state === 'error' ? 'bad' : 'warn'} />
        <span className="ndw-pve-task-text">{taskName(task.type, t)}{task.state === 'error' && task.message && <small>{task.message}</small>}</span>
        <span className="ndw-kit-row-value" title={new Date(task.startedAt).toLocaleString(locale)}>{running ? t('widgets.proxmox.taskRunning') : ago(task.endedAt ?? task.startedAt)}</span>
      </button>
      {open && (
        <div ref={log} className="nd-terminal ndw-pve-log">
          {data ? (data.lines.length ? data.lines.map((line, index) => <span key={index} className={`nd-terminal-line ${tone(line)}`}>{line}{'\n'}</span>) : t('Aucun log disponible'))
            : error ? t(error instanceof Error ? error.message : 'widgets.error.network') : <span className="nd-spinner" aria-hidden="true" />}
        </div>
      )}
    </>
  );
}
