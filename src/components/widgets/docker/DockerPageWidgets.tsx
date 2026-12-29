'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { WidgetSettings } from '@/lib/pages/types';
import { AlertCircle, Container, Database, Layers, Loader2, RefreshCw } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { Emoji } from '../../shared/Emoji';
import { ContainerDetailView, DockerErrorNotice, ImagesTab, VolumesTab } from './DockerViews';
import { useDockerWorkspace } from './DockerWorkspace';
import { HostRows } from './HostRows';
import { NoHostCallToAction } from './NoHost';
import useSWR from 'swr';
import { dockerJsonFetcher } from '@/lib/dockerErrorContract';
import type { ContainerLoad } from '@/lib/dockerStats';
import { decimal, sizeText } from '@/widgets/devices/format';
import CustomSelect from '@/components/shared/CustomSelect';
import { CalmeWidget } from '@/widgets/calme';
import { WidgetSettingsButton } from '../content/kit';
import { LogFields } from '@/components/terminal/LogView';
import { CalmeHeading, CalmeOrderList, CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { shows, ShowSwitches } from '../content/ShowSwitches';
import { Segmented, Tabs } from '@/components/ui/Choices';
import { Figure, Figures, StatusDot } from '@/components/ui/Parts';
import { OfflineLine, WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

/**
 * The historical Docker page, split into linked widgets. Their markup and
 * behaviour are those of the former page; widgets on the same page share the
 * active host and the selected container through the Docker workspace.
 */

interface DockerWidgetProps {
  editMode: boolean;
  searchQuery?: string;
  showSensitive?: boolean;
  isVisible?: boolean;
}

/** Running and stopped containers of the active host; a dash while they load. */
function DockerCounters({ loading }: { loading: boolean }) {
  const { t } = useI18n();
  const { visibleContainers } = useDockerWorkspace();
  const running = visibleContainers.filter(container => container.state === 'running').length;
  const stopped = visibleContainers.filter(container => container.state === 'exited').length;
  return (
    <div className="ndc-counters" aria-busy={loading}>
      <Figures>
        <Figure size="l" value={loading ? '–' : running} label={<><StatusDot state="ok" />{t('Actifs')}</>} />
        <Figure size="l" value={loading ? '–' : stopped} label={<><StatusDot state={stopped > 0 ? 'bad' : 'off'} />{t('Stoppés')}</>} />
      </Figures>
    </div>
  );
}

/**
 * The Docker hosts and, under them, the containers of the chosen one
 * (running / stopped): the one chosen is the one the other Docker widgets of
 * the page show. Its settings order the hosts and choose what is under them;
 * hosts are added, edited and removed with the other connections.
 */
export function DockerHostsWidget({ editMode, settings = {}, onUpdateSettings }: DockerWidgetProps & { settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const { hosts, activeHostId, setActiveHostId, setSelectedContainerId, orderHosts, containersLoading, containersError, summaryOnPage, visibleContainers, onScreen } = useDockerWorkspace();
  if (hosts.length === 0) return <NoHostCallToAction />;
  const every = settings.style === 'list' && hosts.length > 1;
  // Listed, each host says how many run by itself.
  const showCounters = shows(settings, 'counters') && !summaryOnPage && !every;
  const loading = containersLoading && !containersError;
  /** A host's icon and name, then a spinner or a warning for the chosen one. */
  const hostLabel = (host: typeof hosts[number]) => {
    const active = activeHostId === host.id;
    const state = active && loading ? t('docker.hosts.loading') : active && containersError ? t('docker.hosts.unreachable') : '';
    return (
      <span className="ndc-host-label" title={state || undefined}>
        <Emoji emoji={host.icon} />
        <span className="ndc-host-name">{host.name}</span>
        {active && loading && <Loader2 size={12} className="nd-spin" aria-hidden="true" />}
        {active && containersError && !showCounters && <AlertCircle size={12} className="ndc-host-error" aria-hidden="true" />}
        {state && <span className="nd-sr-only">{state}</span>}
      </span>
    );
  };
  const shown = hosts.find(host => host.id === activeHostId) ?? hosts[0];
  const choose = (id: string) => { setActiveHostId(id); setSelectedContainerId(null); };
  return (
    <CalmeWidget title={t('Hôtes Docker')} editMode={editMode}>
      {editMode && onUpdateSettings && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.dockerHosts.name') })} settings={settings} shared={{ section: 'docker', label: t('docker.hosts.manage') }}
          // The order belongs to the hosts, not to this widget: saved with the rest, elsewhere.
          onSave={({ order, ...own }) => { if (Array.isArray(order)) orderHosts(order as string[]); onUpdateSettings(own); }}>
          {(draft, change) => {
            const order = Array.isArray(draft.order) ? draft.order as string[] : hosts.map(host => host.id);
            const move = (index: number, direction: -1 | 1) => { const next = [...order]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; change({ order: next }); };
            return (
              <>
                {hosts.length > 1 && (
                  <>
                    <CalmeHeading info={t('docker.hosts.orderHint')}>{t('docker.hosts.order')}</CalmeHeading>
                    <CalmeOrderList onMove={move} moveUpLabel={t('Monter')} moveDownLabel={t('Descendre')}
                      items={order.flatMap(id => hosts.find(host => host.id === id) ?? []).map(host => ({ id: host.id, label: <span className="ndc-host-label"><Emoji emoji={host.icon} /><span className="ndc-host-name">{host.name}</span></span> }))} />
                    <CalmeHeading>{t('settings.calme.display')}</CalmeHeading>
                    <CalmeRow label={t('docker.hosts.show')} info={t('docker.hosts.showHint')} stacked>
                      <Segmented label={t('docker.hosts.show')} value={draft.style === 'list' ? 'list' : 'one'} options={(['one', 'list'] as const).map(value => ({ value, label: t(`docker.hosts.show.${value}`) }))} onChange={value => change({ style: value === 'list' ? value : null })} />
                    </CalmeRow>
                  </>
                )}
                <ShowSwitches draft={draft} change={change} parts={[
                  ...(summaryOnPage || (draft.style === 'list' && hosts.length > 1) ? [] : [{ id: 'counters', label: t('docker.hosts.counters') }]),
                  { id: 'load', label: t('docker.hosts.load'), info: t('docker.hosts.loadHint'), off: true },
                  { id: 'resources', label: t('docker.hosts.resources'), off: true },
                ]} />
                {summaryOnPage && <p className="ndw-note">{t('docker.hosts.countersMoved')}</p>}
              </>
            );
          }}
        </WidgetSettingsButton>
      )}
      {every ? <HostRows hosts={hosts} activeHostId={shown.id} onScreen={onScreen} onChoose={choose} /> : (
        <div className="ndc-hosts">
          <CustomSelect inline value={shown.id} onChange={choose} ariaLabel={t('Hôtes Docker')} options={hosts.map(host => ({ value: host.id, label: hostLabel(host) }))} />
        </div>
      )}
      {showCounters && (containersError
        ? <div className="ndc-counters-off is-offline"><OfflineLine /><DockerCounters loading={visibleContainers.length === 0} /></div>
        : <DockerCounters loading={loading} />)}
      {!containersError && settings.load === true && <HostLoad hostId={shown.id} />}
      {!containersError && settings.resources === true && <HostResources />}
    </CalmeWidget>
  );
}

/** What the containers of the chosen host use together, now: the engine measures each for it. */
function HostLoad({ hostId }: { hostId: string }) {
  const { t, language } = useI18n();
  const { onScreen } = useDockerWorkspace();
  const { data } = useSWR<Record<string, ContainerLoad>>(onScreen ? `/api/docker/${hostId}/stats` : null, dockerJsonFetcher, { refreshInterval: 15_000, revalidateOnFocus: false });
  const loads = data && Object.values(data), cpu = loads?.reduce((sum, load) => sum + load.cpuPercent, 0) ?? 0;
  return (
    <Figures className="ndc-host-figures">
      <Figure value={loads ? decimal(cpu, cpu < 10 ? 1 : 0, language) : '–'} unit={loads ? '%' : undefined} label={t('docker.hosts.cpu')} title={t('docker.hosts.cpuHint')} />
      <Figure value={loads ? sizeText(loads.reduce((sum, load) => sum + load.memUsage, 0), language) : '–'} label={t('docker.hosts.memory')} />
    </Figures>
  );
}

/** The images and volumes the chosen host keeps. */
function HostResources() {
  const { t } = useI18n();
  const { images, imagesLoading, volumes, volumesLoading } = useDockerWorkspace();
  return (
    <Figures className="ndc-host-figures">
      <Figure value={imagesLoading ? '–' : images.length} label={t('docker.tab.images')} />
      <Figure value={volumesLoading ? '–' : volumes.length} label={t('docker.tab.volumes')} />
    </Figures>
  );
}

/** The former counters widget: its figures now live in the hosts widget. */
export function DockerSummaryWidget({ editMode, onRemove }: Partial<DockerWidgetProps> & { onRemove?: () => void }) {
  const { t } = useI18n();
  const { hosts, containersError, containersLoading } = useDockerWorkspace();
  if (hosts.length === 0) return null;
  if (containersError) return <DockerErrorNotice error={containersError} compact />;
  return (
    <CalmeWidget title={t('docker.calme.counters')} editMode={editMode}>
      <DockerCounters loading={containersLoading} />
      {editMode && (
        <p className="ndc-merge-note">
          <span>{t('docker.hosts.countersMoved')}</span>
          {onRemove && <Button onClick={onRemove}>{t('docker.hosts.removeCounters')}</Button>}
        </p>
      )}
    </CalmeWidget>
  );
}

type ExplorerTab = 'containers' | 'images' | 'volumes';

export function DockerExplorerWidget({ editMode, showSensitive = false, isVisible = true, settings = {}, onUpdateSettings }: DockerWidgetProps & { settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const {
    hosts, activeHostId, visibleContainers, selectedContainerId, setSelectedContainerId,
    containerDetail, detailError, images, imagesError, imagesLoading, refreshImages,
    volumes, volumesError, volumesLoading, refreshVolumes, refreshContainers,
    requestAction, actionLoading, containersError, containersLoading,
  } = useDockerWorkspace();
  const [chosenTab, setTab] = useState<ExplorerTab>('containers');
  // Its tab was switched off while it was open.
  const tab = chosenTab !== 'containers' && !shows(settings, chosenTab) ? 'containers' : chosenTab;

  // Like the former page, show the first container instead of an empty panel.
  useEffect(() => {
    if (tab === 'containers' && !selectedContainerId && visibleContainers.length > 0) {
      setSelectedContainerId(visibleContainers[0].fullId);
    }
  }, [tab, visibleContainers, selectedContainerId, setSelectedContainerId]);

  if (hosts.length === 0) return <NoHostCallToAction />;
  const selectedContainer = visibleContainers.find(container => container.fullId === selectedContainerId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {editMode && onUpdateSettings && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.dockerExplorer.name') })} settings={settings} onSave={onUpdateSettings}>
          {(draft, change) => (
            <>
              <CalmeHeading info={t('docker.explorer.tabsHint')}>{t('docker.explorer.tabs')}</CalmeHeading>
              <ShowSwitches draft={draft} change={change} parts={[{ id: 'images', label: t('docker.tab.images') }, { id: 'volumes', label: t('docker.tab.volumes') }]} />
              <CalmeHeading>{t('docker.explorer.card')}</CalmeHeading>
              <ShowSwitches draft={draft} change={change} parts={[
                { id: 'load', label: t('widgets.explorer.load') },
                { id: 'ports', label: t('Ports') },
                { id: 'mounts', label: t('docker.explorer.mounts') },
                { id: 'uptime', label: t('docker.explorer.uptime') },
                { id: 'actions', label: t('widgets.explorer.actions'), info: t('docker.explorer.actionsHint') },
              ]} />
              <CalmeHeading>{t('Logs')}</CalmeHeading>
              <LogFields draft={draft} change={change} />
            </>
          )}
        </WidgetSettingsButton>
      )}
      <Tabs
        label={t('widget.dockerExplorer.name')}
        variant="surface"
        className="nd-docker-tabs"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'containers', label: t('docker.tab.containers'), icon: <Container />, count: visibleContainers.length },
          ...(shows(settings, 'images') ? [{ value: 'images' as const, label: t('docker.tab.images'), icon: <Layers />, count: images.length }] : []),
          ...(shows(settings, 'volumes') ? [{ value: 'volumes' as const, label: t('docker.tab.volumes'), icon: <Database />, count: volumes.length }] : []),
        ]}
        // Images and volumes have their own, with the state of the list.
        end={tab === 'containers' && <IconButton label={t('Rafraîchir')} variant="surface" size="l" onClick={() => refreshContainers()}><RefreshCw /></IconButton>}
      />

      {tab === 'containers' && (
        (detailError || containersError) && !(selectedContainerId && containerDetail) ? <DockerErrorNotice error={detailError || containersError} /> : selectedContainerId && containerDetail ? (
          <div className={detailError || containersError ? 'is-offline' : undefined}>
          {(detailError || containersError) && <OfflineLine />}
          <ContainerDetailView
            hostId={activeHostId!}
            detail={containerDetail}
            onAction={(id, action) => requestAction(id, action, containerDetail?.name || id)}
            actionLoading={actionLoading}
            showSensitive={showSensitive}
            isVisible={isVisible}
            settings={settings}
          />
          </div>
        ) : (
          <div className="nd-docker-detail">
            {containersLoading ? <WidgetLoading rows={[40, 70, 120]} />
              : <WidgetState title={visibleContainers.length ? t('Sélectionnez un conteneur dans la liste pour voir ses détails') : t('Aucun conteneur')} />}
          </div>
        )
      )}
      {tab === 'images' && (
        <ImagesTab key={activeHostId} images={images} error={imagesError} loading={imagesLoading} containers={visibleContainers} hostId={activeHostId!} refreshImages={() => refreshImages()} selectedContainer={selectedContainer} />
      )}
      {tab === 'volumes' && (
        <VolumesTab key={activeHostId} volumes={volumes} error={volumesError} loading={volumesLoading} containers={visibleContainers} hostId={activeHostId!} refreshVolumes={() => refreshVolumes()} selectedContainer={selectedContainer} />
      )}
    </div>
  );
}
