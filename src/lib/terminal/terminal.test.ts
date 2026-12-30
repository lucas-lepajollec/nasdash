import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import type { AddressInfo } from 'net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Server, utils, type Connection } from 'ssh2';
import type { DashboardConfig, Device } from '@/lib/types';
import type { TerminalMachine } from './machines';

const state = vi.hoisted(() => ({ config: { devices: [] as Device[] } as unknown as DashboardConfig, writes: 0, limited: false, missing: false }));
vi.mock('@/lib/config', () => ({
  readConfig: () => JSON.parse(JSON.stringify(state.config)),
  writeConfig: (config: DashboardConfig) => { state.config = JSON.parse(JSON.stringify(config)); state.writes += 1; return true; },
}));

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-terminal-'));
process.env.NASDASH_DATA_DIR = directory;
process.env.NASDASH_JWT_SECRET = 'terminal-test-secret';

const { terminalKey, resetTerminalKeyCache } = await import('./key');
const { connectSsh, hostKeyFingerprint, probeAccess } = await import('./ssh');
const { guestMachine, terminalMachines } = await import('./machines');
const { commandOf } = await import('./commands');
const { LOGS_COMMAND, LOGS_SCRIPT_TEXT, serverCommand } = await import('./scripts');
const { attachTerminal, closeMachineTerminals, closeTerminal, openTerminal, resizeTerminal, writeTerminal } = await import('./sessions');

const hostKey = utils.generateKeyPairSync('ed25519');
const hostFingerprint = hostKeyFingerprint((utils.parseKey(hostKey.private) as ReturnType<typeof utils.parseKey> & { getPublicSSH(): Buffer }).getPublicSSH());
const windows: { cols: number; rows: number }[] = [];
const commands: string[] = [];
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
        session.on('exec', (ok, _reject, info) => {
          const stream = ok();
          commands.push(info.command);
          if (info.command === `echo nasdash-open`) { if (state.limited) { stream.stderr.write('This key only reads logs.\n'); stream.exit(1); } else { stream.write('nasdash-open\n'); stream.exit(0); } stream.end(); return; }
          if (state.missing) { stream.write('sh: nasdash-logs: not found\r\n'); stream.exit(127); stream.end(); return; }
          stream.write('first line\r\n');
          stream.on('data', (data: Buffer) => { commands.push(`typed ${data}`); });
        });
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

