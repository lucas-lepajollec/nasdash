import type { ServiceIntegrationManifest } from '../types';

export const traefikManifest: ServiceIntegrationManifest = {
  id: 'traefik',
  name: 'Traefik',
  // A logo of the dashboard-icons collection (svg/…svg or png/…png), checked to exist.
  logo: 'svg/traefik.svg',
  fields: [
    // Traefik's API (`api` in its static configuration), read only: `/api/http/routers` and `/api/http/services`.
    { id: 'url', kind: 'text', required: true, label: 'integrations.traefik.url', placeholder: 'http://traefik:8080' },
    // The API answers without authentication unless it is published behind a basic-auth middleware.
    { id: 'auth', kind: 'select', label: 'integrations.traefik.auth', options: ['none', 'basic'].map(value => ({ value, label: `integrations.traefik.auth.${value}` })) },
    { id: 'username', kind: 'text', label: 'integrations.traefik.username', showWhen: { field: 'auth', values: ['basic'] } },
    { id: 'password', kind: 'secret', label: 'integrations.traefik.password', showWhen: { field: 'auth', values: ['basic'] } },
    { id: 'allowSelfSigned', kind: 'toggle', label: 'integrations.allowSelfSigned' },
  ],
};
