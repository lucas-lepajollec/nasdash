'use client';

import { connectionDetail } from '@/components/widgets/content/ConnectionPicker';
import { getServiceIntegration } from '@/integrations/registry';
import { demoFetch } from '@/lib/demoTransport';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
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
import { KIT_SERVICE_FAMILIES, type KitFamily, type KitSection } from '@/integrations/kit';
import { ARR_TYPES, CUSTOM_API_TYPES, DNS_TYPES, DOWNLOAD_CLIENT_TYPES, MEDIA_SERVER_TYPES, PHOTO_STATS_TYPES, UPS_TYPES, VPN_TUNNEL_TYPES } from '@/lib/widgetData/contracts';

/** Where the widgets and dialogs link to: `settings → integrations → <section>`. */
/** Media servers, and TMDB (the movie catalogue Coming soon can read). */
const MEDIA_SECTION_TYPES = [...MEDIA_SERVER_TYPES, 'navidrome', 'tmdb'] as const;
/** Kit families (`src/integrations/kit.ts`) bring their own sections. */
export type IntegrationSection = 'monitoring' | 'docker' | 'vpn' | 'tunnel' | 'power' | 'dns' | 'media' | 'arr' | 'downloads' | 'photos' | 'custom' | KitSection;
export const integrationSectionId = (section: IntegrationSection) => `settings-integrations-${section}`;

type Status = TestResult | 'running' | undefined;

