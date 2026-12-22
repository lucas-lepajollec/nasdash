import fs from 'fs';
import os from 'os';
import path from 'path';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Server, utils, type Connection } from 'ssh2';
import type { DashboardConfig, Device } from '@/lib/types';

const state = vi.hoisted(() => ({ config: { devices: [] as Device[] } as unknown as DashboardConfig, writes: 0 }));
vi.mock('@/lib/config', () => ({
  readConfig: () => JSON.parse(JSON.stringify(state.config)),
  writeConfig: (config: DashboardConfig) => { state.config = JSON.parse(JSON.stringify(config)); state.writes += 1; return true; },
}));

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-terminal-'));
process.env.NASDASH_DATA_DIR = directory;
process.env.NASDASH_JWT_SECRET = 'terminal-test-secret';

const { terminalKey, resetTerminalKeyCache } = await import('./key');
const { connectSsh, hostKeyFingerprint } = await import('./ssh');
const { attachTerminal, closeTerminal, openTerminal, resizeTerminal, writeTerminal } = await import('./sessions');

const hostKey = utils.generateKeyPairSync('ed25519');
const hostFingerprint = hostKeyFingerprint((utils.parseKey(hostKey.private) as ReturnType<typeof utils.parseKey> & { getPublicSSH(): Buffer }).getPublicSSH());
const windows: { cols: number; rows: number }[] = [];
let server: Server;
let port = 0;

beforeAll(async () => {
  const allowed = (utils.parseKey(terminalKey().publicKey) as { getPublicSSH(): Buffer }).getPublicSSH();
  server = new Server({ hostKeys: [hostKey.private] }, (client: Connection) => {
    client.on('authentication', context => {
      if (context.method === 'publickey' && context.username === 'admin' && context.key.data.equals(allowed)) context.accept();
      else context.reject(['publickey']);
    });
    client.on('ready', () => {
      client.on('session', accept => {
        const session = accept();
        session.on('pty', (ok, _reject, info) => { windows.push({ cols: info.cols, rows: info.rows }); ok?.(); });
        session.on('window-change', (ok, _reject, info) => { windows.push({ cols: info.cols, rows: info.rows }); ok?.(); });
        session.on('shell', ok => {
          const stream = ok();
          stream.write('welcome\r\n');
          stream.on('data', (data: Buffer) => {
            const text = data.toString();
            if (text === 'exit') { stream.exit(0); stream.end(); return; }
            stream.write(`> ${text.toUpperCase()}`);
          });
        });
      });
    });
    client.on('error', () => {});
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server?.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

beforeEach(() => {
  state.config = { devices: [{ id: 'nas', name: 'NAS', host: '', icon: '🖥️', ssh: { address: '127.0.0.1', port, username: 'admin' } }] } as unknown as DashboardConfig;
  state.writes = 0;
});

const device = () => (state.config.devices as Device[])[0];

function follow(id: string, after = 0) {
  const events: { type: string; text?: string; seq?: number }[] = [];
  const stop = attachTerminal(id, 'admin', after, event => events.push(event));
  const text = () => events.filter(event => event.type === 'data').map(event => event.text).join('');
  const until = async (check: () => boolean) => { for (let i = 0; i < 100 && !check(); i++) await new Promise(resolve => setTimeout(resolve, 20)); expect(check()).toBe(true); };
  return { events, stop, text, until };
}

describe('NasDash SSH key', () => {
  it('is created once, kept encrypted and read back the same', () => {
    const first = terminalKey();
    expect(first.publicKey).toMatch(/^ssh-ed25519 \S+ nasdash$/);
    const stored = fs.readFileSync(path.join(directory, 'terminal-key.json'), 'utf8');
    expect(stored).not.toContain('PRIVATE KEY');
    expect(fs.statSync(path.join(directory, 'terminal-key.json')).mode & 0o077).toBe(0);
    resetTerminalKeyCache();
    expect(terminalKey()).toEqual(first);
  });
});

describe('SSH connection', () => {
  it('signs in with the key and reports the host fingerprint', async () => {
    const { client, fingerprint } = await connectSsh({ address: '127.0.0.1', port, username: 'admin' }, terminalKey().privateKey);
    client.end();
    expect(fingerprint).toBe(hostFingerprint);
  });

  it('refuses a machine whose key changed', async () => {
    await expect(connectSsh({ address: '127.0.0.1', port, username: 'admin', hostKey: `SHA256:${'A'.repeat(43)}` }, terminalKey().privateKey))
      .rejects.toMatchObject({ code: 'hostKeyChanged', fingerprint: hostFingerprint });
  });

  it('explains a refused account and an unreachable machine', async () => {
    await expect(connectSsh({ address: '127.0.0.1', port, username: 'someone' }, terminalKey().privateKey)).rejects.toMatchObject({ code: 'authFailed' });
    await expect(connectSsh({ address: '127.0.0.1', port: 1, username: 'admin' }, terminalKey().privateKey)).rejects.toMatchObject({ code: 'unreachable' });
  });
});

describe('terminal sessions', () => {
  it('trusts the first fingerprint, relays keystrokes and sizes, and replays only what was not drawn', async () => {
    const id = await openTerminal('admin', device(), { cols: 100, rows: 30 });
    expect(device().ssh?.hostKey).toBe(hostFingerprint);
    expect(windows.at(-1)).toEqual({ cols: 100, rows: 30 });

    const first = follow(id);
    await first.until(() => first.text().includes('welcome'));
    expect(writeTerminal(id, 'admin', 'ls')).toBe(true);
    await first.until(() => first.text().includes('> LS'));
    const last = first.events.filter(event => event.type === 'data').at(-1)!.seq!;
    first.stop?.();

    expect(writeTerminal(id, 'admin', 'pwd')).toBe(true);
    const second = follow(id, last);
    await second.until(() => second.text().includes('> PWD'));
    expect(second.text()).not.toContain('welcome');
    second.stop?.();

    expect(resizeTerminal(id, 'admin', 120, 40)).toBe(true);
    await first.until(() => windows.at(-1)?.cols === 120);

    // Another administrator does not reach this session.
    expect(writeTerminal(id, 'other', 'ls')).toBe(false);
    expect(attachTerminal(id, 'other', 0, () => {})).toBeNull();

    expect(closeTerminal(id, 'admin')).toBe(true);
    expect(writeTerminal(id, 'admin', 'ls')).toBe(false);
  });

  it('ends when the shell exits', async () => {
    const id = await openTerminal('admin', device(), { cols: 80, rows: 24 });
    const view = follow(id);
    writeTerminal(id, 'admin', 'exit');
    await view.until(() => view.events.some(event => event.type === 'exit'));
    expect(writeTerminal(id, 'admin', 'ls')).toBe(false);
  });

  it('keeps a trusted fingerprint and refuses another one', async () => {
    device().ssh!.hostKey = `SHA256:${'B'.repeat(43)}`;
    await expect(openTerminal('admin', device(), { cols: 80, rows: 24 })).rejects.toMatchObject({ code: 'hostKeyChanged' });
    expect(state.writes).toBe(0);
  });
});
