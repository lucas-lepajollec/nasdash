import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';
vi.mock('@/lib/widgetData/services', async original => ({ ...await original<typeof import('@/lib/widgetData/services')>(), serviceJson: vi.fn() }));
import { NextResponse } from 'next/server';
import { DEMO_SESSION_COOKIE, withDemoSession } from '@/lib/demoSession';
import { serviceJson, ServiceError } from '@/lib/widgetData/services';
import { BACKUPS_WIDGET, collectProxmox, decorateProxmox, guestAddresses, proxmoxGuest, proxmoxGuestDetail, proxmoxKit, toStorages, toTask } from './kit';
import sample from './samples/cluster.json';

const json = vi.mocked(serviceJson);
let id = 0;
const source = (): IntegrationInstance => ({ id: `proxmox-${id += 1}`, type: 'proxmox', name: 'Lab', settings: { ip: 'pve.example.com', port: '', username: 'monitor@pve!nasdash', allowSelfSigned: 'true', access: 'restore' }, secrets: { password: 'fictional-secret' } });
const refused = () => { throw new ServiceError('integrations.error.authentication', 502, { status: 403 }); };
type Answers = Record<string, unknown>;
const answer = (changes: Answers = {}) => json.mockImplementation(async (_instance, path) => {
  const route = path.replace('/api2/json', ''), all: Answers = { ...sample, ...changes };
  const found = route in all ? all[route] : all[route.split('?')[0]];
  if (found === undefined) throw new ServiceError('widgets.error.http', 502, { status: 501 });
  return { data: typeof found === 'function' ? found() : found };
});
beforeEach(() => { vi.resetAllMocks(); answer(); });

