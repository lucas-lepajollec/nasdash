import type { ArrAppStatus, DnsSummary, DownloadClientStatus, GameServersSummary, MediaRequestsSummary, ProxmoxNodeDetail, ProxmoxSummary, SyncthingSummary, UptimeSummary, VpnTunnelSummary } from '@/lib/widgetData/contracts';
import type { Reading, Sample } from './engine';

export { guestStopWanted } from './wanted';

/**
 * What the answers of the connected services say for the notifications: pure,
 * one function per kind of service. `watch.ts` reads the services and calls
 * these; a connection that did not answer is in `unread`, never fine.
 */
export interface Answers<T> { answers: { id: string; name: string; answer: T }[]; unread: string[] }

/** The connection's name beside the thing, when several are connected. */
const from = (answers: readonly unknown[], name: string) => (answers.length > 1 ? { detail: name } : {});

/**
 * Servers, machines and storages of Proxmox. `ran`: the machines seen running
 * before (one always off is meant to be); a server that is off says nothing of
 * its machines, and one held by a task (a backup that stops it) is not down.
 */
export function proxmoxStateSamples({ answers, unread }: Answers<ProxmoxSummary>, { percent, ran, wanted }: { percent: number; ran: Readonly<Record<string, readonly string[]>>; wanted: Set<string> }): { samples: Sample[]; ran: Record<string, string[]> } {
  const nodes: Reading[] = [], guests: Reading[] = [], storages: Reading[] = [], lost = [...unread], next: Record<string, string[]> = {};
  for (const { id, name, answer } of answers) {
    nodes.push(...answer.nodes.map(node => ({ subject: `${id}:${node.id}`, name: node.id, active: !node.online, ...from(answers, name) })));
    const off = new Set(answer.nodes.filter(node => !node.online).map(node => node.id)), before = ran[`proxmox:${id}`] ?? [], seen: string[] = [];
    for (const guest of answer.guests) {
      const subject = `${id}:${guest.id}`, running = guest.state === 'running' || guest.state === 'paused';
      if (running) wanted.delete(subject);
      const known = running || before.includes(guest.id);
      if (off.has(guest.node) || guest.state === 'unknown' || guest.lock) { if (known) { seen.push(guest.id); lost.push(subject); } continue; }
      if (!known || wanted.has(subject)) continue;
      seen.push(guest.id);
      guests.push({ subject, name: guest.name, active: !running, ...from(answer.nodes, guest.node) });
    }
    next[`proxmox:${id}`] = seen;
    for (const storage of answer.storages) {
      const subject = `${id}:${storage.id}`;
      if (!storage.online || !storage.totalBytes || storage.usedBytes === undefined) { lost.push(subject); continue; }
      const used = (100 * storage.usedBytes) / storage.totalBytes;
      storages.push({ subject, name: storage.name, active: used >= percent, value: Math.round(used), ...(storage.node ? { detail: storage.node } : {}) });
    }
  }
  return { samples: [{ rule: 'proxmox-node', readings: nodes, unread }, { rule: 'proxmox-guest', readings: guests, unread: lost }, { rule: 'proxmox-storage', readings: storages, unread: lost }], ran: next };
}

/** The physical disks of each server, by what they say of themselves, and its waiting updates. */
export function proxmoxHardwareSamples({ answers, unread }: Answers<readonly { node: string; detail?: ProxmoxNodeDetail }[]>): Sample[] {
  const servers = answers.flatMap(({ id, answer }) => answer.map(server => ({ ...server, subject: `${id}:${server.node}` })));
  const lost = [...unread, ...servers.filter(server => !server.detail).map(server => server.subject)];
  return [
    { rule: 'proxmox-disk', unread: lost, readings: servers.flatMap(({ subject, node, detail }) => (detail?.disks ?? []).filter(disk => disk.healthy !== undefined).map(disk => ({ subject: `${subject}:${disk.id}`, name: node, active: disk.healthy === false, detail: disk.name }))) },
    { rule: 'proxmox-update', unread: lost, readings: servers.flatMap(({ subject, node, detail }) => (detail?.updates === undefined ? [] : [{ subject, name: node, active: detail.updates > 0, value: detail.updates }])) },
  ];
}

