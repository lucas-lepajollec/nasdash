import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';
vi.mock('@/lib/widgetData/services', async original => ({ ...await original<typeof import('@/lib/widgetData/services')>(), serviceJson: vi.fn() }));
vi.mock('../proxy/shared', async original => {
  const shared = await original<typeof import('../proxy/shared')>();
  // No network in tests: every name answers.
  return { ...shared, proxySummary: (instance: IntegrationInstance, provider: 'caddy', found: Parameters<typeof shared.proxySummary>[2]) => shared.proxySummary(instance, provider, found, 1, async () => ({ state: 'up' })) };
});
import { serviceJson, ServiceError } from '@/lib/widgetData/services';
import { caddyKit, caddyRoutes } from './collect';
import sample from './samples/service.json';

const json = vi.mocked(serviceJson);
const source: IntegrationInstance = { id: 'caddy-1', type: 'caddy', name: 'Caddy', settings: { url: 'http://caddy.example.com:2019' } };
beforeEach(() => vi.resetAllMocks());

describe('Caddy', () => {
  it('reads every name of the running configuration, with its upstreams', async () => {
    json.mockResolvedValue(sample);
    const summary = await caddyKit.collect(source);
    expect(json.mock.calls[0][1]).toBe('/config/apps/http/servers');
    expect(summary).toMatchObject({ provider: 'caddy', name: 'Caddy', total: 6 });
    expect(summary.routes.map(route => [route.host, route.kind, route.targets])).toEqual([
      ['ca.home.example', 'files', []],
      ['dashboard.home.example', 'proxy', ['192.0.2.10:3000']],
      ['nas.home.example', 'proxy', ['https://192.0.2.5:5001']],
      ['old.home.example', 'redirect', []],
      ['photos.home.example', 'proxy', ['192.0.2.10:2283', '192.0.2.11:2283']],
      ['pictures.home.example', 'proxy', ['192.0.2.10:2283', '192.0.2.11:2283']],
    ]);
    expect(summary.routes.every(route => route.state === 'up')).toBe(true);
  });
  it('has no names before an HTTP app exists', () => {
    expect(caddyRoutes(null)).toEqual([]);
  });
  it('fails clearly on an answer that is not Caddy', () => {
    expect(() => caddyRoutes(['not', 'caddy'])).toThrow(ServiceError);
    expect(() => caddyRoutes({ message: 'not found' })).toThrow(ServiceError);
  });
  it('ignores names that are not host names', () => {
    const routes = caddyRoutes({ srv0: { routes: [{ match: [{ host: ['ok.example', 'bad name', '{http.request.host}'] }], handle: [{ handler: 'reverse_proxy', upstreams: [{ dial: '192.0.2.1:80' }] }] }] } });
    expect(routes.map(route => route.host)).toEqual(['ok.example']);
  });
});
