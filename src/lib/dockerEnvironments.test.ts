import { afterEach, expect, it, vi } from 'vitest';
import { listEnvironments } from './dockerEnvironments';

afterEach(() => vi.unstubAllGlobals());
const answer = (body: unknown, status = 200) => { const fetch = vi.fn(async () => new Response(JSON.stringify(body), { status })); vi.stubGlobal('fetch', fetch); return fetch as unknown as ReturnType<typeof vi.fn<(url: string, options: RequestInit) => Promise<Response>>>; };

it('lists the hosts of a Dockhand server', async () => {
  const fetch = answer([{ id: 1, name: 'nas', connectionType: 'socket', hasTlsKey: false }, { id: 2, name: ' media ', connectionType: 'hawser-edge' }]);
  expect(await listEnvironments({ type: 'dockhand', url: 'http://dockhand.example.test:3000/', token: 'dh_fictional' })).toEqual([{ id: '1', name: 'nas' }, { id: '2', name: 'media' }]);
  expect(fetch.mock.calls[0][0]).toBe('http://dockhand.example.test:3000/api/environments');
  expect(fetch.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer dh_fictional' });
});

it('leaves out what is not Docker on a Portainer server', async () => {
  const fetch = answer([{ Id: 1, Name: 'local', Type: 1 }, { Id: 2, Name: 'agent', Type: 2 }, { Id: 3, Name: 'azure', Type: 3 }, { Id: 4, Name: 'edge', Type: 4 }, { Id: 5, Name: 'kubernetes', Type: 5 }]);
  expect((await listEnvironments({ type: 'portainer', url: 'https://portainer.example.test', token: 'ptr_fictional' })).map(item => item.name)).toEqual(['local', 'agent', 'edge']);
  expect(fetch.mock.calls[0][1].headers).toMatchObject({ 'X-API-Key': 'ptr_fictional' });
});

it('says why when the server refuses, or is something else', async () => {
  answer({ error: 'Permission denied' }, 403);
  await expect(listEnvironments({ type: 'dockhand', url: 'http://dockhand.example.test', token: 'x' })).rejects.toMatchObject({ status: 403 });
  for (const body of [{}, ['x'], [{ name: 'no id' }], [{ id: '../1', name: 'x' }]]) {
    answer(body);
    await expect(listEnvironments({ type: 'dockhand', url: 'http://dockhand.example.test', token: 'x' })).rejects.toThrow();
  }
});