/** A tunnel on its way up or down says nothing yet. */
export const vpnSamples = ({ answers, unread }: Answers<VpnTunnelSummary>): Sample[] => [{
  rule: 'vpn-down', unread: [...unread, ...answers.filter(({ answer }) => ['starting', 'stopping', 'unknown'].includes(answer.status)).map(({ id }) => id)],
  readings: answers.filter(({ answer }) => !['starting', 'stopping', 'unknown'].includes(answer.status)).map(({ id, name, answer }) => ({ subject: id, name, active: answer.status !== 'running' })),
}];

/** Blocking that nothing turns on again by itself for a long time; a server that does not say is left alone. */
export const dnsSamples = ({ answers, unread }: Answers<DnsSummary>): Sample[] => [{ rule: 'dns-off', unread, readings: answers.flatMap(({ id, name, answer }) => (answer.blocking === undefined ? [] : [{ subject: id, name, active: !answer.blocking }])) }];

export const monitorSamples = ({ answers, unread }: Answers<UptimeSummary>): Sample[] => {
  const monitors = answers.flatMap(({ id, name, answer }) => answer.groups.flatMap(group => group.monitors.map(monitor => ({ monitor, reading: { subject: `${id}:${monitor.id}`, name: monitor.name, active: monitor.status === 'down', ...from(answers, name) } }))));
  const silent = ({ monitor }: (typeof monitors)[number]) => monitor.status === 'pending' || monitor.status === 'unknown';
  return [{ rule: 'monitor-down', unread: [...unread, ...monitors.filter(silent).map(item => item.reading.subject)], readings: monitors.filter(item => !silent(item)).map(item => item.reading) }];
};

/** What Sonarr and the others report as an error of their own; their warnings (a new version…) stay in the widget. */
export function mediaAppSamples({ answers, unread }: Answers<ArrAppStatus>): Sample[] {
  const lost = [...unread, ...answers.filter(({ answer }) => !answer.online).map(({ id }) => id)], online = answers.filter(({ answer }) => answer.online);
  return [
    { rule: 'media-app', unread: lost, readings: online.map(({ id, name, answer }) => { const error = answer.health.find(item => item.level === 'error'); return { subject: id, name, active: !!error, ...(error?.message ? { detail: error.message } : {}) }; }) },
    { rule: 'indexer-down', unread: lost, readings: online.flatMap(({ id, name, answer }) => (answer.failingIndexers === undefined ? [] : [{ subject: id, name, active: answer.failingIndexers > 0, value: answer.failingIndexers }])) },
  ];
}

/** One word per client, not one per download: a full disk stops them all at once. */
export const downloadSamples = ({ answers, unread }: Answers<DownloadClientStatus>): Sample[] => [{ rule: 'download-failed', unread, readings: answers.map(({ id, name, answer }) => {
  const failed = answer.items.filter(item => item.state === 'error');
  return { subject: id, name, active: failed.length > 0, value: failed.length, ...(failed.length ? { detail: failed[0].name.slice(0, 120) } : {}) };
}) }];

export const requestSamples = ({ answers, unread }: Answers<MediaRequestsSummary>): Sample[] => [{ rule: 'request-waiting', once: true, unread, readings: answers.flatMap(({ id, answer }) => answer.requests.filter(request => request.status === 'pending').map(request => ({ subject: `${id}:${request.id}`, name: request.title, active: true, ...(request.requestedBy ? { detail: request.requestedBy } : {}) }))) }];

/** A server stopped in Crafty was stopped by someone; one asked directly is only known to answer or not. */
export const gameSamples = ({ answers, unread }: Answers<GameServersSummary>): Sample[] => [{ rule: 'game-down', unread, readings: answers.flatMap(({ id, answer }) => answer.servers.map(server => ({ subject: `${id}:${server.id}`, name: server.name, active: server.state === 'crashed' || (answer.provider === 'minecraft' && server.state === 'offline') }))) }];

export const syncSamples = ({ answers, unread }: Answers<SyncthingSummary>): Sample[] => [{ rule: 'sync-failed', unread, readings: answers.flatMap(({ id, name, answer }) => answer.folders.filter(folder => folder.state !== 'paused').map(folder => ({ subject: `${id}:${folder.id}`, name: folder.label, active: folder.state === 'error' || folder.errors > 0, value: folder.errors, ...from(answers, name) }))) }];