/** A tile of the catalogue: logo, name, one line; a click adds one. */
function Tile({ logo, name, description, onClick }: { logo: string; name: string; description: string; onClick: () => void }) {
  return (
    <button type="button" className="ndc-int-tile" onClick={onClick}>
      <IntegrationLogo id={logo} size={34} />
      <span className="ndc-int-tile-text">
        <span className="ndc-int-tile-name">{name}</span>
        <span className="ndc-int-tile-desc">{description}</span>
      </span>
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
 * Every connection of the dashboard in one place, in the order a newcomer
 * needs them. Each category shows the connections already set up (their
 * state is tested when the page opens) and, below, the tiles to add one:
 * machine monitoring, Docker engines, private network. Widgets and dialogs
 * link to a category of this page.
 */
export function IntegrationsTab({ targetSection, onOpenTab, showSensitive = false, guide = false }: {
  targetSection?: string;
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
  const mesh = (config?.integrations ?? []).filter(instance => instance.type === 'tailscale' || instance.type === 'headscale');
  const dns = (config?.integrations ?? []).filter(instance => (DNS_TYPES as readonly string[]).includes(instance.type));
  const tunnel = (config?.integrations ?? []).filter(instance => (VPN_TUNNEL_TYPES as readonly string[]).includes(instance.type));
  const power = (config?.integrations ?? []).filter(instance => (UPS_TYPES as readonly string[]).includes(instance.type));
  const photos = (config?.integrations ?? []).filter(instance => (PHOTO_STATS_TYPES as readonly string[]).includes(instance.type));
  const custom = (config?.integrations ?? []).filter(instance => (CUSTOM_API_TYPES as readonly string[]).includes(instance.type));
  const media = (config?.integrations ?? []).filter(instance => (MEDIA_SECTION_TYPES as readonly string[]).includes(instance.type));
  const arr = (config?.integrations ?? []).filter(instance => (ARR_TYPES as readonly string[]).includes(instance.type));
  const downloads = (config?.integrations ?? []).filter(instance => (DOWNLOAD_CLIENT_TYPES as readonly string[]).includes(instance.type));
  const kit = Object.fromEntries(KIT_SERVICE_FAMILIES.map(family => [family.section, (config?.integrations ?? []).filter(instance => family.types.includes(instance.type))]));
  const serviceName = (type: string) => getServiceIntegration(type)?.name ?? type;

  // Opened from a widget or a dialog: straight to its category.
  useEffect(() => {
    if (!targetSection) return;
    const frame = window.requestAnimationFrame(() => document.getElementById(integrationSectionId(targetSection as IntegrationSection))?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    return () => window.cancelAnimationFrame(frame);
  }, [targetSection]);

  const runTest = async (instance: IntegrationInstance) => {
    setTests(current => ({ ...current, [instance.id]: 'running' }));
    const result = await testConnection({ type: instance.type, id: instance.id });
    setTests(current => ({ ...current, [instance.id]: result }));
  };

  // Each saved connection is tried once when the page opens: its state shows at a glance.
  const tested = useRef(new Set<string>());
  useEffect(() => {
    for (const instance of [...instances, ...tunnel, ...power, ...dns, ...media, ...arr, ...downloads, ...photos, ...custom, ...Object.values(kit).flat()]) {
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
    setAddingHost(null);
    setEditingHost(null);
  };

  const removeHost = async (id: string) => {
    const response = await demoFetch(`/api/config?type=dockerHost&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    // Said in the question itself, which stays open.
    if (!response.ok) throw new Error(t('docker.failure.delete_host'));
    await refresh();
  };

  const scrollTo = (section: IntegrationSection) => document.getElementById(integrationSectionId(section))?.scrollIntoView({ behavior: 'smooth' });

  // A search keeps the categories whose name matches, whole, and otherwise only the connections and services that do.
  let sectionsShown = 0;
  const words = (node: React.ReactNode) => {
    const props = (React.isValidElement(node) ? node.props : {}) as { name?: string; details?: string; description?: string; logo?: string };
    return [props.name, props.details, props.description, props.logo];
  };
  const section = (id: IntegrationSection, title: string, hint: string, rows: React.ReactNode[], empty: string, tiles: React.ReactNode[]) => {
    const whole = matches(query, title);
    const shownRows = whole ? rows : rows.filter(row => matches(query, ...words(row)));
    const shownTiles = whole ? tiles : tiles.filter(tile => matches(query, ...words(tile)));
    if (searching && !shownRows.length && !shownTiles.length) return null;
    sectionsShown += 1;
    return (
      <section className="ndc-set-block ndc-int-section" id={integrationSectionId(id)}>
        <CalmeHeading info={hint}>{title}</CalmeHeading>
        {shownRows.length ? <div className="ndc-int-rows">{shownRows}</div> : !searching && <div className="ndc-int-empty">{empty}</div>}
        {shownTiles.length > 0 && <div className="ndc-int-add-label">{t('integrations.addLabel')}</div>}
        {shownTiles.length > 0 && <div className="ndc-int-tiles">{shownTiles}</div>}
      </section>
    );
  };

  return (
    <div className="ndc-set-page ndc-int-page">
      <SettingsSearch value={query} onChange={setQuery} label={t('settings.search.integrations')} placeholder={t('settings.search.integrationsPlaceholder')} />
      {!searching && !guide && <section className="ndc-set-block">
        <div className="ndc-setup">
          <button type="button" className={`ndc-setup-step ${instances.length ? 'is-done' : 'is-next'}`} onClick={() => scrollTo('monitoring')}>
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
        t('integrations.monitoringEmpty'),
        selectableDeviceIntegrations().map(manifest => (
          <Tile key={manifest.id} logo={manifest.id} name={manifest.name} description={t(MONITORING_INFO[manifest.id]?.descriptionKey ?? '')} onClick={() => setEditing({ type: manifest.id })} />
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
        t('integrations.dockerEmpty'),
        (['tcp', 'socket', 'portainer', 'dockhand'] as const).map(kind => (
          <Tile key={kind} logo={kind} name={t(`integrations.docker.${kind}`)} description={t(`integrations.dockerInfo.${kind}`)} onClick={() => setAddingHost(kind)} />
        )),
      )}

      {section(
        'vpn', t('integrations.vpn'), demoMode ? t('integrations.vpnDemo') : t('integrations.vpnHint'),
        mesh.map(instance => (
          <Connection
            key={instance.id}
            logo={instance.type}
            name={instance.name}
            details={[instance.type === 'headscale' ? 'Headscale' : 'Tailscale', instance.type === 'headscale' ? address(instance.settings.url) : instance.settings.tailnet].filter(Boolean).join(' · ')}
            onEdit={demoMode ? undefined : () => setService({ type: instance.type, instance })}
            onRemove={() => setRemoving(instance)}
          />
        )),
        t('integrations.vpnEmpty'),
        (['tailscale', 'headscale'] as const).map(kind => (
          <Tile key={kind} logo={kind} name={kind === 'tailscale' ? 'Tailscale' : 'Headscale'} description={t(`integrations.info.${kind}`)} onClick={() => { if (!demoMode) setService({ type: kind }); }} />
        )),
      )}

      {([...['tunnel', 'power', 'dns', 'media', 'arr', 'downloads', 'photos'], ...KIT_SERVICE_FAMILIES.map(family => family.section), 'custom'] as IntegrationSection[]).map(id => {
        const family: KitFamily | undefined = KIT_SERVICE_FAMILIES.find(item => item.section === id);
        const saved = family ? kit[family.section] : ({ tunnel, power, dns, media, arr, downloads, photos, custom } as Record<string, IntegrationInstance[]>)[id];
        const kinds: readonly string[] = family ? family.types : ({ tunnel: VPN_TUNNEL_TYPES, power: UPS_TYPES, dns: DNS_TYPES, media: MEDIA_SECTION_TYPES, arr: ARR_TYPES, downloads: DOWNLOAD_CLIENT_TYPES, photos: PHOTO_STATS_TYPES, custom: CUSTOM_API_TYPES } as Record<string, readonly string[]>)[id];
        return (
          <React.Fragment key={id}>
            {section(
              id, t(`integrations.${id}`), t(`integrations.${id}Hint`),
              saved.map(instance => (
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
              t(`integrations.${id}Empty`),
              kinds.map(kind => (
                <Tile key={kind} logo={kind} name={serviceName(kind)} description={t(`integrations.info.${kind}`)} onClick={() => setService({ type: kind })} />
              )),
            )}
          </React.Fragment>
        );
      })}

      {searching && sectionsShown === 0 && <p className="ndc-page-search-empty">{t('settings.search.none', { query: query.trim() })}</p>}

      {editing && <MonitoringConnectionDialog type={editing.type} instance={editing.instance} onClose={() => setEditing(null)} showSensitive={showSensitive} />}
      {service && <ServiceConnectionDialog type={service.type} instance={service.instance} onClose={() => setService(null)} onSaved={instance => { if (instance.type !== 'tailscale' && instance.type !== 'headscale') { tested.current.add(instance.id); void runTest(instance); } }} />}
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
