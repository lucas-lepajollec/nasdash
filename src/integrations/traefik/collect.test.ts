import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';
vi.mock('@/lib/widgetData/services', async original => ({ ...await original<typeof import('@/lib/widgetData/services')>(), serviceJson: vi.fn() }));
vi.mock('../proxy/shared', async original => {
  const shared = await original<typeof import('../proxy/shared')>();
  return { ...shared, proxySummary: (instance: IntegrationInstance, provider: 'traefik', found: Parameters<typeof shared.proxySummary>[2]) => shared.proxySummary(instance, provider, found, 1, async () => ({ state: 'up' })) };
});
import { serviceJson, ServiceError } from '@/lib/widgetData/services';
import { ruleHosts, traefikKit, traefikRoutes } from './collect';
import sample from './samples/service.json';

const json = vi.mocked(serviceJson);
const source: IntegrationInstance = { id: 'traefik-1', type: 'traefik', name: 'Traefik', settings: { url: 'http://traefik.example.com:8080', auth: 'basic', username: 'reader' }, secrets: { password: 'fake-password' } };
beforeEach(() => vi.resetAllMocks());

describe('Traefik', () => {
  it('reads the routers and their services, leaving its own out', async () => {
    json.mockImplementation(async (_instance, path) => (path.startsWith('/api/http/routers') ? sample.routers : sample.services) as never);
    const summary = await traefikKit.collect(source);
    expect(json.mock.calls.map(call => call[1]).sort()).toEqual(['/api/http/routers?per_page=500', '/api/http/services?per_page=500']);
    expect(json.mock.calls[0][2]?.headers).toEqual({ Authorization: `Basic ${Buffer.from('reader:fake-password').toString('base64')}` });
    expect(summary.routes.map(route => [route.host, route.targets, route.disabled ?? false])).toEqual([
      ['dashboard.home.example', ['http://192.0.2.10:3000'], false],
      ['nas.home.example', [], true],
      ['photos.home.example', ['http://192.0.2.10:2283', 'http://192.0.2.11:2283'], false],
      ['pictures.home.example', ['http://192.0.2.10:2283', 'http://192.0.2.11:2283'], false],
    ]);
  });
  it('reads the names of v2 and v3 rules', () => {
    expect(ruleHosts('Host(`a.example`, `b.example`)')).toEqual(['a.example', 'b.example']);
    expect(ruleHosts('Host(`a.example`) || Host("c.example") && PathPrefix(`/x`)')).toEqual(['a.example', 'c.example']);
    expect(ruleHosts('HostRegexp(`{sub:[a-z]+}.example`)')).toEqual([]);
  });
  it('fails clearly on an answer that is not Traefik', () => {
    expect(() => traefikRoutes({ message: 'not found' }, [])).toThrow(ServiceError);
  });
});
