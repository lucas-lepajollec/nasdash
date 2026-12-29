import { describe, expect, it } from 'vitest';
import {
  AccessPrincipal,
  READ_ACCESS,
  canAccessTab,
  canAccessWidget,
  canReadResource,
} from './access';
import { buildConfigForPrincipal } from './configAccess';
import { canViewWidget } from './widgets/catalog';
import { DashboardConfig } from './types';

const admin: AccessPrincipal = {
  username: 'admin',
  role: 'admin',
  allowedTabs: [],
  allowedWidgets: [],
  isAnonymous: false,
};

const restrictedViewer: AccessPrincipal = {
  username: 'alice',
  role: 'viewer',
  allowedTabs: ['dashboard'],
  allowedWidgets: ['calendar'],
  isAnonymous: false,
};

const publicViewer: AccessPrincipal = {
  username: 'viewer',
  role: 'viewer',
  allowedTabs: [],
  allowedWidgets: [],
  isAnonymous: true,
};

describe('server access matrix', () => {
  it('allows an admin to read every tab and widget', () => {
    expect(canAccessTab(admin, 'docker')).toBe(true);
    expect(canAccessWidget(admin, 'dockercontainers')).toBe(true);
  });

  it('keeps empty viewer permission lists unrestricted for backward compatibility', () => {
    expect(canAccessTab(publicViewer, 'docker')).toBe(true);
    expect(canAccessWidget(publicViewer, 'networkgraph')).toBe(true);
  });

  it('enforces non-empty tab and widget allowlists', () => {
    expect(canAccessTab(restrictedViewer, 'dashboard')).toBe(true);
    expect(canAccessTab(restrictedViewer, 'docker')).toBe(false);
    expect(canAccessWidget(restrictedViewer, 'calendar')).toBe(true);
    expect(canAccessWidget(restrictedViewer, 'dockercontainers')).toBe(false);
  });

  it('allows a resource when either its tab or one of its widgets is allowed', () => {
    expect(canReadResource(restrictedViewer, { tabs: ['docker'], widgets: ['calendar'] })).toBe(true);
    expect(canReadResource(restrictedViewer, { tabs: ['docker'], widgets: ['dockercontainers'] })).toBe(false);
  });

  it('maps backend resources to the same tabs and widgets as the interface', () => {
    expect(canReadResource(restrictedViewer, READ_ACCESS.calendar)).toBe(true);
    expect(canReadResource(restrictedViewer, READ_ACCESS.dockerContainers)).toBe(false);
    expect(canReadResource(restrictedViewer, READ_ACCESS.topology)).toBe(false);
  });
});

describe('configuration filtering', () => {
  const config = {
    version: 1,
    settings: {
      title: 'NasDash',
      showMonitor: true,
      networkTopology: { nodes: [], groups: [], connections: [] },
    },
    categories: [
      { id: 'public', title: 'Public', emoji: 'P', order: 0, services: [] },
      { id: 'secret', title: 'Secret', emoji: 'S', order: 1, isSecret: true, services: [] },
    ],
    devices: [{
      id: 'device-1',
      name: 'NAS',
      host: '192.168.1.10',
      icon: 'N',
      api: { type: 'glances', url: 'http://192.168.1.10', token: 'device-secret' },
    }],
    dockerHosts: [{ id: 'docker-1', name: 'Docker', icon: 'D', type: 'tcp', url: 'http://192.168.1.20' }],
    dockerActions: [{ id: 'action-1', name: 'Restart', icon: 'R', actionType: 'start', targets: [] }],
    localEvents: [{ id: 'event-1', title: 'Private event', start: '2026-08-09' }],
    integrations: [{ id: 'tailscale-main', type: 'tailscale', name: 'Tailscale', settings: { tailnet: 'example.ts.net', clientId: 'client-id' }, secrets: { clientSecret: 'secret' } }],
    slots: [
      { id: 'slot-public', type: 'category', category: { id: 'public', isSecret: false } },
      { id: 'slot-secret', type: 'category', category: { id: 'secret', isSecret: true } },
    ],
  } as DashboardConfig & { slots: Array<Record<string, unknown>> };

  it('masks credentials but keeps the complete configuration for admins', () => {
    const result = buildConfigForPrincipal(config, admin) as typeof config;

    expect(result.categories).toHaveLength(2);
    expect(result.devices?.[0].api?.token).toBe('********');
    expect(result.integrations?.[0].secrets?.clientSecret).toBe('********');
  });

  it('removes secret categories and resources outside a restricted viewer allowlist', () => {
    const result = buildConfigForPrincipal(config, restrictedViewer) as typeof config;

    expect(result.categories.map(category => category.id)).toEqual(['public']);
    expect(result.slots.map(slot => slot.id)).toEqual(['slot-public']);
    expect(result.dockerHosts).toEqual([]);
    expect(result.dockerActions).toEqual([]);
    expect(result.localEvents).toHaveLength(1);
    expect(result.settings.networkTopology).toBeUndefined();
    expect(result.integrations).toEqual([]);
  });

  it('never sends backend-only Docker URLs or credential markers to a viewer', () => {
    const result = buildConfigForPrincipal(config, publicViewer);

    expect(result.dockerHosts?.[0].url).toBe('');
    expect(result.devices?.[0].api?.token).toBeUndefined();
    expect(result.integrations?.[0]?.secrets).toBeUndefined();
  });
});

describe('terminal access', () => {
  const unrestrictedViewer: AccessPrincipal = { username: 'bob', role: 'viewer', allowedTabs: [], allowedWidgets: [], isAnonymous: false };
  const config = {
    version: 1,
    settings: { title: 'NasDash' },
    categories: [],
    devices: [{ id: 'nas', name: 'NAS', host: '', icon: '🖥️', ssh: { address: '192.168.1.20', username: 'admin', hostKey: `SHA256:${'A'.repeat(43)}` } }],
    guestAccess: [{ id: 'pve:lxc.101', integrationId: 'pve', guest: 'lxc.101', name: 'web', ssh: { address: '192.168.1.30', username: 'root' } }],
  } as unknown as DashboardConfig;

  it('keeps a machine’s SSH address and account for administrators only', () => {
    expect(buildConfigForPrincipal(config, admin).devices?.[0].ssh?.address).toBe('192.168.1.20');
    expect(buildConfigForPrincipal(config, admin).guestAccess).toHaveLength(1);
    expect(buildConfigForPrincipal(config, unrestrictedViewer).devices?.[0].ssh).toBeUndefined();
    expect(buildConfigForPrincipal(config, unrestrictedViewer).guestAccess).toBeUndefined();
  });

  it('shows the terminal widget to administrators alone, whatever a viewer may see', () => {
    expect(canViewWidget(admin, 'terminal')).toBe(true);
    expect(canViewWidget(unrestrictedViewer, 'terminal')).toBe(false);
    expect(canViewWidget(restrictedViewer, 'terminal')).toBe(false);
  });
});
