import type { ServiceIntegrationManifest } from '../types';

export const npmManifest: ServiceIntegrationManifest = {
  id: 'npm',
  name: 'Nginx Proxy Manager',
  // A logo of the dashboard-icons collection (svg/…svg or png/…png), checked to exist.
  logo: 'svg/nginx-proxy-manager.svg',
  fields: [
    { id: 'url', kind: 'text', required: true, label: 'integrations.npm.url', placeholder: 'http://npm.example.com:81' },
    // An account of Nginx Proxy Manager (its e-mail address and password): NasDash only reads the proxy hosts.
    { id: 'username', kind: 'text', required: true, label: 'integrations.npm.username' },
    { id: 'password', kind: 'secret', required: true, label: 'integrations.npm.password' },
    { id: 'allowSelfSigned', kind: 'toggle', label: 'integrations.allowSelfSigned' },
  ],
};
