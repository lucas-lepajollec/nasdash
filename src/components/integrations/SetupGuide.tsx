'use client';

import React from 'react';
import { ArrowRight, Unplug } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { WidgetState } from '@/components/ui/WidgetState';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { monitoringInstances } from '@/integrations/sources';
import { latestInstance } from '@/integrations/instances';
import { useOpenSettings } from './useOpenSettings';
import type { IntegrationSection } from '@/components/modals/settings/tabs/IntegrationsTab';
import { kitFamilyOfSection, type KitSection } from '@/integrations/kit';
import { ARR_TYPES, CUSTOM_API_TYPES, DNS_TYPES, DOWNLOAD_CLIENT_TYPES, MEDIA_SERVER_TYPES, PHOTO_STATS_TYPES, UPS_TYPES, VPN_TUNNEL_TYPES } from '@/lib/widgetData/contracts';

/**
 * What a widget shows before it can work, in the order to follow: for the
 * machine widgets, connect a monitoring source then add the machines; for
 * Docker, add an engine; for the mesh widget, connect Tailscale or Headscale.
 * Each step links straight to the right place; done steps are ticked.
 * Visitors who cannot change the settings are told an admin has to.
 */
/** Kit families add their section (`src/integrations/kit.ts`): `setup.<section>.title`, `.connect`, `.connectAction`. */
export type SetupKind = KitSection | 'devices' | 'docker' | 'vpn' | 'tunnel' | 'ups' | 'dns' | 'photos' | 'bookmarks' | 'customapi' | 'media' | 'arr' | 'prowlarr' | 'downloads' | 'rss' | 'markets' | 'weather';


export function SetupGuide({ kind }: { kind: SetupKind }) {
  const { t } = useI18n();
  const { config, user } = useConfig();
  const { openIntegrations, openMachines, openWidgetSettings } = useOpenSettings();
  const admin = user?.role === 'admin';

  const family = kitFamilyOfSection(kind);
  const steps = family
    ? [{ done: !!latestInstance(config ?? {}, [...family.types]), label: t(`setup.${kind}.connect`), action: t(`setup.${kind}.connectAction`), open: () => openIntegrations(kind as IntegrationSection) }]
    : kind === 'devices'
    ? [
      { done: monitoringInstances(config).length > 0, label: t('setup.devices.source'), action: t('setup.devices.sourceAction'), open: () => openIntegrations('monitoring') },
      { done: (config?.devices ?? []).length > 0, label: t('setup.devices.machines'), action: t('setup.devices.machinesAction'), open: openMachines },
    ]
    : kind === 'docker'
      ? [{ done: (config?.dockerHosts ?? []).length > 0, label: t('setup.docker.engine'), action: t('setup.docker.engineAction'), open: () => openIntegrations('docker') }]
      : kind === 'vpn'
        ? [{ done: !!latestInstance(config ?? {}, ['tailscale', 'headscale']), label: t('setup.vpn.connect'), action: t('setup.vpn.connectAction'), open: () => openIntegrations('vpn') }]
        : kind === 'tunnel'
          ? [{ done: !!latestInstance(config ?? {}, [...VPN_TUNNEL_TYPES]), label: t('setup.tunnel.connect'), action: t('setup.tunnel.connectAction'), open: () => openIntegrations('tunnel') }]
        : kind === 'ups'
          ? [{ done: !!latestInstance(config ?? {}, [...UPS_TYPES]), label: t('setup.ups.connect'), action: t('setup.ups.connectAction'), open: () => openIntegrations('power') }]
        : kind === 'dns'
          ? [{ done: !!latestInstance(config ?? {}, [...DNS_TYPES]), label: t('setup.dns.connect'), action: t('setup.dns.connectAction'), open: () => openIntegrations('dns') }]
          : kind === 'photos'
            ? [{ done: !!latestInstance(config ?? {}, [...PHOTO_STATS_TYPES]), label: t('setup.photos.connect'), action: t('setup.photos.connectAction'), open: () => openIntegrations('photos') }]
          : kind === 'arr' || kind === 'prowlarr' || kind === 'downloads'
            ? [{ done: !!latestInstance(config ?? {}, kind === 'arr' ? [...ARR_TYPES] : kind === 'prowlarr' ? ['prowlarr'] : [...DOWNLOAD_CLIENT_TYPES]), label: t(`setup.${kind}.connect`), action: t('setup.media.connectAction'), open: () => openIntegrations(kind === 'downloads' ? 'downloads' : 'arr') }]
          : kind === 'media'
            ? [{ done: !!latestInstance(config ?? {}, [...MEDIA_SERVER_TYPES]), label: t('setup.media.connect'), action: t('setup.media.connectAction'), open: () => openIntegrations('media') }]
          : kind === 'customapi'
            ? [{ done: !!latestInstance(config ?? {}, [...CUSTOM_API_TYPES]), label: t('setup.customapi.connect'), action: t('setup.customapi.connectAction'), open: () => openIntegrations('custom') }]
          : kind === 'bookmarks'
            ? [{ done: (config?.settings?.bookmarks ?? []).some(item => item.kind === 'link'), label: t('setup.bookmarks.links'), action: t('setup.bookmarks.linksAction'), open: () => openWidgetSettings('widget-bookmarks') }]
          : kind === 'rss'
            ? [{ done: (config?.settings?.rssFeeds ?? []).length > 0, label: t('setup.rss.feeds'), action: t('setup.rss.feedsAction'), open: () => openWidgetSettings('widget-rss') }]
            : kind === 'weather'
              ? [{ done: (config?.settings?.weatherLocations ?? []).length > 0, label: t('setup.weather.city'), action: t('setup.weather.cityAction'), open: () => openWidgetSettings('widget-weather') }]
              : [{ done: (config?.settings?.marketSymbols ?? []).length > 0, label: t('setup.markets.symbols'), action: t('setup.markets.symbolsAction'), open: () => openWidgetSettings('widget-markets') }];
  const index = Math.max(0, steps.findIndex(step => !step.done));
  const step = steps[index];

  // Sober: what the widget will show, the next thing to do, one quiet button.
  return (
    <WidgetState
      title={t(`setup.${kind}.title`)}
      text={<>{step.label}{admin && steps.length > 1 && <small>{t('setup.step', { current: index + 1, total: steps.length })}</small>}{!admin && <small>{t('setup.adminOnly')}</small>}</>}
    >
      {admin && <Button size="s" onClick={step.open}>{step.action}<ArrowRight /></Button>}
    </WidgetState>
  );
}

/** The connection a widget had chosen was removed since. */
export function ConnectionGone() {
  const { t } = useI18n();
  return <WidgetState error icon={<Unplug />} title={t('widgets.connectionGone.title')} text={t('widgets.connectionGone.text')} />;
}