describe('Proxmox VE', () => {
  it('reads the cluster in one go, with the token of the monitoring connection', async () => {
    const instance = source(), summary = await collectProxmox(instance);
    expect(summary.cluster).toEqual({ name: 'homelab', quorate: true });
    expect(summary.nodes.map(node => [node.id, node.online, node.running, node.total])).toEqual([['alpha', true, 3, 3], ['beta', true, 0, 2], ['gamma', false, 0, 0]]);
    // Templates are not machines.
    expect(summary.guests.map(guest => guest.name)).toEqual(['copying', 'old-wiki', 'proxy', 'web', 'windows']);
    expect(summary.guests[3]).toEqual({
      id: 'qemu.100', vmid: 100, kind: 'vm', name: 'web', node: 'alpha', state: 'running', cpuPercent: 12.5, cores: 4, memoryBytes: 3 * 1024 ** 3, memoryTotal: 4 * 1024 ** 3, diskTotal: 32 * 1024 ** 3, uptimeSeconds: 3_540_000, tags: ['public', 'prod'], ha: true,
    });
    expect(summary.guests[2]).toMatchObject({ kind: 'lxc', pool: 'network', diskBytes: 2 * 1024 ** 3 });
    expect(summary.guests[0].lock).toBe('backup');
    expect(summary.backups).toBeUndefined();
    const [target, path, options] = json.mock.calls[0];
    expect([target.settings.url, path]).toEqual(['https://pve.example.com:8006', '/api2/json/cluster/resources']);
    expect(options?.headers?.Authorization).toBe('PVEAPIToken=monitor@pve!nasdash=fictional-secret');
  });

  it('lists a shared storage once, and tells which is out of reach', () => {
    const storages = toStorages(sample['/cluster/resources']).map(({ storage, backups }) => [storage.id, storage.shared, storage.online, backups]);
    expect(storages).toEqual([['backup-nas', true, true, true], ['alpha/local-zfs', false, true, false], ['beta/local', false, true, true], ['gamma/local', false, false, true]]);
  });

  it('says what a task became', () => {
    const states = sample['/cluster/tasks'].map(task => toTask(task, new Map([[100, 'web']]))!).map(task => [task.type, task.guest, task.state, task.message]);
    expect(states).toEqual([['vzdump', undefined, 'running', undefined], ['qmstart', 'web', 'ok', undefined], ['vzstart', undefined, 'error', "startup for container '201' failed"], ['vzdump', undefined, 'warning', 'WARNINGS: 1']]);
  });

  it('keeps what the token may read when the rest is refused, and says when it sees nothing', async () => {
    answer({ '/cluster/status': refused, '/cluster/tasks': refused });
    expect(await collectProxmox(source())).toMatchObject({ tasks: [], guests: expect.arrayContaining([expect.objectContaining({ name: 'web' })]) });
    answer({ '/cluster/resources': [{ id: 'storage/alpha/local', type: 'storage', node: 'alpha', storage: 'local' }] });
    await expect(proxmoxKit.test(source())).rejects.toMatchObject({ key: 'widgets.proxmox.error.nothing' });
    answer({ '/cluster/resources': refused });
    await expect(proxmoxKit.test(source())).rejects.toMatchObject({ key: 'integrations.error.authentication' });
    await expect(proxmoxKit.test({ ...source(), secrets: {} })).rejects.toMatchObject({ key: 'integrations.error.missingCredentials' });
  });

  it('finds the latest backup of each guest, over every storage', async () => {
    const { backups } = await collectProxmox(source(), BACKUPS_WIDGET);
    const of = (vmid: number) => backups!.guests.find(backup => backup.vmid === vmid)!;
    expect(of(100)).toMatchObject({ count: 2, verified: true, storage: 'backup-nas', scheduled: true, lastAt: (1798070000 - 86400) * 1000 });
    expect(of(101)).toMatchObject({ count: 1, verified: false });
    expect(of(200)).toMatchObject({ count: 2, storage: 'backup-nas' });
    expect(of(200)).not.toHaveProperty('verified');
    expect(of(201)).toEqual({ vmid: 201, kind: 'lxc', name: 'old-wiki', count: 0, scheduled: false });
    // The disabled job does not run next; the disk of the node that is off hides nothing.
    expect(backups).toMatchObject({ jobs: 1, nextAt: 1798100000000, unreadable: [], failures: [{ guest: 'windows', message: 'job errors' }] });
  });

  it('blames no machine for being in no job, where Proxmox has none', async () => {
    answer({ '/cluster/backup': [] });
    const { backups } = await collectProxmox(source(), BACKUPS_WIDGET);
    expect(backups).toMatchObject({ jobs: 0 });
    expect(backups!.guests.some(guest => 'scheduled' in guest)).toBe(false);
  });

  it('never guesses what it may not read', async () => {
    answer({ '/cluster/backup': refused, '/cluster/backup-info/not-backed-up': refused, '/nodes/alpha/storage/backup-nas/content?content=backup': refused });
    const { backups } = await collectProxmox(source(), BACKUPS_WIDGET);
    expect(backups).not.toHaveProperty('jobs');
    expect(backups!.guests[0]).not.toHaveProperty('scheduled');
    expect(backups!.unreadable).toEqual(['backup-nas']);
  });

  it('acts only on a guest it listed, and follows the action until its task is over', async () => {
    const instance = source(), task = 'UPID:beta:00001:qmstart:101:';
    await expect(proxmoxKit.actions!.start.run(instance, 'qemu.101')).rejects.toThrow(ServiceError);
    await collectProxmox(instance);
    await expect(proxmoxKit.actions!.start.run(instance, 'qemu.9000')).rejects.toThrow(ServiceError);
    answer({ '/nodes/beta/qemu/101/status/start': task });
    await proxmoxKit.actions!.start.run(instance, 'qemu.101');
    expect(json.mock.calls.at(-1)?.[2]).toMatchObject({ method: 'POST' });
    const windows = async () => decorateProxmox(instance, await collectProxmox(instance)).guests.find(guest => guest.id === 'qemu.101')!;
    expect(await windows()).toMatchObject({ pending: 'start' });
    expect(proxmoxKit.revision!(instance)).toBeGreaterThan(0);
    const starttime = Math.floor(Date.now() / 1000);
    answer({ '/cluster/tasks': [{ upid: task, node: 'beta', type: 'qmstart', id: '101', starttime, endtime: starttime + 2, status: 'no such disk' }] });
    expect(await windows()).toMatchObject({ failure: 'no such disk' });
    expect(proxmoxKit.revision!(instance)).toBe(0);
    answer({ '/nodes/beta/qemu/101/status/start': refused });
    await expect(proxmoxKit.actions!.start.run(instance, 'qemu.101')).rejects.toMatchObject({ key: 'widgets.proxmox.error.power' });
  });

  it('opens one guest: its traffic for everyone, addresses and notes for administrators', async () => {
    const instance = source();
    await expect(proxmoxGuestDetail(instance, 'qemu.100', { admin: true })).rejects.toThrow(ServiceError);
    await collectProxmox(instance);
    const detail = await proxmoxGuestDetail(instance, 'qemu.100', { admin: true });
    // A point without traffic (the machine was off) is left out.
    expect(detail).toEqual({ id: 'qemu.100', received: 150000, sent: 50000, addresses: ['192.0.2.50'], os: 'l26', notes: 'The public site.', onBoot: true, snapshots: 1, agent: false, link: 'https://pve.example.com:8006/#v1:0:=qemu%2F100:4' });
    const visitor = await proxmoxGuestDetail(instance, 'qemu.100', { admin: false });
    expect(visitor).toMatchObject({ addresses: [], snapshots: 1 });
    expect(visitor).not.toHaveProperty('notes');
    expect(visitor).not.toHaveProperty('link');
    expect(decorateProxmox(instance, await collectProxmox(instance), false)).not.toHaveProperty('link');
    expect(guestAddresses(sample['/nodes/alpha/lxc/200/interfaces'], true)).toEqual(['192.0.2.60']);
  });

  it('opens one server: what it is, its updates and its disks, for administrators', async () => {
    const instance = source();
    answer({
      '/nodes/alpha/status': { pveversion: 'pve-manager/9.1.4/abcdef', 'current-kernel': { release: '6.17.4-2-pve' }, cpuinfo: { model: 'Intel(R) Core(TM) i5-12500T CPU @ 2.00GHz' } },
      '/nodes/alpha/disks/list': [{ devpath: '/dev/nvme0n1', model: 'WD_Red_SN700', vendor: 'unknown', type: 'nvme', size: 1000, health: 'PASSED', wearout: 93 }, { devpath: '/dev/sda', vendor: 'ATA', model: 'ST4000', type: 'hdd', health: 'FAILED!', wearout: 'N/A' }, { devpath: '/dev/sdb', health: 'UNKNOWN' }],
      '/nodes/alpha/apt/update': [{ Package: 'pve-manager' }, { Package: 'curl' }],
    });
    await collectProxmox(instance);
    expect(await proxmoxGuestDetail(instance, 'node.alpha', { admin: true })).toEqual({
      id: 'alpha', version: '9.1.4', kernel: '6.17.4-2-pve', processor: 'Intel Core i5-12500T', updates: 2,
      disks: [{ id: '/dev/nvme0n1', name: 'WD Red SN700', kind: 'nvme', sizeBytes: 1000, healthy: true, wornPercent: 7 }, { id: '/dev/sda', name: 'ST4000', kind: 'hdd', healthy: false }, { id: '/dev/sdb', name: 'sdb', kind: 'other' }],
    });
    // Nothing it may not read is guessed; and neither a viewer nor an unknown server gets anything.
    expect(await proxmoxGuestDetail(instance, 'node.beta', { admin: true })).toEqual({ id: 'beta', disks: [] });
    await expect(proxmoxGuestDetail(instance, 'node.alpha', { admin: false })).rejects.toMatchObject({ key: 'widgets.error.unauthorized' });
    await expect(proxmoxGuestDetail(instance, 'node.other', { admin: true })).rejects.toMatchObject({ key: 'widgets.error.notFound' });
  });

  it('keeps the addresses of the servers for administrators, and knows where a guest is now', async () => {
    const instance = source();
    answer({ '/cluster/status': [{ type: 'cluster', name: 'homelab', quorate: 1 }, { type: 'node', name: 'alpha', ip: '192.0.2.1' }] });
    const summary = await collectProxmox(instance);
    expect(decorateProxmox(instance, summary, true).nodes[0].address).toBe('192.0.2.1');
    expect(decorateProxmox(instance, summary, false).nodes[0]).not.toHaveProperty('address');
    expect(await proxmoxGuest(instance, 'lxc.200')).toMatchObject({ node: 'alpha', kind: 'lxc' });
    expect(await proxmoxGuest(source(), 'lxc.9999')).toBeUndefined();
  });

  it('reads what Proxmox did with one guest, and what one of these tasks wrote, for administrators', async () => {
    const instance = source(), task = 'UPID:alpha:0001:0002:69000000:qmstart:100:root@pam:';
    answer({ '/nodes/alpha/tasks?vmid=100&limit=50&source=all': [{ upid: task, node: 'alpha', type: 'qmstart', id: '100', starttime: 1798000000, endtime: 1798000003, status: 'OK' }], [`/nodes/alpha/tasks/${encodeURIComponent(task)}/log`]: [{ n: 1, t: 'starting' }, { n: 2, t: 'TASK OK' }] });
    await collectProxmox(instance);
    expect(await proxmoxGuestDetail(instance, 'qemu.100', { admin: true, part: 'tasks' })).toMatchObject({ tasks: [{ id: task, type: 'qmstart', state: 'ok' }] });
    expect(await proxmoxGuestDetail(instance, 'qemu.100', { admin: true, part: task })).toEqual({ lines: ['starting', 'TASK OK'] });
    // Another guest's task, and a viewer.
    await expect(proxmoxGuestDetail(instance, 'qemu.100', { admin: true, part: 'UPID:alpha:9:9:9:vzdump:200:root@pam:' })).rejects.toMatchObject({ key: 'widgets.error.notFound' });
    await expect(proxmoxGuestDetail(instance, 'qemu.100', { admin: false, part: 'tasks' })).rejects.toMatchObject({ key: 'widgets.error.unauthorized' });
    expect(await proxmoxGuestDetail(instance, 'qemu.100', { admin: false, part: 'backup' })).toMatchObject({ backup: { count: 2, scheduled: true } });
  });

  const task = 'UPID:alpha:1:1:1:x:100:';
  const run = (instance: IntegrationInstance, action: string, target: string) => proxmoxKit.actions![action].run(instance, target);
  const posted = () => json.mock.calls.filter(([, , options]) => options?.method !== undefined && options.method !== 'GET').map(([, path, options]) => [options!.method, decodeURIComponent(path.replace('/api2/json', '')), options!.body]);

  it('does nothing beyond what its connection allows, whatever its token may do', async () => {
    const allowed = { read: [], power: ['start', 'shutdown', 'reboot', 'stop'], save: ['start', 'shutdown', 'reboot', 'stop', 'snapshot', 'backup'] };
    for (const [access, actions] of Object.entries<string[]>({ ...allowed, '': [], nonsense: [] })) {
      const instance = source();
      instance.settings.access = access;
      await collectProxmox(instance);
      for (const action of Object.keys(proxmoxKit.actions!)) {
        const refusal = await run(instance, action, 'qemu.9000').catch(error => error.key);
        // An unknown machine: what tells a refusal of the action from a refusal of the machine.
        expect([access, action, refusal]).toEqual([access, action, actions.includes(action) ? 'widgets.error.notFound' : 'widgets.proxmox.error.level']);
      }
    }
    expect(posted()).toEqual([]);
  });

  it('never stops a protected machine nor takes it back, but still saves it', async () => {
    const instance = source();
    instance.settings.protected = 'lxc.200,qemu.100';
    answer({ '/nodes/alpha/qemu/100/snapshot': task });
    await collectProxmox(instance);
    for (const action of ['shutdown', 'reboot', 'stop', 'rollback', 'forget']) await expect(run(instance, action, 'qemu.100:base')).rejects.toMatchObject({ key: 'widgets.proxmox.error.protected' });
    expect(posted()).toEqual([]);
    await run(instance, 'snapshot', 'qemu.100');
    expect(posted()).toEqual([['POST', '/nodes/alpha/qemu/100/snapshot', expect.stringMatching(/^snapname=nasdash-\d{8}-\d{6}&description=NasDash$/)]]);
    // One thing at a time on a machine.
    await expect(run(instance, 'start', 'qemu.100')).rejects.toMatchObject({ key: 'widgets.proxmox.error.busy' });
  });

  it('goes back only to a snapshot Proxmox lists, and backs up without pruning', async () => {
    const snapshots = [{ name: 'current' }, { name: 'base', snaptime: 1798000000, description: 'Clean install' }, { name: 'live', snaptime: 1798050000, vmstate: 1 }];
    const changes = { '/nodes/alpha/qemu/100/snapshot': snapshots, '/nodes/alpha/qemu/100/snapshot/base/rollback': task, '/nodes/alpha/vzdump': task };
    const fresh = async () => { const instance = source(); answer(changes); await collectProxmox(instance); json.mockClear(); return instance; };
    let instance = await fresh();
    for (const name of ['current', 'other', '..', '', 'base/../../status']) await expect(run(instance, 'rollback', `qemu.100:${name}`)).rejects.toMatchObject({ key: 'widgets.error.notFound' });
    expect(posted()).toEqual([]);
    await run(instance, 'rollback', 'qemu.100:base');
    // It was running: it runs again.
    expect(posted()).toEqual([['POST', '/nodes/alpha/qemu/100/snapshot/base/rollback', 'start=1']]);
    instance = await fresh();
    await expect(run(instance, 'backup', 'qemu.100:local-zfs')).rejects.toMatchObject({ key: 'widgets.error.notFound' });
    await run(instance, 'backup', 'qemu.100:backup-nas');
    expect(Object.fromEntries(new URLSearchParams(posted()[0][2] as string))).toMatchObject({ vmid: '100', storage: 'backup-nas', mode: 'snapshot', remove: '0' });
    answer({ ...changes, '/nodes/alpha/vzdump': refused });
    await expect(run(source(), 'backup', 'qemu.100:backup-nas')).rejects.toThrow();
  });

  it('lists what a machine can go back to, and what the token may do about it', async () => {
    const instance = source();
    answer({
      '/nodes/alpha/qemu/100/snapshot': [{ name: 'current' }, { name: 'base', snaptime: 1798000000, description: 'Clean install\n' }, { name: 'live', snaptime: 1798050000, vmstate: 1 }],
      '/nodes/alpha/qemu/100/feature': { hasFeature: 1 },
      '/nodes/alpha/storage/backup-nas/content?content=backup&vmid=100': [{ volid: 'a', vmid: 100, ctime: 1798000000, size: 5, verification: { state: 'ok' } }, { volid: 'b', vmid: 100, ctime: 1798060000, protected: 1 }, { volid: 'c', vmid: 101, ctime: 1798060000 }],
      [`/access/permissions?path=${encodeURIComponent('/vms/100')}`]: { '/vms/100': { 'VM.Audit': 1, 'VM.Snapshot': 1 } },
      [`/access/permissions?path=${encodeURIComponent('/storage/backup-nas')}`]: { '/storage/backup-nas': { 'Datastore.Audit': 1 } },
    });
    await collectProxmox(instance);
    expect(await proxmoxGuestDetail(instance, 'qemu.100', { admin: true, part: 'saves' })).toEqual({
      snapshots: [{ name: 'live', at: 1798050000000, memory: true }, { name: 'base', at: 1798000000000, note: 'Clean install' }], snapshotable: true,
      backups: [{ id: 'b', at: 1798060000000, storage: 'backup-nas', kept: true }, { id: 'a', at: 1798000000000, storage: 'backup-nas', sizeBytes: 5, verified: true }],
      storages: [], closed: true, token: { snapshot: true, backup: false, restore: true },
    });
    // On the machine's own card, its backups are not asked for.
    json.mockClear();
    expect(await proxmoxGuestDetail(instance, 'qemu.100', { admin: true, part: 'snapshots' })).toMatchObject({ snapshots: [{ name: 'live' }, { name: 'base' }], backups: [], storages: [] });
    expect(json.mock.calls.some(([, path]) => path.includes('/storage/'))).toBe(false);
    await expect(proxmoxGuestDetail(instance, 'qemu.100', { admin: false, part: 'saves' })).rejects.toMatchObject({ key: 'widgets.error.unauthorized' });
  });

  it('has a fictional demo whose actions show, to the visitor who asked only', async () => {
    vi.stubEnv('NASDASH_DEMO_MODE', 'true');
    const instance = source(), pending = () => proxmoxKit.demo(instance).guests.find(guest => guest.id === 'qemu.110')?.pending;
    const visit = (id: string, does: () => void) => withDemoSession(new Request('http://localhost/', { headers: { cookie: `${DEMO_SESSION_COOKIE}=${id}` } }), async () => { does(); return NextResponse.json({}); });
    const first = '11111111-1111-4111-8111-111111111111', second = '22222222-2222-4222-8222-222222222222';
    await visit(first, () => { proxmoxKit.actions!.start.demo!(instance, 'qemu.110'); proxmoxKit.actions!.start.demo!(instance, 'nothing'); });
    await visit(first, () => expect(pending()).toBe('start'));
    await visit(second, () => expect(pending()).toBeUndefined());
    expect(proxmoxKit.demoDetail!(instance, 'lxc.102', { admin: true })).toMatchObject({ id: 'lxc.102' });
    vi.unstubAllEnvs();
  });
});
