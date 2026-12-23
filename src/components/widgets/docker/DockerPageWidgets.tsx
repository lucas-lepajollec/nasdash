'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import type { WidgetSettings } from '@/lib/pages/types';
import { AlertCircle, ChevronDown, ChevronUp, Container, Database, Hash, Layers, Loader2, Pencil, Plus, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { Emoji } from '../../shared/Emoji';
import { ContainerDetailView, DockerErrorNotice, ImagesTab, VolumesTab } from './DockerViews';
import { useDockerWorkspace } from './DockerWorkspace';
import { NoHostCallToAction } from './NoHost';
import { WidgetHeaderActions } from '../WidgetHeaderActions';
import CustomSelect from '@/components/shared/CustomSelect';
import { CalmeWidget } from '@/widgets/calme';
import { WidgetSettingsButton } from '../content/kit';
import { TerminalBackgroundField, terminalBackgroundOf } from '@/components/terminal/TerminalControls';
import { Tabs } from '@/components/ui/Choices';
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
 * (running / stopped). In edit mode the one shown can be edited, removed or
 * moved in the list; the host being opened or removed shows a spinner.
 */
export function DockerHostsWidget({ editMode, settings = {}, onUpdateSettings }: DockerWidgetProps & { settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const {
    hosts, activeHostId, setActiveHostId, setSelectedContainerId, openHostForm, requestHostRemoval, moveHost, removingHostIds,
    containersLoading, containersError, summaryOnPage, visibleContainers,
  } = useDockerWorkspace();
  const { openIntegrations } = useOpenSettings();
  if (hosts.length === 0) return <NoHostCallToAction />;
  const showCounters = settings.counters !== false && !summaryOnPage;
  const loading = containersLoading && !containersError;
  const stateOf = (host: typeof hosts[number]) => {
    const active = activeHostId === host.id;
    const removing = removingHostIds.includes(host.id);
    return removing ? t('docker.hosts.removing') : active && loading ? t('docker.hosts.loading') : active && containersError ? t('docker.hosts.unreachable') : '';
  };
  /** A host's icon and name, then a spinner or a warning for the chosen one. */
  const hostLabel = (host: typeof hosts[number]) => {
    const active = activeHostId === host.id;
    const removing = removingHostIds.includes(host.id);
    const state = stateOf(host);
    return (
      <span className="ndc-host-label" title={state || undefined}>
        <Emoji emoji={host.icon} />
        <span className="ndc-host-name">{host.name}</span>
        {(removing || (active && loading)) && <Loader2 size={12} className="nd-spin" aria-hidden="true" />}
        {!removing && active && containersError && !showCounters && <AlertCircle size={12} className="ndc-host-error" aria-hidden="true" />}
        {state && <span className="nd-sr-only">{state}</span>}
      </span>
    );
  };
  const choose = (id: string) => { setActiveHostId(id); setSelectedContainerId(null); };
  const shown = hosts.find(host => host.id === activeHostId) ?? hosts[0];
  const removing = removingHostIds.includes(shown.id);
  const position = hosts.indexOf(shown);
  // The host is chosen from the same list in edit mode, where the one shown can also be edited, removed or moved.
  return (
    <CalmeWidget title={t('Hôtes Docker')} editMode={editMode}>
      {editMode && (
        <WidgetHeaderActions>
          {onUpdateSettings && !summaryOnPage && (
            <IconButton label={t('docker.hosts.counters')} pressed={showCounters} onClick={() => onUpdateSettings({ ...settings, counters: showCounters ? false : null })}><Hash /></IconButton>
          )}
          {/* Connections are also listed on the Integrations page, Docker section. */}
          <IconButton label={t('docker.hosts.manage')} onClick={() => openIntegrations('docker')}><SlidersHorizontal /></IconButton>
          <IconButton label={t('Ajouter un hôte Docker')} onClick={() => openHostForm()}><Plus /></IconButton>
        </WidgetHeaderActions>
      )}
      <div className="ndc-hosts">
        <CustomSelect
          inline
          value={shown.id}
          onChange={choose}
          ariaLabel={t('Hôtes Docker')}
          options={hosts.map(host => ({ value: host.id, label: hostLabel(host) }))}
        />
        {editMode && (
          <span className="ndc-host-tools">
            {hosts.length > 1 && (
              <>
                <IconButton label={t('Monter')} disabled={position === 0} onClick={() => moveHost(shown.id, hosts[position - 1].id)}><ChevronUp /></IconButton>
                <IconButton label={t('Descendre')} disabled={position === hosts.length - 1} onClick={() => moveHost(shown.id, hosts[position + 1].id)}><ChevronDown /></IconButton>
              </>
            )}
            <IconButton label={t('docker.hosts.editNamed', { name: shown.name })} disabled={removing} onClick={() => openHostForm(shown)}><Pencil /></IconButton>
            <IconButton label={[t("Supprimer l'hôte Docker"), shown.name].join(' · ')} title={t("Supprimer l'hôte Docker")} tone="danger" disabled={removing} onClick={() => requestHostRemoval({ id: shown.id, name: shown.name })}><X /></IconButton>
          </span>
        )}
      </div>
      {showCounters && (containersError
        ? <div className="ndc-counters-off is-offline"><OfflineLine /><DockerCounters loading={visibleContainers.length === 0} /></div>
        : <DockerCounters loading={loading} />)}
    </CalmeWidget>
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
  const [tab, setTab] = useState<ExplorerTab>('containers');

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
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.dockerExplorer.name') })} settings={settings} onSave={onUpdateSettings} width={420}>
          {(draft, change) => <TerminalBackgroundField draft={draft} change={change} />}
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
          { value: 'images', label: t('docker.tab.images'), icon: <Layers />, count: images.length },
          { value: 'volumes', label: t('docker.tab.volumes'), icon: <Database />, count: volumes.length },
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
            logBackground={terminalBackgroundOf(settings)}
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
