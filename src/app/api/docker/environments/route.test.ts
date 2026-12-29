import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const state = vi.hoisted(() => ({ admin: true, demo: false }));
vi.mock('@/lib/auth', () => ({ checkAdmin: () => (state.admin ? null : NextResponse.json({ error: 'Unauthorized' }, { status: 401 })) }));
vi.mock('@/lib/demoMode', () => ({ isDemoMode: () => state.demo }));
import { POST } from './route';

const fetchMock = vi.fn();
beforeEach(() => { Object.assign(state, { admin: true, demo: false }); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
const ask = (body: unknown) => POST(new NextRequest('http://nasdash.example.test/api/docker/environments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
const server = { connection: 'dockhand', url: 'http://dockhand.example.test:3000', token: 'dh_fictional' };

it('asks the server given, for administrators only, and never in the demo', async () => {
  fetchMock.mockResolvedValue(new Response(JSON.stringify([{ id: 1, name: 'nas' }])));
  expect(await (await ask(server)).json()).toEqual({ environments: [{ id: '1', name: 'nas' }] });
  state.demo = true;
  expect((await (await ask(server)).json()).environments).toHaveLength(3);
  state.admin = false;
  expect((await ask(server)).status).toBe(401);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('refuses what is not a Portainer or Dockhand server, and tells a refused key from one that may not list', async () => {
  for (const body of [{ ...server, connection: 'tcp' }, { ...server, url: 'file:///etc/passwd' }, { ...server, url: '' }]) expect((await ask(body)).ok).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
  for (const [status, hint] of [[401, 'docker.environments.badKey'], [403, 'docker.environments.notTold']] as const) {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status }));
    expect(await (await ask(server)).json()).toMatchObject({ code: 'access_denied', hint });
  }
});
