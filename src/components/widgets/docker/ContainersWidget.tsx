'use client';

import React, { useCallback, useState } from 'react';
import { Play, RotateCcw, Square, Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { SearchField } from '@/components/ui/SearchField';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { PagedList, pick, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { WidgetSettings } from '@/lib/pages/types';
import { CalmeWidget } from '@/widgets/calme';
import { WidgetHeaderActions } from '../WidgetHeaderActions';
import { DockerErrorNotice } from './DockerViews';
import { NoHostCallToAction } from './NoHost';
import { useDockerWorkspace, type DockerContainerSummary } from './DockerWorkspace';
import { listShape } from './listShape';
import { OfflineLine, WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

export const CONTAINER_STYLES = ['standard', 'compact'] as const;
type ContainerStyle = (typeof CONTAINER_STYLES)[number];
/** Lines shown before the list scrolls inside, when not chosen. */
const DEFAULT_LINES = 7;
const LINE_CHOICES = [4, 5, 6, 8, 10, 12, 16];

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
  const { t } = useI18n();
  const { config } = useConfig();
  const {
    hosts, activeHostId, setActiveHostId, visibleContainers, containersError, containersLoading,
    selectedContainerId, setSelectedContainerId, requestAction, actionLoading, hostsOnPage, explorerOnPage,
  } = useDockerWorkspace();
  const [localSearch, setLocalSearch] = useState('');
  const styleOf = (value: WidgetSettings) => pick<ContainerStyle>(value.style, CONTAINER_STYLES, compactByDefault ? 'compact' : 'standard');
  const compact = styleOf(settings) === 'compact';
  const searchable = (value: WidgetSettings) => (typeof value.search === 'boolean' ? value.search : styleOf(value) === 'standard');
  const lines = linesOf(settings);
  const [shape, setShape] = useState<{ height: number | null; columns: number }>({ height: null, columns: 1 });
  const search = (searchQuery || localSearch).toLowerCase();
  const filtered = visibleContainers.filter(container => !search
    || container.names?.some(name => name.toLowerCase().includes(search))
    || container.image?.toLowerCase().includes(search)
    || container.id?.toLowerCase().includes(search));

  // Exactly the chosen number of lines, measured: the next one starts below the fold, not half visible.
  // On the element itself: edit mode replaces the scrolling list with another one.
  const list = useCallback((element: HTMLDivElement | null) => {
    if (!element || lines === 'all') return undefined;
    const measure = () => {
      // Out of sight (another page, a list just replaced), every line is at 0: that says nothing.
      if (!element.clientWidth) return;
      const cards = Array.from(element.querySelectorAll<HTMLElement>('.nd-container-card'), card => card.offsetTop);
      setShape(current => {
        const next = listShape(cards, lines);
        return current.height === next.height && current.columns === next.columns ? current : next;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [lines]);

  // Beside the hosts widget, which already says what to connect, only its own quiet line.
  if (hosts.length === 0) return hostsOnPage
    ? <CalmeWidget title={t('widget.dockerContainerList.name')} editMode={editMode}><WidgetState title={t('Aucun conteneur')} /></CalmeWidget>
    : <NoHostCallToAction />;

  const cut = lines !== 'all' && shape.height !== null;
  const autoScroll = settings.autoScroll === true && lines !== 'all' && !editMode;
  // Out of reach: nothing known yet, or the containers it had, greyed and without actions.
  const unreachable = !!containersError && visibleContainers.length === 0;
  const offline = !!containersError && !unreachable;
  const actions = (config?.settings?.allowDockerActions ?? true) && !editMode && !offline;
  const running = visibleContainers.filter(container => container.state === 'running').length;

  const row = (container: DockerContainerSummary, key: string) => {
    const name = container.names[0]?.replace(/^\//, '') || container.id;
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
        {compact && <span className="nd-container-status" title={container.status}>{shortStatus(container.status)}</span>}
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
                <CalmeRow label={t('Défilement automatique')} info={t('dockerContainers.autoScrollHint')}>
                  <Switch label={t('Défilement automatique')} checked={draft.autoScroll === true} onChange={on => change({ autoScroll: on || null })} />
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
        {searchable(settings) && !unreachable && <SearchField size="s" value={localSearch} onChange={setLocalSearch} label={t('Filtrer les conteneurs...')} />}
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
          <div className={`nd-docker-container-list-scroll ${cut ? '' : 'is-unbounded'}`} style={cut ? { maxHeight: shape.height ?? undefined } : undefined}>
            <div ref={list} className={`nd-containers-grid ${compact ? 'is-compact' : ''}`}>{filtered.map(container => row(container, container.fullId))}</div>
          </div>
        ))}
        {!unreachable && !containersLoading && filtered.length === 0 && (
          <WidgetState title={search ? t('Aucun conteneur correspondant') : t('Aucun conteneur')} />
        )}
      </div>
    </CalmeWidget>
  );
}
