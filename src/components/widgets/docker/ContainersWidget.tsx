'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { Play, RotateCcw, Square, Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { byMost, ListTools, useListView, useSteadyOrder, ViewFields, type ViewField } from '@/components/widgets/content/ListView';
import { dockerJsonFetcher } from '@/lib/dockerErrorContract';
import type { ContainerLoad } from '@/lib/dockerStats';
import { decimal, sizeText } from '@/widgets/devices/format';
import { PagedList, pick, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { WidgetSettings } from '@/lib/pages/types';
import { CalmeWidget } from '@/widgets/calme';
import { WidgetHeaderActions } from '../WidgetHeaderActions';
import { DockerErrorNotice } from './DockerViews';
import { NoHostCallToAction } from './NoHost';
import { useDockerWorkspace, type DockerContainerSummary } from './DockerWorkspace';
import { useListShape } from './useListShape';
import { OfflineLine, WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

export const CONTAINER_STYLES = ['standard', 'compact'] as const;
type ContainerStyle = (typeof CONTAINER_STYLES)[number];
/** Lines shown before the list scrolls inside, when not chosen. */
const DEFAULT_LINES = 7;
const LINE_CHOICES = [4, 5, 6, 8, 10, 12, 16];
/** The engine lists the latest first. */
const SORTS = ['recent', 'name', 'state', 'cpu', 'memory'] as const;
const STATES = ['all', 'running', 'stopped'] as const;
const LOAD_MS = 15_000;
/** The stack a container was started with (Compose, Portainer…). */
const stackOf = (container: DockerContainerSummary) => container.labels?.['com.docker.compose.project'] ?? '';
const nameOf = (container: DockerContainerSummary) => container.names[0]?.replace(/^\//, '') || container.id;

/** `visibleRows`, or `itemsPerPage` of the former "Docker containers" widget. */
function linesOf(settings: WidgetSettings): number | 'all' {
  const value = settings.visibleRows ?? settings.itemsPerPage;
  if (value === 'all') return 'all';
  return typeof value === 'number' && value >= 1 && value <= 50 ? value : DEFAULT_LINES;
}

/** "Up 3 hours (healthy)" → "3 hours"; other states keep their text without the details in brackets. */
function shortStatus(status: string): string {
  const text = String(status || '').replace(/\s*\([^)]*\)/g, '').trim();
  return /^up\s/i.test(text) ? text.replace(/^up\s+/i, '') : text;
}

function stateOf(container: DockerContainerSummary) {
  if (container.state === 'running') return /unhealthy/i.test(container.status) ? 'warn' as const : 'ok' as const;
  return container.state === 'exited' || container.state === 'dead' ? 'bad' as const : 'off' as const;
}

/**
 * The containers of the active host. `standard`: one per line with its state
 * and actions; `compact`: short lines, on several columns when there is room.
 * Next to the explorer a line opens its container there. `compactByDefault` is
 * the former "Docker containers" widget, now this one.
 */
export function ContainersWidget({ editMode, searchQuery = '', settings = {}, onUpdateSettings, compactByDefault = false }: {
  editMode: boolean;
  searchQuery?: string;
  settings?: WidgetSettings;
  onUpdateSettings?: (settings: WidgetSettings) => void;
  compactByDefault?: boolean;
}) {
  const { t, language } = useI18n();
  const { config } = useConfig();
  const {
    hosts, activeHostId, setActiveHostId, visibleContainers, containersError, containersLoading,
    selectedContainerId, setSelectedContainerId, requestAction, actionLoading, hostsOnPage, explorerOnPage, onScreen,
  } = useDockerWorkspace();
  const [localSearch, setLocalSearch] = useState('');
  const styleOf = (value: WidgetSettings) => pick<ContainerStyle>(value.style, CONTAINER_STYLES, compactByDefault ? 'compact' : 'standard');
  const compact = styleOf(settings) === 'compact';
  const searchable = (value: WidgetSettings) => (typeof value.search === 'boolean' ? value.search : styleOf(value) === 'standard');
  const lines = linesOf(settings);
  const { list, shape } = useListShape(lines);
  const search = (searchQuery || localSearch).toLowerCase();
  const listView = useListView(settings), { view } = listView;
  const stacks = [...new Set(visibleContainers.map(stackOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const viewFields: ViewField[] = [
    { id: 'sort', label: t('widgets.view.sort'), options: SORTS.map(value => ({ value, label: t(`widgets.view.sort.${value}`) })) },
    { id: 'state', label: t('widgets.view.state'), options: STATES.map(value => ({ value, label: t(`widgets.view.state.${value}`) })) },
    // A chosen stack stays offered while its containers are away.
    ...(stacks.length > 1 || view.stack ? [{ id: 'stack', label: t('widgets.view.stack'), options: [{ value: '', label: t('widgets.view.everyStack') }, ...[...new Set([...stacks, ...(typeof view.stack === 'string' ? [view.stack] : [])])].map(value => ({ value, label: value }))] }] : []),
  ];
  const sort = pick(view.sort, SORTS, 'recent'), state = pick(view.state, STATES, 'all'), byLoad = sort === 'cpu' || sort === 'memory';
  // The engine measures each container for it: only while the list is sorted by it.
  const { data: loads } = useSWR<Record<string, ContainerLoad>>(byLoad && onScreen && activeHostId ? `/api/docker/${activeHostId}/stats` : null, dockerJsonFetcher, { refreshInterval: LOAD_MS, keepPreviousData: true });
  // Chosen in the widget; until then, what was once chosen for every list.
  const showsActions = (from: WidgetSettings) => (typeof from.actions === 'boolean' ? from.actions : config?.settings?.allowDockerActions ?? true);
  const load = (container: DockerContainerSummary) => { const own = loads?.[container.fullId]; return sort === 'cpu' ? own?.cpuPercent : own?.memUsage; };
  const measure = (container: DockerContainerSummary) => {
    const value = byLoad ? load(container) : undefined;
    return value === undefined ? undefined : sort === 'cpu' ? `${decimal(value, value < 10 ? 1 : 0, language)}${language === 'en' ? '%' : ' %'}` : sizeText(value, language);
  };
  const kept = visibleContainers.filter(container => (state === 'all' || (container.state === 'running') === (state === 'running'))
    && (typeof view.stack !== 'string' || !view.stack || stackOf(container) === view.stack));
  if (sort === 'name') kept.sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }));
  else if (sort === 'state') kept.sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running'));
  else if (byLoad) kept.sort(byMost(load));
  const { items: ordered, hold } = useSteadyOrder(kept, container => container.fullId);
  const filtered = ordered.filter(container => !search
    || container.names?.some(name => name.toLowerCase().includes(search))
    || container.image?.toLowerCase().includes(search)
    || container.id?.toLowerCase().includes(search));

  // Beside the hosts widget, which already says what to connect, only its own quiet line.
  if (hosts.length === 0) return hostsOnPage
    ? <CalmeWidget title={t('widget.dockerContainerList.name')} editMode={editMode}><WidgetState title={t('Aucun conteneur')} /></CalmeWidget>
    : <NoHostCallToAction />;

  const cut = lines !== 'all' && shape.height !== null;
  const autoScroll = settings.autoScroll === true && lines !== 'all' && !editMode;
  // Out of reach: nothing known yet, or the containers it had, greyed and without actions.
  const unreachable = !!containersError && visibleContainers.length === 0;
  const offline = !!containersError && !unreachable;
  const actions = showsActions(settings) && !editMode && !offline;
  const running = visibleContainers.filter(container => container.state === 'running').length;

  const row = (container: DockerContainerSummary, key: string) => {
    const name = nameOf(container), used = measure(container);
    const selected = explorerOnPage && selectedContainerId === container.fullId;
    const open = () => setSelectedContainerId(container.fullId);
    const act = (action: Parameters<typeof requestAction>[1]) => (event: React.MouseEvent) => { event.stopPropagation(); requestAction(container.fullId, action, name); };
    return (
      <div
        key={key}
        className={`nd-container-card ${compact ? 'is-compact' : ''} ${selected ? 'is-selected' : ''}`}
        {...(explorerOnPage ? {
          role: 'button', tabIndex: 0, 'aria-pressed': selected, onClick: open,
          onKeyDown: (event: React.KeyboardEvent) => {
            if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
            event.preventDefault();
            open();
          },
        } : {})}
      >
        <span className="nd-container-text">
          <span className="nd-container-name"><span title={name}>{name}</span><StatusDot state={stateOf(container)} title={container.status} /></span>
          <span className="nd-container-image" title={container.image}>{container.image.split('@')[0]}</span>
          {!compact && <span className="nd-container-status">{container.status}</span>}
        </span>
        {(compact || used) && <span className={`nd-container-status ${used ? 'is-measure' : ''}`} title={container.status}>{used ?? shortStatus(container.status)}</span>}
        {actions && (
          <span className="nd-container-actions">
            {container.state === 'running' ? (
              <>
                <IconButton label={t('docker.restartNamed', { name })} title={t('Redémarrer')} onClick={act('restart')} disabled={!!actionLoading}><RotateCcw /></IconButton>
                <IconButton label={t('docker.stopNamed', { name })} title={t('Arrêter')} tone="danger" onClick={act('stop')} disabled={!!actionLoading}><Square /></IconButton>
              </>
            ) : (
              <>
                <IconButton label={t('docker.startNamed', { name })} title={t('Démarrer')} onClick={act('start')} disabled={!!actionLoading}><Play /></IconButton>
                <IconButton label={t('docker.removeNamed', { name })} title={t('Supprimer')} tone="danger" onClick={act('remove')} disabled={!!actionLoading}><Trash2 /></IconButton>
              </>
            )}
          </span>
        )}
      </div>
    );
  };

  return (
    <CalmeWidget title={t('widget.dockerContainerList.name')} editMode={editMode} aside={!containersError && visibleContainers.length > 0 ? `${running}/${visibleContainers.length}` : undefined}>
      {editMode && onUpdateSettings && (
        <WidgetHeaderActions>
          <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.dockerContainerList.name') })} settings={settings} onSave={onUpdateSettings} width={460}>
            {(draft, change) => (
              <>
                <CalmeField label={t('widgets.display')}>
                  <Segmented label={t('widgets.display')} value={styleOf(draft)} options={CONTAINER_STYLES.map(value => ({ value, label: t(`dockerList.style.${value}`) }))} onChange={value => change({ style: value })} />
                </CalmeField>
                <CalmeField label={t('dockerList.rowsLabel')}>
                  <CustomSelect
                    ariaLabel={t('dockerList.rowsLabel')}
                    value={String(linesOf(draft))}
                    options={[...new Set([...LINE_CHOICES, DEFAULT_LINES, ...(typeof linesOf(draft) === 'number' ? [linesOf(draft) as number] : [])])].sort((a, b) => a - b)
                      .map(count => ({ value: String(count), label: t('dockerList.rows', { count }) })).concat({ value: 'all', label: t('Tout afficher') })}
                    onChange={value => change({ visibleRows: value === 'all' ? 'all' : Number(value), itemsPerPage: null })}
                  />
                </CalmeField>
                <ViewFields fields={viewFields} settings={draft} onChange={change} />
                <CalmeRow label={t('Défilement automatique')} info={t('dockerContainers.autoScrollHint')}>
                  <Switch label={t('Défilement automatique')} checked={draft.autoScroll === true} onChange={on => change({ autoScroll: on || null })} />
                </CalmeRow>
                <CalmeRow label={t('widgets.explorer.actions')} info={t('dockerList.actionsHint')}>
                  <Switch label={t('widgets.explorer.actions')} checked={showsActions(draft)} onChange={on => change({ actions: on })} />
                </CalmeRow>
                <CalmeRow label={t('dockerList.search')}>
                  <Switch label={t('dockerList.search')} checked={searchable(draft)} onChange={on => change({ search: on })} />
                </CalmeRow>
              </>
            )}
          </WidgetSettingsButton>
        </WidgetHeaderActions>
      )}
      <div className={`nd-containers ${offline ? 'is-offline' : ''}`}>
        {!hostsOnPage && hosts.length > 1 && (
          <CustomSelect inline ariaLabel={t('Hôtes Docker')} value={activeHostId ?? hosts[0].id} onChange={id => { setActiveHostId(id); setSelectedContainerId(null); }} options={hosts.map(host => ({ value: host.id, label: host.name }))} />
        )}
        {searchable(settings) && !unreachable && <ListTools query={localSearch} onQuery={setLocalSearch} label={t('Filtrer les conteneurs...')} fields={viewFields} settings={settings} list={listView} onSave={onUpdateSettings} />}
        {containersLoading && visibleContainers.length === 0 && <WidgetLoading rows={compact ? [34, 34, 34] : [58, 58, 58]} />}
        {unreachable && <DockerErrorNotice error={containersError} compact />}
        {offline && <OfflineLine />}
        {filtered.length > 0 && (autoScroll ? (
          <PagedList
            items={filtered}
            perPage={(lines as number) * shape.columns}
            autoScroll
            keyOf={container => container.fullId}
            render={rows => <div ref={list} className={`nd-containers-grid ${compact ? 'is-compact' : ''}`}>{rows.map(({ item, key }) => row(item, key))}</div>}
          />
        ) : (
          <div className={`nd-docker-container-list-scroll ${cut ? '' : 'is-unbounded'}`} style={cut ? { maxHeight: shape.height ?? undefined } : undefined} {...hold}>
            <div ref={list} className={`nd-containers-grid ${compact ? 'is-compact' : ''}`}>{filtered.map(container => row(container, container.fullId))}</div>
          </div>
        ))}
        {!unreachable && !containersLoading && filtered.length === 0 && (
          <WidgetState title={search || kept.length < visibleContainers.length ? t('Aucun conteneur correspondant') : t('Aucun conteneur')} />
        )}
      </div>
    </CalmeWidget>
  );
}
