import { describe, expect, it } from 'vitest';
import type { DockerContainer, Service } from '@/lib/types';
import type { DeviceSnapshot } from '../devices/deviceData';
import type { NotificationEvent } from '@/lib/notifications/rules';
import { freeSpace, hottest, overviewItems, overviewProblems, problemsOf, serviceHealth } from './overview';

const service = (id: string, localUrl = `http://${id}.lan`): Service => ({ id, name: id, logo: '', localUrl });
const snapshot = (metrics: object[]) => ({ online: true, updatedAt: 1, vitals: {}, series: {}, metrics }) as unknown as DeviceSnapshot;
const nas = { id: 'nas', name: 'NAS', state: 'online' as const, data: snapshot([{ kind: 'cpu', key: 'cpu', percent: 5, temperatureC: 84 }, { kind: 'disk', key: 'd1', name: 'Data', percent: 93, totalBytes: 100 }, { kind: 'disk', key: 'd2', percent: 50, totalBytes: 100, usedBytes: 40 }]) };

describe('overview', () => {
  it('counts the services that answer, leaving out those not asked yet', () => {
    const health = serviceHealth([service('a'), service('b'), service('c'), service('d', '')], { 'http://a.lan': { status: 'online' }, 'http://b.lan': { status: 'offline' } });
    expect(health).toMatchObject({ asked: 2, online: 1 });
    expect(health.down.map(entry => entry.service.id)).toEqual(['b']);
  });

  it('lists what needs attention, and nothing about a container stopped on purpose', () => {
    const container = (id: string, state: string, status: string) => ({ id, names: [`/${id}`], state, status }) as unknown as DockerContainer;
    const problems = overviewProblems({
      services: [service('b')], pings: { 'http://b.lan': { status: 'offline' } },
      machines: [nas, { id: 'pi', name: 'Pi', state: 'offline', data: nas.data }, { id: 'new', name: 'New', state: 'waiting' }],
      hosts: [{ id: 'h1', name: 'Main', failed: false, containers: [container('db', 'running', 'Up 2 hours (unhealthy)'), container('old', 'exited', 'Exited (0)'), container('web', 'running', 'Up 2 hours (healthy)')] }, { id: 'h2', name: 'Other', failed: true }],
    });
    expect(problems.map(problem => [problem.kind, problem.name])).toEqual([['machine', 'Pi'], ['docker', 'Other'], ['service', 'b'], ['container', 'db'], ['disk', 'NAS'], ['temperature', 'NAS']]);
  });

  it('adds the open problems of the notifications, without saying anything twice', () => {
    const event = (rule: NotificationEvent['rule'], name: string, rest: Partial<NotificationEvent> = {}): NotificationEvent => ({ id: name, key: `${rule}:${name}`, rule, level: 'warning', name, at: 1, ...rest });
    const events = [event('vpn-down', 'Tunnel', { level: 'critical' }), event('service-down', 'b'), event('proxmox-late', 'web'), event('proxmox-failed', 'web', { once: true }), event('power-battery', 'UPS', { endedAt: 2 }), event('container-update', 'db', { level: 'info' }), event('container-stopped', 'Secret')];
    expect(problemsOf(events, new Set(['secret']))).toEqual([{ kind: 'event', id: 'vpn-down:Tunnel', name: 'Tunnel', rule: 'vpn-down', critical: true }, { kind: 'event', id: 'proxmox-late:web', name: 'web', rule: 'proxmox-late', critical: false }]);
  });

  it('adds up the free space and finds the hottest processor among the machines that answer', () => {
    expect(freeSpace([nas, { ...nas, id: 'off', state: 'offline' }])).toBeCloseTo(67);
    expect(freeSpace([])).toBeUndefined();
    expect(hottest([nas])).toEqual({ name: 'NAS', value: 84 });
  });

  it('keeps the chosen order, new items last', () => {
    const items = overviewItems({ itemOrder: ['ports', 'nope', 'machines'], items: ['ports'] });
    expect(items.slice(0, 3).map(item => item.id)).toEqual(['ports', 'machines', 'services']);
    expect(items.filter(item => item.shown).map(item => item.id)).toEqual(['ports']);
    expect(overviewItems({}).filter(item => item.shown)).toHaveLength(5);
  });
});
