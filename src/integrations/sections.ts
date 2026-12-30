import { KIT_SERVICE_FAMILIES, type KitSection } from './kit';
import { getServiceIntegration, selectableDeviceIntegrations } from './registry';
import { ARR_TYPES, CUSTOM_API_TYPES, DNS_TYPES, DOWNLOAD_CLIENT_TYPES, MEDIA_SERVER_TYPES, PHOTO_STATS_TYPES, UPS_TYPES, VPN_TUNNEL_TYPES } from '@/lib/widgetData/contracts';

/** The families of Settings → Integrations. Kit families (`kit.ts`) bring their own. */
export type IntegrationSection = 'monitoring' | 'docker' | 'vpn' | 'tunnel' | 'power' | 'dns' | 'media' | 'arr' | 'downloads' | 'photos' | 'custom' | KitSection;

/** What each family connects to, in the order a newcomer needs them. Docker's engines are saved apart (`config.dockerHosts`). */
export const INTEGRATION_SECTIONS: readonly { id: IntegrationSection; types: readonly string[] }[] = [
  { id: 'monitoring', types: selectableDeviceIntegrations().map(manifest => manifest.id) },
  { id: 'docker', types: ['docker'] },
  { id: 'vpn', types: ['tailscale', 'headscale'] },
  { id: 'tunnel', types: VPN_TUNNEL_TYPES },
  { id: 'power', types: UPS_TYPES },
  { id: 'dns', types: DNS_TYPES },
  // Media servers, and TMDB (the movie catalogue Coming soon can read).
  { id: 'media', types: [...MEDIA_SERVER_TYPES, 'navidrome', 'tmdb'] },
  { id: 'arr', types: ARR_TYPES },
  { id: 'downloads', types: DOWNLOAD_CLIENT_TYPES },
  { id: 'photos', types: PHOTO_STATS_TYPES },
  ...KIT_SERVICE_FAMILIES.map(family => ({ id: family.section as KitSection, types: family.types })),
  { id: 'custom', types: CUSTOM_API_TYPES },
];

/** Its name; nothing for a type that can no longer be connected. */
export const integrationName = (type: string): string | undefined => (type === 'docker' ? 'Docker' : getServiceIntegration(type)?.name ?? selectableDeviceIntegrations().find(manifest => manifest.id === type)?.name);
/** Where a type of connection is added. */
export const sectionOfType = (type: string): IntegrationSection => INTEGRATION_SECTIONS.find(section => section.types.includes(type))?.id ?? 'monitoring';
