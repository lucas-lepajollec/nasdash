'use client';

import React, { useState } from 'react';
import { Play, RotateCcw, ShieldCheck, Square } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import type { ProxmoxGuest, ProxmoxGuestAction, ProxmoxSummary } from '@/lib/widgetData/contracts';
import type { WidgetSettings } from '@/lib/pages/types';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { pick } from '@/components/widgets/content/kit';
import type { KitTools } from '@/components/widgets/content/KitWidget';
import { IconButton } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { byMost, ListTools, useListView, useSteadyOrder, ViewFields, type ViewField } from '@/components/widgets/content/ListView';
import { WidgetState } from '@/components/ui/WidgetState';
import { decimal, sizeText, uptimeText } from '@/widgets/devices/format';
import { guestTone, proxmoxPace, shownGuest, type ProxmoxWidgetProps } from '../proxmox/shared';
import { useGuestActions, useGuestState, type GuestSource } from '../proxmox/guest';
import { ProxmoxKit } from '../proxmox/ProxmoxKit';
import { useProxmoxRights } from '../proxmox/useRights';
import { useGuestSelection } from '../proxmox/selection';
import { useListShape } from '@/components/widgets/docker/useListShape';
import { GuestDialog } from './GuestDialog';

const STYLES = ['standard', 'compact'] as const;
const SORTS = ['name', 'id', 'state', 'cpu', 'memory', 'uptime'] as const;
const STATES = ['all', 'running', 'stopped'] as const;
const KINDS = ['all', 'vm', 'lxc'] as const;
/** Lines shown before the list scrolls inside. */
const DEFAULT_LINES = 8;
const LINES = [4, 6, 8, 10, 12, 16] as const;
const linesOf = ({ visibleRows }: WidgetSettings): number | 'all' => (visibleRows === 'all' ? 'all' : typeof visibleRows === 'number' && visibleRows >= 1 && visibleRows <= 50 ? visibleRows : DEFAULT_LINES);
const styleOf = (settings: WidgetSettings) => pick(settings.style, STYLES, 'standard');
const searchable = (settings: WidgetSettings) => (typeof settings.search === 'boolean' ? settings.search : styleOf(settings) === 'standard');

/** How the list is sorted and filtered: by what the servers have, only. */
function useViewFields() {
  const { t } = useI18n();
  return (data: ProxmoxSummary | undefined, settings: WidgetSettings): ViewField[] => {
    const field = (id: string, label: string, every: string, values: string[]): ViewField[] => {
      const known = [...new Set([...values, ...(typeof settings[id] === 'string' && settings[id] ? [settings[id] as string] : [])])];
      return known.length > (id === 'tag' ? 0 : 1) || settings[id] ? [{ id, label, options: [{ value: '', label: every }, ...known.map(value => ({ value, label: value }))] }] : [];
    };
    return [
      { id: 'sort', label: t('widgets.view.sort'), options: SORTS.map(value => ({ value, label: t(value === 'id' ? 'widgets.proxmox.sort.id' : `widgets.view.sort.${value}`) })) },
      { id: 'state', label: t('widgets.view.state'), options: STATES.map(value => ({ value, label: t(`widgets.view.state.${value}`) })) },
      { id: 'kind', label: t('widgets.view.kind'), options: KINDS.map(value => ({ value, label: t(`widgets.proxmox.kind.${value}`) })) },
      ...field('tag', t('widgets.proxmox.tag'), t('widgets.proxmox.everyTag'), [...new Set(data?.guests.flatMap(guest => guest.tags) ?? [])].sort((a, b) => a.localeCompare(b))),
      ...field('node', t('widgets.proxmox.tab.server'), t('widgets.proxmox.everyNode'), data?.nodes.map(node => node.id) ?? []),
    ];
  };
}

/**
 * The virtual machines and containers of a Proxmox server or cluster, listed
 * as Docker's containers are: `standard`, one per line with its state and
 * controls; `compact`, short lines on several columns. Their load belongs to
 * the machines widgets, which read the same connection. A press opens one: in
 * the detail widget of the same page, or in a dialog without it.
 */
