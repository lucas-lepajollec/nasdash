'use client';

import { connectionDetail } from '@/components/widgets/content/ConnectionPicker';
import { getServiceIntegration } from '@/integrations/registry';
import { demoFetch } from '@/lib/demoTransport';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import type { DockerHost, IntegrationInstance } from '@/lib/types';
import { selectableDeviceIntegrations } from '@/integrations/registry';
import { devicesUsing, monitoringInstances } from '@/integrations/sources';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import ConfirmModal from '../../ConfirmModal';
import { CalmeHeading } from '../shared/CalmeControls';
import { matches, SettingsSearch } from '../shared/SettingsSearch';
import { MONITORING_INFO, MonitoringConnectionDialog, testConnection, type TestResult } from '@/components/integrations/MonitoringConnectionDialog';
import { levelOf } from '@/integrations/proxmox/rights';
import { ServiceConnectionDialog } from '@/components/integrations/ServiceConnectionDialog';
import { IntegrationLogo } from '@/components/integrations/IntegrationLogo';
import { DockerHostFormModal, type DockerHostDraft } from '@/components/widgets/docker/DockerViews';
import { saveDockerHosts } from '@/components/widgets/docker/saveHosts';
import { INTEGRATION_SECTIONS, sectionOfType, type IntegrationSection } from '@/integrations/sections';
import { Tabs } from '@/components/ui/Choices';
import { WidgetState } from '@/components/ui/WidgetState';

/** Where the widgets and dialogs link to: `settings → integrations → <section>`. */
export const integrationSectionId = (section: IntegrationSection) => `settings-integrations-${section}`;

type Status = TestResult | 'running' | undefined;
const DOCKER_KINDS = ['tcp', 'socket', 'portainer', 'dockhand'] as const;
const UNTESTED = new Set(['tailscale', 'headscale']);
/** The families whose lines or forms are not those of the others. */
const DRAWN_APART: readonly IntegrationSection[] = ['monitoring', 'docker', 'vpn'];

/** A tile of the catalogue: logo, name, one line, whether there is one already; a click adds one. */
function Tile({ logo, name, description, connected = false, onClick }: { logo: string; name: string; description: string; connected?: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className="ndc-int-tile" onClick={onClick}>
      <IntegrationLogo id={logo} size={34} />
      <span className="ndc-int-tile-text">
        <span className="ndc-int-tile-name">{name}</span>
        <span className="ndc-int-tile-desc">{description}</span>
      </span>
      {connected && <span className="ndc-int-tile-mark" role="img" aria-label={t('integrations.connected')} title={t('integrations.connected')}><CheckCircle2 size={15} /></span>}
    </button>
  );
}

