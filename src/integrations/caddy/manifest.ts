import type { ServiceIntegrationManifest } from '../types';

export const caddyManifest: ServiceIntegrationManifest = {
  id: 'caddy',
  name: 'Caddy',
  // A logo of the dashboard-icons collection (svg/…svg or png/…png), checked to exist.
  logo: 'svg/caddy.svg',
  fields: [
    // Caddy's admin endpoint (`admin` global option), read only: `GET /config/apps/http/servers`.
    { id: 'url', kind: 'text', required: true, label: 'integrations.caddy.url', placeholder: 'http://caddy:2019' },
    { id: 'allowSelfSigned', kind: 'toggle', label: 'integrations.allowSelfSigned' },
  ],
};