export default function CalmeProxmoxGuests(props: ProxmoxWidgetProps) {
  const { t } = useI18n();
  const fieldsOf = useViewFields();
  return (
    <ProxmoxKit widget="proxmox-guests" refreshMs={proxmoxPace} skeleton={[44, 44, 44, 44, 44]} {...props}
      aside={data => { const own = arranged(data.guests, { ...props.settings, state: null }); return own.length > 0 && <span className="ndc-title-note">{own.filter(guest => guest.state === 'running').length}/{own.length}</span>; }}
      extraSettings={(draft, change, data) => (
        <>
          <CalmeField label={t('widgets.display')}>
            <Segmented label={t('widgets.display')} value={styleOf(draft)} options={STYLES.map(value => ({ value, label: t(`dockerList.style.${value}`) }))} onChange={style => change({ style })} />
          </CalmeField>
          <CalmeRow label={t('dockerList.rowsLabel')}>
            <div style={{ width: 180 }}><CustomSelect ariaLabel={t('dockerList.rowsLabel')} value={String(linesOf(draft))} options={[...LINES.map(count => ({ value: String(count), label: t('dockerList.rows', { count }) })), { value: 'all', label: t('Tout afficher') }]} onChange={value => change({ visibleRows: value === 'all' ? 'all' : Number(value) === DEFAULT_LINES ? null : Number(value) })} /></div>
          </CalmeRow>
          <ViewFields fields={fieldsOf(data, draft)} settings={draft} onChange={change} />
          {(data?.nodes.length ?? 0) > 1 && (
            <CalmeRow label={t('widgets.proxmox.byNode')}><Switch label={t('widgets.proxmox.byNode')} checked={draft.byNode === true} onChange={on => change({ byNode: on || null })} /></CalmeRow>
          )}
          <CalmeRow label={t('widgets.proxmox.search')}><Switch label={t('widgets.proxmox.search')} checked={searchable(draft)} onChange={on => change({ search: on })} /></CalmeRow>
          <CalmeRow label={t('widgets.proxmox.confirmSetting')} info={t('widgets.proxmox.confirmHint')}><Switch label={t('widgets.proxmox.confirmSetting')} checked={draft.confirm !== false} onChange={on => change({ confirm: on ? null : false })} /></CalmeRow>
        </>
      )}>
      {(data, tools) => <Guests data={data} tools={tools} {...props} />}
    </ProxmoxKit>
  );
}

/** What a guest is sorted by, when it is a figure. */
const FIGURES: Partial<Record<(typeof SORTS)[number], (guest: ProxmoxGuest) => number | undefined>> = { cpu: guest => guest.cpuPercent, memory: guest => guest.memoryBytes, uptime: guest => guest.uptimeSeconds };

function arranged(guests: readonly ProxmoxGuest[], view: WidgetSettings) {
  const sort = pick(view.sort, SORTS, 'name'), state = pick(view.state, STATES, 'all'), kind = pick(view.kind, KINDS, 'all'), figure = FIGURES[sort];
  // What an action is under way for stays in sight, whatever it becomes.
  const list = guests.filter(guest => (kind === 'all' || guest.kind === kind) && (state === 'all' || guest.pending || (guest.state === 'stopped') === (state === 'stopped'))
    && (typeof view.tag !== 'string' || !view.tag || guest.tags.includes(view.tag)) && (typeof view.node !== 'string' || !view.node || guest.node === view.node));
  if (sort === 'id') list.sort((a, b) => a.vmid - b.vmid);
  else if (sort === 'state') list.sort((a, b) => Number(a.state === 'stopped') - Number(b.state === 'stopped'));
  else if (figure) list.sort(byMost(figure));
  return list;
}

