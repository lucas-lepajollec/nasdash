import { beforeEach, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';

const state = vi.hoisted(() => ({ instances: [] as IntegrationInstance[], widget: {} as Record<string, unknown>, visible: true, admin: false, asked: [] as string[] }));
vi.mock('@/lib/config', () => ({ readConfig: () => ({ integrations: state.instances }) }));
vi.mock('@/lib/demoMode', () => ({ isDemoMode: () => false }));
vi.mock('@/lib/access', () => ({ READ_ACCESS: { tailscale: {} }, checkReadAccess: () => ({}) }));
vi.mock('@/lib/widgetData/resolve', () => ({ resolveWidgetSettings: (_request: Request, _id: string, type: string, draft?: Record<string, unknown>) => (state.visible && type === 'tailscale' ? { ok: true, settings: state.admin && draft ? draft : state.widget } : { ok: false, status: 404, error: 'widgets.error.notFound' }) }));
vi.mock('@/integrations/tailscale/collect', () => ({ TailscaleError: class extends Error {}, fetchTailscaleDevices: async ({ tailnet }: { tailnet: string }) => { state.asked.push(tailnet); return []; } }));
vi.mock('@/integrations/headscale/collect', () => ({ fetchHeadscaleDevices: async ({ url }: { url: string }) => { state.asked.push(url); return []; } }));
import { GET } from './route';

const tailnet = (id: string, updatedAt: string): IntegrationInstance => ({ id, type: 'tailscale', name: id, settings: { tailnet: `${id}.example.test`, clientId: 'fictional' }, secrets: { clientSecret: 'fictional' }, updatedAt });
beforeEach(() => {
  Object.assign(state, { visible: true, admin: false, widget: {}, asked: [] });
  state.instances = [tailnet('home', '2026-01-02'), tailnet('work', '2026-01-01'), { id: 'own', type: 'headscale', name: 'own', settings: { url: 'https://headscale.example.test' }, secrets: { apiKey: 'fictional' }, updatedAt: '2025-01-01' }, { id: 'dns', type: 'pihole', name: 'dns', settings: {} }];
});
const ask = async (query = '') => { const response = await GET(new Request(`http://nasdash.example.test/api/tailscale${query}`)); return { status: response.status, body: await response.json() }; };

it('reads the network the widget chose, else the one saved last', async () => {
  await ask(); await ask('?widgetId=w');
  state.widget = { integrationId: 'work' }; await ask('?widgetId=w');
  state.widget = { integrationId: 'own' }; expect((await ask('?widgetId=w')).body.provider).toBe('headscale');
  expect(state.asked).toEqual(['home.example.test', 'home.example.test', 'work.example.test', 'https://headscale.example.test']);
});

it('never takes another network, another kind of connection, nor a viewer’s word for it', async () => {
  for (const integrationId of ['removed', 'dns']) { state.widget = { integrationId }; expect((await ask('?widgetId=w')).body).toEqual({ unconfigured: true, gone: true }); }
  state.widget = {}; await ask(`?widgetId=w&draft=${encodeURIComponent('{"integrationId":"work"}')}`);
  expect(state.asked).toEqual(['home.example.test']);
  state.visible = false;
  expect((await ask('?widgetId=w')).status).toBe(404);
});