const device = () => (state.config.devices as Device[])[0] as TerminalMachine;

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

  it('reaches a Proxmox guest given access, and remembers its fingerprint there', async () => {
    const ssh = { address: '127.0.0.1', port, username: 'admin' };
    state.config = { devices: [{ id: 'bare', name: 'No access', host: '', icon: '🖥️' }], guestAccess: [{ id: 'pve:lxc.10', integrationId: 'pve', guest: 'lxc.10', name: 'web', ssh }, { id: 'pve:qemu.9', integrationId: 'pve', guest: 'qemu.9', name: 'db', ssh }] } as unknown as DashboardConfig;
    const machines = terminalMachines(state.config);
    expect(machines.map(machine => [machine.id, machine.name, machine.guest?.id])).toEqual([['pve:qemu.9', 'db', 'qemu.9'], ['pve:lxc.10', 'web', 'lxc.10']]);
    const id = await openTerminal('admin', machines[1], { cols: 80, rows: 24 });
    expect(state.config.guestAccess!.map(access => access.ssh.hostKey)).toEqual([hostFingerprint, undefined]);
    closeTerminal(id, 'admin');
  });

  it('enters the guests of a Proxmox server with the one access of that server', async () => {
    const ssh = { address: '127.0.0.1', port, username: 'admin' }, own = { address: '192.0.2.9', username: 'root' };
    state.config = { devices: [], guestAccess: [{ id: 'pve:lxc.11', integrationId: 'pve', guest: 'lxc.11', name: 'own', ssh: own }, { id: 'pve:node.alpha', integrationId: 'pve', guest: 'node.alpha', name: 'alpha', ssh }] } as unknown as DashboardConfig;
    expect(terminalMachines(state.config).map(machine => machine.name)).toEqual(['alpha', 'own']);
    const guest = (vmid: number, node = 'alpha', kind: 'lxc' | 'vm' = 'lxc') => ({ id: `${kind === 'lxc' ? 'lxc' : 'qemu'}.${vmid}`, vmid, kind, node, name: `guest-${vmid}` });
    // Its own access first; nothing on a server without access.
    expect(guestMachine(state.config, 'pve', guest(11))).toMatchObject({ ssh: own });
    expect(guestMachine(state.config, 'pve', guest(11))).not.toHaveProperty('through');
    expect(guestMachine(state.config, 'pve', guest(10, 'beta'))).toBeUndefined();
    const machine = guestMachine(state.config, 'pve', guest(10))!;
    commands.length = 0;
    const id = await openTerminal('admin', machine, { cols: 80, rows: 24 }, 'logs');
    const view = follow(id);
    await view.until(() => view.text().includes('first line'));
    expect(commands[0]).toContain(`pct exec 10 -- ${LOGS_COMMAND}`);
    expect(state.config.guestAccess!.find(access => access.guest === 'node.alpha')!.ssh.hostKey).toBe(hostFingerprint);
    // Taking the server's access back closes what went through it.
    closeMachineTerminals('pve:node.alpha');
    expect(view.events.at(-1)?.type).toBe('exit');
    expect(commandOf(machine, 'shell')).toContain('pct enter 10');
    const vm = guestMachine(state.config, 'pve', guest(12, 'alpha', 'vm'))!;
    expect(commandOf(vm, 'logs')).toMatch(/qm.*guest.*exec[^]* 12$/);
    expect(() => commandOf(vm, 'shell')).toThrow();
  });

  it('opens no shell with an access to the logs alone', async () => {
    state.config = { devices: [], guestAccess: [{ id: 'pve:node.alpha', integrationId: 'pve', guest: 'node.alpha', name: 'alpha', ssh: { address: '127.0.0.1', port, username: 'admin', only: 'logs' } }] } as unknown as DashboardConfig;
    const [server] = terminalMachines(state.config), guest = guestMachine(state.config, 'pve', { id: 'qemu.12', vmid: 12, kind: 'vm', node: 'alpha', name: 'db' })!;
    await expect(openTerminal('admin', server, { cols: 80, rows: 24 })).rejects.toMatchObject({ code: 'notConfigured' });
    expect([commandOf(server, 'logs'), commandOf(guest, 'logs')]).toEqual(['nasdash-logs', 'nasdash-logs qemu 12']);
  });

  it('sees what the machine really gives, whatever was chosen', async () => {
    for (const limited of [false, true]) {
      state.limited = limited;
      const { client } = await connectSsh({ address: '127.0.0.1', port, username: 'admin' }, terminalKey().privateKey);
      expect(await probeAccess(client)).toBe(limited ? 'logs' : 'all');
      client.end();
    }
    state.limited = false;
  });

  it('says that the script of the logs is missing, and keeps the last words of what ended at once', async () => {
    state.config = { devices: [], guestAccess: [{ id: 'pve:node.alpha', integrationId: 'pve', guest: 'node.alpha', name: 'alpha', ssh: { address: '127.0.0.1', port, username: 'admin', only: 'logs' } }] } as unknown as DashboardConfig;
    state.missing = true;
    try {
      await expect(openTerminal('admin', terminalMachines(state.config)[0], { cols: 80, rows: 24 }, 'logs')).rejects.toMatchObject({ code: 'notInstalled' });
      state.config = { devices: [{ id: 'nas', name: 'NAS', host: '', icon: '', ssh: { address: '127.0.0.1', port, username: 'admin' } }] } as unknown as DashboardConfig;
      const id = await openTerminal('admin', device(), { cols: 80, rows: 24 }, 'logs');
      await new Promise(resolve => setTimeout(resolve, 150));
      const view = follow(id);
      expect(view.text()).toContain('not found');
      expect(view.events.at(-1)?.type).toBe('exit');
      expect(attachTerminal(id, 'admin', 0, () => {})).toBeNull();
    } finally { state.missing = false; }
  });

  it('reads the classic file when the journal is empty', () => {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-journal-')), log = path.join(bin, 'syslog');
    fs.writeFileSync(path.join(bin, 'tail'), '#!/bin/sh\necho "tail $4"\n', { mode: 0o755 });
    const journal = (entries: string) => fs.writeFileSync(path.join(bin, 'journalctl'), `#!/bin/sh\ncase "$*" in *-q*) printf '${entries}' ;; *) echo journal ;; esac\n`, { mode: 0o755 });
    const read = () => spawnSync('/bin/sh', ['-c', LOGS_COMMAND.replaceAll('/var/log/syslog', log).replaceAll('/var/log/messages', `${bin}/none`).replaceAll('/run/log/journal', `${bin}/run`).replaceAll('/var/log/journal', `${bin}/var`)], { env: { NODE_ENV: 'test', PATH: `${bin}:/usr/bin:/bin` }, encoding: 'utf8' }).stdout.trim();
    fs.writeFileSync(log, 'line\n');
    journal('an entry'); expect(read()).toBe('journal');
    journal(''); expect(read()).toBe(`tail ${log}`);
    // Neither: not a word, whatever journalctl would say. A journal that only waits for its first entry is followed.
    fs.rmSync(log); expect(read()).toBe('');
    fs.writeFileSync(log, ''); expect(read()).toBe('');
    fs.mkdirSync(path.join(bin, 'var/id'), { recursive: true });
    fs.writeFileSync(path.join(bin, 'var/id/system.journal'), ''); expect(read()).toBe('journal');
    fs.rmSync(bin, { recursive: true });
  });

  it('is held to the logs by the server itself', () => {
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-logs-'));
    // Stand-ins that say what they were asked.
    for (const tool of ['pct', 'perl', 'sudo', 'sh-journal']) fs.writeFileSync(path.join(bin, tool), tool === 'sudo' ? '#!/bin/sh\nshift; exec "$@"\n' : `#!/bin/sh\necho "${tool} $1 $2 $3"\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'script'), LOGS_SCRIPT_TEXT, { mode: 0o755 });
    const ask = (command?: string) => { const run = spawnSync('/bin/sh', [path.join(bin, 'script')], { env: { NODE_ENV: 'test', PATH: `${bin}:/usr/bin:/bin`, ...(command === undefined ? {} : { SSH_ORIGINAL_COMMAND: command }) }, encoding: 'utf8' }); return run.status === 0 ? run.stdout.trim() : 'refused'; };
    expect(ask('nasdash-logs lxc 101')).toBe('pct exec 101 --');
    expect(ask('nasdash-logs qemu 100')).toMatch(/^perl -MJSON::PP -e/);
    for (const command of [undefined, '', 'id', 'sh', 'pct enter 101', 'nasdash-logs lxc 101;id', 'nasdash-logs lxc $(id)', 'nasdash-logs lxc --help', 'nasdash-logs other 1', 'nasdash-logs2']) expect([command, ask(command)]).toEqual([command, 'refused']);
    fs.rmSync(bin, { recursive: true });
  });

  it('replaces its own key on the server, never the others', () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-home-')), keys = path.join(home, '.ssh/authorized_keys');
    fs.mkdirSync(path.dirname(keys));
    fs.writeFileSync(keys, 'ssh-ed25519 AAAAother someone\n');
    const install = (logsOnly: boolean) => spawnSync('/bin/sh', ['-c', serverCommand('ssh-ed25519 AAAAmine nasdash', logsOnly).replaceAll('/usr/local/bin', home)], { env: { NODE_ENV: 'test', HOME: home, PATH: '/usr/bin:/bin' } });
    install(false);
    install(true);
    expect(fs.readFileSync(keys, 'utf8')).toBe(`ssh-ed25519 AAAAother someone\nrestrict,pty,command="${home}/nasdash-logs" ssh-ed25519 AAAAmine nasdash\n`);
    expect(fs.readFileSync(path.join(home, 'nasdash-logs'), 'utf8')).toBe(`${LOGS_SCRIPT_TEXT}\n`);
    install(false);
    expect(fs.readFileSync(keys, 'utf8')).toBe('ssh-ed25519 AAAAother someone\nssh-ed25519 AAAAmine nasdash\n');
    fs.rmSync(home, { recursive: true });
  });

  it('follows the system journal without ever sending a key to it', async () => {
    const id = await openTerminal('admin', device(), { cols: 80, rows: 24 }, 'logs');
    const view = follow(id);
    await view.until(() => view.text().includes('first line'));
    expect(commands.at(-1)).toBe(LOGS_COMMAND);
    expect(writeTerminal(id, 'admin', 'reboot')).toBe(true);
    await new Promise(resolve => setTimeout(resolve, 60));
    expect(commands.at(-1)).toBe(LOGS_COMMAND);
    view.stop?.();
    closeTerminal(id, 'admin');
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