function Guests({ data, tools, widgetId, settings, editMode, onUpdateSettings }: ProxmoxWidgetProps & { data: ProxmoxSummary; tools: KitTools }) {
  const { t, language } = useI18n();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const source: GuestSource = { widget: 'proxmox-guests', widgetId, settings };
  const { act, question } = useGuestActions(tools, source);
  const rights = useProxmoxRights(settings);
  const selection = useGuestSelection(settings);
  const compact = styleOf(settings) === 'compact';
  const { list, shape } = useListShape(linesOf(settings));
  const listView = useListView(settings), { view } = listView, sort = pick(view.sort, SORTS, 'name');
  const fields = useViewFields()(data, view);
  const { items, hold } = useSteadyOrder(arranged(data.guests, view), guest => guest.id);
  const words = query.trim().toLowerCase();
  const guests = items.filter(guest => !words || guest.name.toLowerCase().includes(words) || String(guest.vmid).includes(words) || guest.tags.some(tag => tag.toLowerCase().includes(words)));
  const measure = (guest: ProxmoxGuest) => (guest.pending ? undefined
    : sort === 'cpu' && guest.cpuPercent !== undefined ? `${decimal(guest.cpuPercent, guest.cpuPercent < 10 ? 1 : 0, language)}${language === 'en' ? '%' : ' %'}`
      : sort === 'memory' && guest.memoryBytes ? sizeText(guest.memoryBytes, language) : undefined);
  const control = data.canControl === true && !editMode && rights.may('power');
  const groups = settings.byNode === true && data.nodes.length > 1 ? data.nodes.map(node => ({ id: node.id, guests: guests.filter(guest => guest.node === node.id) })).filter(group => group.guests.length) : [{ id: '', guests }];
  const opened = open && !selection.hasDetail ? data.guests.find(guest => guest.id === open) : undefined;
  const shown = selection.hasDetail ? shownGuest(data.guests, selection.picked)?.id : undefined;
  const choose = (guest: ProxmoxGuest) => { if (selection.hasDetail) selection.pick(guest.id, true); else if (!editMode) setOpen(guest.id); };
  return (
    <div className="nd-containers ndw-pve-list">
      {searchable(settings) && <ListTools query={query} onQuery={setQuery} label={t('widgets.proxmox.find')} fields={fields} settings={settings} list={listView} onSave={onUpdateSettings} />}
      {guests.length > 0 && (
        <div className={`nd-docker-container-list-scroll ${shape.height === null ? 'is-unbounded' : ''}`} style={shape.height === null ? undefined : { maxHeight: shape.height }} {...hold}>
          <div ref={list} className={`nd-containers-grid ${compact ? 'is-compact' : ''}`}>
            {groups.map(group => (
              <React.Fragment key={group.id}>
                {group.id && <h4 className="nd-type-label">{group.id}</h4>}
                {group.guests.map(guest => <Guest key={guest.id} guest={guest} measure={measure(guest)} compact={compact} showNode={!group.id && data.nodes.length > 1} control={control} safe={data.canControl === true && rights.isProtected(guest.id)} selected={selection.hasDetail ? guest.id === shown : undefined} busy={tools.busy?.endsWith(`:${guest.id}`) === true} onOpen={() => choose(guest)} onAction={action => act(guest, action)} />)}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
      {guests.length === 0 && <WidgetState title={data.guests.length > 0 ? t('widgets.proxmox.noMatch') : t('widgets.proxmox.noGuest')} />}
      {opened && <GuestDialog guest={opened} source={source} control={data.canControl === true && rights.may('power')} safe={rights.isProtected(opened.id)} busy={tools.busy !== null} onAction={action => act(opened, action)} onClose={() => setOpen(null)} />}
      {question}
    </div>
  );
}

/** One guest, on the line of a container: its name and dot, what it is, how long it has been up. */
function Guest({ guest, measure, compact, showNode, control, safe, selected, busy, onOpen, onAction }: { guest: ProxmoxGuest; /** What the list is sorted by. */ measure?: string; compact: boolean; showNode: boolean; control: boolean; /** Protected: NasDash never stops it. */ safe: boolean; /** Shown in the detail widget; undefined without one. */ selected?: boolean; busy: boolean; onOpen: () => void; onAction: (action: ProxmoxGuestAction) => void }) {
  const { t } = useI18n();
  const stateOf = useGuestState();
  const held = busy || !!guest.lock, uptime = guest.uptimeSeconds ? uptimeText(guest.uptimeSeconds, t) : '';
  const state = stateOf(guest) || (uptime ? (compact ? uptime : t('widgets.games.upFor', { time: uptime })) : t('widgets.proxmox.state.running'));
  const button = (action: ProxmoxGuestAction, icon: React.ReactNode) => (
    <IconButton label={t(`widgets.proxmox.actionOf.${action}`, { name: guest.name })} title={t(`widgets.proxmox.action.${action}`)} tone={action === 'shutdown' ? 'danger' : undefined} disabled={held}
      onClick={event => { event.stopPropagation(); onAction(action); }}>{icon}</IconButton>
  );
  return (
    <div className={`nd-container-card ${compact ? 'is-compact' : ''} ${selected ? 'is-selected' : ''}`} role="button" tabIndex={0} aria-pressed={selected} aria-label={t('widgets.proxmox.open', { name: guest.name })} onClick={onOpen}
      onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onOpen(); } }}>
      <span className="nd-container-text">
        <span className="nd-container-name"><span title={guest.name}>{guest.name}</span><StatusDot state={guestTone(guest)} title={state} />{safe && <ShieldCheck className="nd-container-safe" aria-label={t('widgets.proxmox.protected')} />}</span>
        <span className="nd-container-image">{[`${guest.kind === 'lxc' ? 'LXC' : 'VM'} ${guest.vmid}`, showNode ? guest.node : ''].filter(Boolean).join(' · ')}</span>
        {!compact && <span className="nd-container-status">{state}</span>}
      </span>
      {(compact || measure) && <span className={`nd-container-status ${measure ? 'is-measure' : ''}`}>{measure ?? state}</span>}
      {control && (
        <span className="nd-container-actions">
          {busy || guest.pending ? <span className="nd-spinner" aria-hidden="true" />
            : guest.state === 'running' ? !safe && <>{button('reboot', <RotateCcw />)}{button('shutdown', <Square />)}</> : button('start', <Play />)}
        </span>
      )}
    </div>
  );
}
