import { describe, expect, it } from 'vitest';
import type { ArrAppStatus, DownloadClientStatus, GameServersSummary, ProxmoxGuest, ProxmoxSummary, SyncthingSummary, UptimeSummary, VpnTunnelSummary } from '@/lib/widgetData/contracts';
import { dnsSamples, downloadSamples, gameSamples, mediaAppSamples, monitorSamples, proxmoxHardwareSamples, proxmoxStateSamples, requestSamples, syncSamples, vpnSamples } from './serviceSamples';

const one = <T>(answer: unknown, id = 'a') => ({ answers: [{ id, name: id.toUpperCase(), answer: answer as T }], unread: [] as string[] });

describe('what the services say for the notifications', () => {
  const guest = (vmid: number, state: ProxmoxGuest['state'], rest: Partial<ProxmoxGuest> = {}) => ({ id: `lxc.${vmid}`, vmid, kind: 'lxc', name: `ct-${vmid}`, node: 'alpha', state, tags: [], ...rest });
  const summary = (guests: object[], more: object = {}) => one<ProxmoxSummary>({ nodes: [{ id: 'alpha', online: true }, { id: 'beta', online: false }], guests, storages: [], ...more });
  const look = (guests: object[], before: string[] = [], wanted = new Set<string>()) => { const { samples, ran } = proxmoxStateSamples(summary(guests), { percent: 90, ran: { 'proxmox:a': before }, wanted }); return { guests: samples[1], ran: ran['proxmox:a'], samples }; };

  it('Proxmox: only a machine seen running can stop, and not while a task holds it or its server is off', () => {
    expect(look([guest(1, 'running'), guest(2, 'stopped')])).toMatchObject({ ran: ['lxc.1'], guests: { readings: [{ subject: 'a:lxc.1', active: false }] } });
    expect(look([guest(1, 'stopped')], ['lxc.1']).guests.readings).toMatchObject([{ name: 'ct-1', active: true, detail: 'alpha' }]);
    const held = look([guest(1, 'stopped', { lock: 'backup' }), guest(3, 'unknown', { node: 'beta' })], ['lxc.1', 'lxc.3']);
    expect(held.guests).toMatchObject({ readings: [], unread: ['a:lxc.1', 'a:lxc.3'] });
    expect(held.ran).toEqual(['lxc.1', 'lxc.3']);
    expect(held.samples[0].readings).toMatchObject([{ name: 'alpha', active: false }, { name: 'beta', active: true }]);
  });

  it('Proxmox: a stop asked from NasDash is not told, until the machine runs again', () => {
    const wanted = new Set(['a:lxc.1']), stopped = look([guest(1, 'stopped')], ['lxc.1'], wanted);
    expect(stopped).toMatchObject({ ran: [], guests: { readings: [] } });
    expect(look([guest(1, 'running')], stopped.ran, wanted).ran).toEqual(['lxc.1']);
    expect(wanted.size).toBe(0);
  });

  it('Proxmox: storages, disks and updates; what cannot be read is neither fine nor wrong', () => {
    const { samples } = proxmoxStateSamples(summary([], { storages: [{ id: 'alpha/local', name: 'local', node: 'alpha', online: true, usedBytes: 95, totalBytes: 100 }, { id: 'nas', name: 'nas', online: false }] }), { percent: 90, ran: {}, wanted: new Set() });
    expect(samples[2]).toMatchObject({ unread: ['a:nas'], readings: [{ subject: 'a:alpha/local', active: true, value: 95, detail: 'alpha' }] });
    const [disks, updates] = proxmoxHardwareSamples(one([{ node: 'alpha', detail: { id: 'alpha', updates: 4, disks: [{ id: 'sda', name: 'Disk A', kind: 'ssd', healthy: false }, { id: 'sdb', name: 'Disk B', kind: 'hdd' }] } }, { node: 'beta' }]));
    expect(disks).toMatchObject({ unread: ['a:beta'], readings: [{ subject: 'a:alpha:sda', name: 'alpha', active: true, detail: 'Disk A' }] });
    expect(updates.readings).toMatchObject([{ active: true, value: 4 }]);
  });

  it('VPN, DNS and monitors', () => {
    expect(vpnSamples(one<VpnTunnelSummary>({ status: 'stopped' }))[0].readings).toMatchObject([{ active: true }]);
    expect(vpnSamples(one<VpnTunnelSummary>({ status: 'starting' }))[0]).toMatchObject({ readings: [], unread: ['a'] });
    expect(dnsSamples(one({ blocking: false }))[0].readings).toMatchObject([{ active: true }]);
    expect(dnsSamples(one({}))[0].readings).toEqual([]);
    expect(monitorSamples(one<UptimeSummary>({ groups: [{ name: 'g', monitors: [{ id: '1', name: 'Web', status: 'down', beats: [] }, { id: '2', name: 'Db', status: 'pending', beats: [] }, { id: '3', name: 'Off', status: 'maintenance', beats: [] }] }] }))[0]).toMatchObject({ unread: ['a:2'], readings: [{ name: 'Web', active: true }, { name: 'Off', active: false }] });
  });

  it('media applications, downloads, requests, games and folders', () => {
    const [apps, indexers] = mediaAppSamples({ unread: [], answers: [{ id: 'p', name: 'Prowlarr', answer: { online: true, health: [{ level: 'warning', message: 'New version' }], failingIndexers: 2 } as unknown as ArrAppStatus }, { id: 's', name: 'Sonarr', answer: { online: true, health: [{ level: 'error', message: 'No download client' }] } as unknown as ArrAppStatus }, { id: 'r', name: 'Radarr', answer: { online: false, health: [] } as unknown as ArrAppStatus }] });
    expect(apps).toMatchObject({ unread: ['r'], readings: [{ name: 'Prowlarr', active: false }, { name: 'Sonarr', active: true, detail: 'No download client' }] });
    expect(indexers.readings).toMatchObject([{ name: 'Prowlarr', active: true, value: 2 }]);
    expect(downloadSamples(one<DownloadClientStatus>({ items: [{ id: '1', name: 'Film', progress: 1, state: 'error' }, { id: '2', name: 'Ok', progress: 1, state: 'downloading' }] }))[0].readings).toMatchObject([{ active: true, value: 1, detail: 'Film' }]);
    expect(requestSamples(one({ requests: [{ id: '1', title: 'Film', kind: 'movie', status: 'pending', requestedBy: 'Sam' }, { id: '2', title: 'Seen', kind: 'movie', status: 'available' }] }))[0]).toMatchObject({ once: true, readings: [{ name: 'Film', detail: 'Sam' }] });
    const servers = [{ id: '1', name: 'Survival', state: 'offline' }, { id: '2', name: 'Creative', state: 'crashed' }];
    expect(gameSamples(one<GameServersSummary>({ provider: 'crafty', servers }))[0].readings.map(item => item.active)).toEqual([false, true]);
    expect(gameSamples(one<GameServersSummary>({ provider: 'minecraft', servers }))[0].readings.map(item => item.active)).toEqual([true, true]);
    expect(syncSamples(one<SyncthingSummary>({ folders: [{ id: 'f', label: 'Photos', state: 'idle', errors: 3 }, { id: 'g', label: 'Docs', state: 'paused', errors: 2 }] }))[0].readings).toMatchObject([{ name: 'Photos', active: true, value: 3 }]);
  });
});