/** A connection that is set up: logo, name, details, state, actions. */
function Connection({ logo, name, details, status, onTest, onEdit, onRemove }: {
  logo: string;
  name: string;
  details: string;
  status?: Status;
  onTest?: () => void;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const state = status === 'running' ? 'running' : status ? (status.ok ? 'ok' : 'error') : 'idle';
  return (
    <div className={`ndc-int-row is-${state}`}>
      <IntegrationLogo id={logo} size={30} />
      <span className="ndc-int-row-text">
        <span className="ndc-int-row-name">{name}</span>
        <span className="ndc-int-row-details">{details}</span>
        {status && status !== 'running' && !status.ok && <span className="ndc-int-row-error">{t(status.message, { count: 0, ...status.messageParameters })}</span>}
      </span>
      {onTest && (
        <span className={`ndc-int-state is-${state}`} title={status && status !== 'running' ? t(status.message, { count: status.count ?? 0, ...status.messageParameters }) : undefined}>
          {state === 'running' ? <Loader2 size={12} className="nd-spin" /> : <span className="ndc-int-state-dot" aria-hidden="true" />}
          {state === 'ok' ? t('integrations.state.ok') : state === 'error' ? t('integrations.state.error') : state === 'running' ? t('integrations.state.testing') : t('integrations.state.unknown')}
        </span>
      )}
      <span className="ndc-int-row-actions">
        {onTest && <IconButton label={t('integrations.test')} size="m" onClick={onTest} disabled={state === 'running'}><RefreshCw /></IconButton>}
        {onEdit && <IconButton label={t('Modifier')} size="m" onClick={onEdit}><Pencil /></IconButton>}
        <IconButton label={t('Supprimer')} size="m" tone="danger" onClick={onRemove}><Trash2 /></IconButton>
      </span>
    </div>
  );
}

/**
 * Every connection of the dashboard in one place, on two tabs: what is
 * connected here (its state is tested when the page opens), and the catalogue
 * of all NasDash can connect to. Both keep the same families, in the order a
 * newcomer needs them; a search looks through both. Widgets and dialogs link
 * to a family: where it is connected, or where to add it.
 */
export function IntegrationsTab({ targetSection, adding = false, onOpenTab, showSensitive = false, guide = false }: {
  targetSection?: string;
  /** Opened to connect something there: on the catalogue. */
  adding?: boolean;
  /** In the first-start guide: without the way to the machines, which comes later. */
  guide?: boolean;
  /** Opens another settings tab (the machines). */
  onOpenTab: (tab: string) => void;
  showSensitive?: boolean;
}) {
  const { t } = useI18n();
  const { config, deleteIntegration, refresh } = useConfig();
  const [editing, setEditing] = useState<{ type: string; instance?: IntegrationInstance } | null>(null);
  const [service, setService] = useState<{ type: string; instance?: IntegrationInstance } | null>(null);
  const [removing, setRemoving] = useState<IntegrationInstance | null>(null);
  const [tests, setTests] = useState<Record<string, Status>>({});
  const [addingHost, setAddingHost] = useState<DockerHostDraft['type'] | null>(null);
  const [editingHost, setEditingHost] = useState<DockerHost | null>(null);
  const [removingHost, setRemovingHost] = useState<{ id: string; name: string } | null>(null);
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  const demoMode = config?.demoMode === true;
  const instances = monitoringInstances(config);
  const devices = config?.devices ?? [];
  const hosts = config?.dockerHosts ?? [];
  const savedIn = (id: IntegrationSection) => {
    const types = INTEGRATION_SECTIONS.find(item => item.id === id)!.types;
    return (config?.integrations ?? []).filter(instance => types.includes(instance.type));
  };
  const connected = new Set([...(config?.integrations ?? []).map(instance => instance.type), ...hosts.map(host => host.type as string)]);
  const connections = hosts.length + INTEGRATION_SECTIONS.reduce((sum, { id }) => sum + savedIn(id).length, 0);
  const has = (id: IntegrationSection) => (id === 'docker' ? hosts.length : savedIn(id).length) > 0;
  const kinds = INTEGRATION_SECTIONS.reduce((sum, { id, types }) => sum + (id === 'docker' ? DOCKER_KINDS.length : types.length), 0);
  // What is connected first, the catalogue as long as nothing is; a link chooses by what it leads to.
  const [chosenView, setView] = useState<'mine' | 'catalogue' | null>(() => (targetSection ? (!adding && has(targetSection as IntegrationSection) ? 'mine' : 'catalogue') : guide ? 'catalogue' : null));
  const view = chosenView ?? (connections ? 'mine' : 'catalogue');
  const serviceName = (type: string) => getServiceIntegration(type)?.name ?? type;

  const [goTo, setGoTo] = useState<{ section: string } | null>(targetSection ? { section: targetSection } : null);
  // Opened from a widget or a dialog, or something just connected: straight to its family.
  useEffect(() => {
    if (!goTo) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(integrationSectionId(goTo.section as IntegrationSection))?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    return () => window.cancelAnimationFrame(frame);
  }, [goTo]);
  const show = (next: 'mine' | 'catalogue', section?: IntegrationSection) => {
    setView(next);
    if (section) setGoTo({ section });
  };

  const runTest = async (instance: IntegrationInstance) => {
    setTests(current => ({ ...current, [instance.id]: 'running' }));
    const result = await testConnection({ type: instance.type, id: instance.id });
    setTests(current => ({ ...current, [instance.id]: result }));
  };

  // Each saved connection is tried once when the page opens: its state shows at a glance.
  const tested = useRef(new Set<string>());
  useEffect(() => {
    for (const instance of config?.integrations ?? []) {
      // The private networks have no test.
      if (UNTESTED.has(instance.type)) continue;
      if (tested.current.has(instance.id)) continue;
      tested.current.add(instance.id);
      void runTest(instance);
    }
  });

  const address = (value: string | undefined, port?: string) => {
    const where = [value?.replace(/^https?:\/\//, ''), port].filter(Boolean).join(':');
    return where ? (showSensitive ? where : '•••') : '';
  };

  const saveHosts = async (drafts: DockerHostDraft[], id?: string) => {
    // Those saved before one was refused are there: shown as such.
    try { await saveDockerHosts(drafts, t('integrations.saveFailed'), id); } finally { await refresh(); }
    if (!id) show('mine', 'docker');
    setAddingHost(null);
    setEditingHost(null);
  };

  const removeHost = async (id: string) => {
    const response = await demoFetch(`/api/config?type=dockerHost&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    // Said in the question itself, which stays open.
    if (!response.ok) throw new Error(t('docker.failure.delete_host'));
    await refresh();
  };

  // A search keeps the categories whose name matches, whole, and otherwise only the connections and services that do.
  let sectionsShown = 0;
  const words = (node: React.ReactNode) => {
    const props = (React.isValidElement(node) ? node.props : {}) as { name?: string; details?: string; description?: string; logo?: string };
    return [props.name, props.details, props.description, props.logo];
  };
  const section = (id: IntegrationSection, title: string, hint: string, rows: React.ReactNode[], tiles: React.ReactNode[]) => {
    const whole = matches(query, title);
    const shownRows = !searching ? (view === 'mine' ? rows : []) : whole ? rows : rows.filter(row => matches(query, ...words(row)));
    const shownTiles = !searching ? (view === 'catalogue' ? tiles : []) : whole ? tiles : tiles.filter(tile => matches(query, ...words(tile)));
    if (!shownRows.length && !shownTiles.length) return null;
    sectionsShown += 1;
    return (
      <section className="ndc-set-block ndc-int-section" id={integrationSectionId(id)}>
        <CalmeHeading info={hint} action={!searching && view === 'mine' ? <IconButton label={t('integrations.addTo', { name: title })} title={t('Ajouter')} onClick={() => show('catalogue', id)}><Plus /></IconButton> : undefined}>{title}</CalmeHeading>
        {shownRows.length > 0 && <div className="ndc-int-rows">{shownRows}</div>}
        {searching && shownTiles.length > 0 && <div className="ndc-int-add-label">{t('integrations.addLabel')}</div>}
        {shownTiles.length > 0 && <div className="ndc-int-tiles">{shownTiles}</div>}
      </section>
    );
  };

  return (
    <div className="ndc-set-page ndc-int-page">
      <SettingsSearch value={query} onChange={setQuery} label={t('settings.search.integrations')} placeholder={t('settings.search.integrationsPlaceholder')} />
      {!searching && !guide && !(instances.length && devices.length) && <section className="ndc-set-block">
        <div className="ndc-setup">
          <button type="button" className={`ndc-setup-step ${instances.length ? 'is-done' : 'is-next'}`} onClick={() => show(instances.length ? 'mine' : 'catalogue', 'monitoring')}>
            <span className="ndc-setup-number" aria-hidden="true">{instances.length ? <CheckCircle2 size={15} /> : 1}</span>
            <span className="ndc-setup-text">
              <span className="ndc-setup-label">{t('integrations.stepSources')}</span>
              <span className="ndc-setup-state">{instances.length ? t('integrations.sourcesCount', { count: instances.length }) : t('integrations.stepSourcesAction')}</span>
            </span>
          </button>
          <button type="button" className={`ndc-setup-step ${devices.length ? 'is-done' : instances.length ? 'is-next' : ''}`} onClick={() => onOpenTab('widget-devices')}>
            <span className="ndc-setup-number" aria-hidden="true">{devices.length ? <CheckCircle2 size={15} /> : 2}</span>
            <span className="ndc-setup-text">
              <span className="ndc-setup-label">{t('integrations.stepMachines')}</span>
              <span className="ndc-setup-state">{devices.length ? t('integrations.machinesCount', { count: devices.length }) : t('integrations.stepMachinesAction')}</span>
            </span>
          </button>
        </div>
      </section>}

      {!searching && (
        <Tabs label={t('integrations.views')} value={view} onChange={next => setView(next)} options={[
          { value: 'mine', label: t('integrations.view.mine'), count: connections },
          { value: 'catalogue', label: t('integrations.view.catalogue'), count: kinds },
        ]} />
      )}
      {!searching && view === 'mine' && !connections && (
        <WidgetState title={t('integrations.noneTitle')} text={t('integrations.noneText')}><Button size="s" onClick={() => show('catalogue')}>{t('integrations.openCatalogue')}</Button></WidgetState>
      )}

      {section(
        'monitoring', t('integrations.monitoring'), t('integrations.monitoringHint'),
        instances.map(instance => {
          const used = devicesUsing(config, instance.id);
          const type = selectableDeviceIntegrations().find(manifest => manifest.id === instance.type)?.name ?? instance.type;
          return (
            <Connection
              key={instance.id}
              logo={instance.type}
              name={instance.name}
              details={[type, address(instance.settings.ip, instance.settings.port), instance.type === 'proxmox' ? t(`widgets.proxmox.level.${levelOf(instance.settings)}`) : '', used.length ? t('integrations.usedBy', { count: used.length }) : instance.type === 'proxmox' ? '' : t('integrations.unused')].filter(Boolean).join(' · ')}
              status={tests[instance.id]}
              onTest={() => void runTest(instance)}
              onEdit={() => setEditing({ type: instance.type, instance })}
              onRemove={() => setRemoving(instance)}
            />
          );
        }),
        selectableDeviceIntegrations().map(manifest => (
          <Tile key={manifest.id} connected={connected.has(manifest.id)} logo={manifest.id} name={manifest.name} description={t(MONITORING_INFO[manifest.id]?.descriptionKey ?? '')} onClick={() => setEditing({ type: manifest.id })} />
        )),
      )}

      {section(
        'docker', t('integrations.docker'), t('integrations.dockerHint'),
        hosts.map(host => (
          <Connection
            key={host.id}
            logo={host.type}
            name={host.name}
            details={[t(`integrations.docker.${host.type}`), host.type === 'socket' ? host.socketPath ?? '' : address(host.url)].filter(Boolean).join(' · ')}
            onEdit={() => setEditingHost(host)}
            onRemove={() => setRemovingHost({ id: host.id, name: host.name })}
          />
        )),
        DOCKER_KINDS.map(kind => (
          <Tile key={kind} connected={connected.has(kind)} logo={kind} name={t(`integrations.docker.${kind}`)} description={t(`integrations.dockerInfo.${kind}`)} onClick={() => setAddingHost(kind)} />
        )),
      )}

      {section(
        'vpn', t('integrations.vpn'), demoMode ? t('integrations.vpnDemo') : t('integrations.vpnHint'),
        savedIn('vpn').map(instance => (
          <Connection
            key={instance.id}
            logo={instance.type}
            name={instance.name}
            details={[instance.type === 'headscale' ? 'Headscale' : 'Tailscale', instance.type === 'headscale' ? address(instance.settings.url) : instance.settings.tailnet].filter(Boolean).join(' · ')}
            onEdit={demoMode ? undefined : () => setService({ type: instance.type, instance })}
            onRemove={() => setRemoving(instance)}
          />
        )),
        (['tailscale', 'headscale'] as const).map(kind => (
          <Tile key={kind} connected={connected.has(kind)} logo={kind} name={kind === 'tailscale' ? 'Tailscale' : 'Headscale'} description={t(`integrations.info.${kind}`)} onClick={() => { if (!demoMode) setService({ type: kind }); }} />
        )),
      )}

      {INTEGRATION_SECTIONS.filter(({ id }) => !DRAWN_APART.includes(id)).map(({ id, types }) => {
        return (
          <React.Fragment key={id}>
            {section(
              id, t(`integrations.${id}`), t(`integrations.${id}Hint`),
              savedIn(id).map(instance => (
                <Connection
                  key={instance.id}
                  logo={instance.type}
                  name={instance.name}
                  details={[connectionDetail(instance), address(instance.settings.url)].filter(Boolean).join(' · ')}
                  status={tests[instance.id]}
                  onTest={() => void runTest(instance)}
                  onEdit={() => setService({ type: instance.type, instance })}
                  onRemove={() => setRemoving(instance)}
                />
              )),
              types.map(kind => (
                <Tile key={kind} connected={connected.has(kind)} logo={kind} name={serviceName(kind)} description={t(`integrations.info.${kind}`)} onClick={() => setService({ type: kind })} />
              )),
            )}
          </React.Fragment>
        );
      })}

      {searching && sectionsShown === 0 && <p className="ndc-page-search-empty">{t('settings.search.none', { query: query.trim() })}</p>}

      {editing && <MonitoringConnectionDialog type={editing.type} instance={editing.instance} onAdded={() => show('mine', 'monitoring')} onClose={() => setEditing(null)} showSensitive={showSensitive} />}
      {service && <ServiceConnectionDialog type={service.type} instance={service.instance} onClose={() => setService(null)} onSaved={instance => { if (!service.instance) show('mine', sectionOfType(instance.type)); if (instance.type !== 'tailscale' && instance.type !== 'headscale') { tested.current.add(instance.id); void runTest(instance); } }} />}
      {addingHost && <DockerHostFormModal initialConnection={addingHost} onClose={() => setAddingHost(null)} onSave={drafts => saveHosts(drafts)} />}
      {editingHost && <DockerHostFormModal host={editingHost} onClose={() => setEditingHost(null)} onSave={drafts => saveHosts(drafts, editingHost.id)} />}
      <ConfirmModal
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => { if (removing) void deleteIntegration(removing.id); setRemoving(null); }}
        title={t('integrations.removeTitle')}
        description={removing ? (devicesUsing(config, removing.id).length
          ? t('integrations.removeUsed', { name: removing.name, machines: devicesUsing(config, removing.id).map(device => device.name).join(', ') })
          : t('integrations.removeUnused', { name: removing.name })) : ''}
      />
      <ConfirmModal
        isOpen={!!removingHost}
        onClose={() => setRemovingHost(null)}
        onConfirm={async () => { if (removingHost) await removeHost(removingHost.id); }}
        title={t('integrations.removeHostTitle')}
        description={removingHost ? t('integrations.removeUnused', { name: removingHost.name }) : ''}
      />
    </div>
  );
}
