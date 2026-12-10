import { describe, expect, it } from 'vitest';
import { cleanHost, demoProxy, mergeRoutes, probeRoutes } from './shared';

describe('reverse proxy names', () => {
  it('keeps host names only, in lower case', () => {
    expect(cleanHost('Media.Home.Arpa.')).toBe('media.home.arpa');
    expect(cleanHost('*.home.arpa')).toBe('*.home.arpa');
    expect(cleanHost('bad name')).toBeUndefined();
    expect(cleanHost('{http.request.host}')).toBeUndefined();
  });
  it('merges a name served twice and sorts the names', () => {
    expect(mergeRoutes([
      { host: 'b.example', targets: ['192.0.2.2:80'], kind: 'proxy' },
      { host: 'a.example', targets: [], kind: 'files' },
      { host: 'b.example', targets: ['192.0.2.2:80', '192.0.2.3:80'], kind: 'proxy' },
    ])).toEqual([
      { host: 'a.example', targets: [], kind: 'files' },
      { host: 'b.example', targets: ['192.0.2.2:80', '192.0.2.3:80'], kind: 'proxy' },
    ]);
  });
  it('checks each name once, never a wildcard or a disabled name', async () => {
    const asked: string[] = [];
    const routes = await probeRoutes([
      { host: 'a.example', targets: [], kind: 'proxy' },
      { host: '*.example', targets: [], kind: 'proxy' },
      { host: 'off.example', targets: [], kind: 'proxy', disabled: true },
      { host: 'down.example', targets: [], kind: 'proxy' },
    ], async host => { asked.push(host); return host === 'down.example' ? { state: 'down' } : { state: 'up', certificate: { issuer: 'Test', trusted: true } }; });
    expect(asked.sort()).toEqual(['a.example', 'down.example']);
    expect(routes.map(route => [route.host, route.state])).toEqual([['a.example', 'up'], ['*.example', 'unknown'], ['off.example', 'unknown'], ['down.example', 'down']]);
  });
  it('has a fictional demo with documentation addresses', () => {
    const demo = demoProxy({ id: 'demo', type: 'caddy', name: 'Caddy', settings: {} }, 'caddy', 0);
    expect(demo.routes.length).toBe(demo.total);
    expect(demo.routes.some(route => route.state === 'down')).toBe(true);
    expect(demo.routes.flatMap(route => route.targets).every(target => target.startsWith('192.0.2.'))).toBe(true);
  });
});
