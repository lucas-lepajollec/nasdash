import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';
vi.mock('@/lib/widgetData/services', async original => ({ ...await original<typeof import('@/lib/widgetData/services')>(), serviceJson: vi.fn() }));
vi.mock('../proxy/shared', async original => {
  const shared = await original<typeof import('../proxy/shared')>();
  return { ...shared, proxySummary: (instance: IntegrationInstance, provider: 'npm', found: Parameters<typeof shared.proxySummary>[2]) => shared.proxySummary(instance, provider, found, 1, async () => ({ state: 'up' })) };
});
import { serviceJson, ServiceError } from '@/lib/widgetData/services';
import { npmKit, npmRoutes } from './collect';
import sample from './samples/service.json';

const json = vi.mocked(serviceJson);
let next = 0;
const source = (): IntegrationInstance => ({ id: `npm-${++next}`, type: 'npm', name: 'Nginx Proxy Manager', settings: { url: 'http://npm.example.com:81', username: 'admin@example.com' }, secrets: { password: 'fake-password' } });
beforeEach(() => vi.resetAllMocks());

describe('Nginx Proxy Manager', () => {
  it('asks a token, then reads the proxy hosts with it', async () => {
    json.mockResolvedValueOnce({ token: 'fake-token', expires: new Date(Date.now() + 3_600_000).toISOString() }).mockResolvedValueOnce(sample);
    const summary = await npmKit.collect(source());
    expect(json.mock.calls[0][1]).toBe('/api/tokens');
    expect(json.mock.calls[0][2]).toMatchObject({ method: 'POST', json: { identity: 'admin@example.com', secret: 'fake-password' } });
    expect(json.mock.calls[1][1]).toBe('/api/nginx/proxy-hosts');
    expect(json.mock.calls[1][2]?.headers).toEqual({ Authorization: 'Bearer fake-token' });
    expect(summary.routes.map(route => [route.host, route.targets, route.disabled ?? false, route.state])).toEqual([
      ['dashboard.home.example', ['192.0.2.10:3000'], false, 'up'],
      ['nas.home.example', ['https://192.0.2.5:5001'], false, 'up'],
      ['old.home.example', ['192.0.2.12:8080'], true, 'unknown'],
      ['storage.home.example', ['https://192.0.2.5:5001'], false, 'up'],
    ]);
  });
  it('asks a new token once when the kept one is refused', async () => {
    const instance = source();
    json.mockResolvedValueOnce({ token: 'old', expires: new Date(Date.now() + 3_600_000).toISOString() }).mockResolvedValueOnce(sample);
    await npmKit.collect(instance);
    json.mockRejectedValueOnce(new ServiceError('integrations.error.authentication'))
      .mockResolvedValueOnce({ token: 'new', expires: new Date(Date.now() + 3_600_000).toISOString() })
      .mockResolvedValueOnce(sample);
    await npmKit.test(instance);
    expect(json.mock.calls.at(-1)?.[2]?.headers).toEqual({ Authorization: 'Bearer new' });
  });
  it('fails clearly on an answer that is not a list of hosts', () => {
    expect(() => npmRoutes({ error: 'nope' })).toThrow(ServiceError);
  });
});
