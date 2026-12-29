import { guestStopWanted } from '@/lib/notifications/wanted';
import type { IntegrationInstance } from '@/lib/types';
import type { ProxmoxBackup, ProxmoxBackups, ProxmoxGuest, ProxmoxAction, ProxmoxGuestBackup, ProxmoxGuestDetail, ProxmoxGuestSaves, ProxmoxGuestTasks, ProxmoxDisk, ProxmoxNode, ProxmoxNodeDetail, ProxmoxStorage, ProxmoxSummary, ProxmoxTask, ProxmoxTaskLog } from '@/lib/widgetData/contracts';
import { array, object, serviceIdentity, string, ServiceError } from '@/lib/widgetData/services';
import { isDemoMode } from '@/lib/demoMode';
import type { KitDetailOptions, KitServer } from '../kitServer';
import { isNodeTarget } from '@/lib/terminal/machines';
import { isRefused, proxmoxBase, proxmoxRequest } from './api';
import { isProtected, PROXMOX_ACTIONS, reaches } from './rights';
import { demoProxmox, demoProxmoxAction, demoProxmoxDetail } from './demo';

/**
 * Proxmox VE for the widgets (API viewer of PVE 9, checked 2026-12-24):
 * `GET /cluster/resources` answers every node, guest and storage the token may
 * see in one request; `/cluster/status` names the cluster (Sys.Audit on `/`);
 * `/cluster/tasks` lists the latest tasks. Backups: each storage holding them
 * (`/nodes/{node}/storage/{storage}/content?content=backup`, Datastore.Audit),
 * the jobs (`/cluster/backup`) and the guests in none of them
 * (`/cluster/backup-info/not-backed-up`), both Sys.Audit on `/`. Actions:
 * `POST /nodes/{node}/{qemu|lxc}/{vmid}/status/{start|shutdown|reboot|stop}`
 * (VM.PowerMgmt), `POST …/snapshot` and `…/snapshot/{name}/rollback` (VM.Snapshot), `POST /nodes/{node}/vzdump`
 * (VM.Backup, Datastore.AllocateSpace), only for a guest it listed and as far as the connection allows (`rights.ts`). One guest's own tasks:
 * `/nodes/{node}/tasks?vmid=…` and `/tasks/{upid}/log` (Sys.Audit on the node). One server: `/nodes/{node}/status`,
 * `/disks/list` (its physical disks, with SMART) and `/apt/update` (packages waiting; Sys.Modify before PVE 9). What
 * a token may not read is left out, never an error, except when it sees nothing at all.
 */
export const BACKUPS_WIDGET = 'proxmox-backups';
const DAY = 86_400_000;

const amount = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined);
const positive = (value: unknown): number | undefined => amount(value) || undefined;
const percent = (share: unknown): number | undefined => { const value = amount(share); return value === undefined ? undefined : Math.min(100, Math.round(value * 1000) / 10); };
const seconds = (value: unknown): number | undefined => { const time = positive(value); return time ? time * 1000 : undefined; };
/** Proxmox writes true as 1, or as a boolean. */
const yes = (value: unknown) => value === 1 || value === true || value === '1';
const plain = <T extends object>(value: T): T => { for (const key of Object.keys(value) as (keyof T)[]) if (value[key] === undefined) delete value[key]; return value; };

export function toGuest(raw: unknown): ProxmoxGuest | undefined {
  const item = object(raw), type = string(item.type), vmid = amount(item.vmid), node = string(item.node);
  if ((type !== 'qemu' && type !== 'lxc') || !vmid || !node || yes(item.template)) return undefined;
  const status = string(item.status);
  const state: ProxmoxGuest['state'] = status === 'running' ? 'running' : status === 'stopped' ? 'stopped' : /^(paused|suspended|prelaunch)$/.test(status) ? 'paused' : 'unknown';
  const live = state === 'running';
  const lxc = type === 'lxc', disk = lxc ? positive(item.disk) : undefined;
  const ha = string(item.hastate);
  return plain<ProxmoxGuest>({
    id: `${type}.${vmid}`, vmid, kind: lxc ? 'lxc' : 'vm', name: string(item.name).slice(0, 120) || `${lxc ? 'CT' : 'VM'} ${vmid}`, node, state,
    cpuPercent: live ? percent(item.cpu) : undefined, cores: positive(item.maxcpu),
    memoryBytes: live ? positive(item.mem) : undefined, memoryTotal: positive(item.maxmem),
    diskBytes: disk, diskTotal: positive(item.maxdisk),
    uptimeSeconds: live ? positive(item.uptime) : undefined,
    tags: string(item.tags).split(/[;, ]+/).filter(Boolean).slice(0, 12),
    pool: string(item.pool) || undefined, lock: string(item.lock) || undefined, ha: ha && ha !== 'unmanaged' && ha !== 'ignored' ? true : undefined,
  });
}

function toNode(raw: unknown, guests: readonly ProxmoxGuest[]): ProxmoxNode | undefined {
  const item = object(raw), id = string(item.node);
  if (item.type !== 'node' || !id) return undefined;
  const online = string(item.status) === 'online', own = guests.filter(guest => guest.node === id);
  return plain<ProxmoxNode>({
    id, online, cores: positive(item.maxcpu), memoryTotal: positive(item.maxmem), diskTotal: positive(item.maxdisk),
    cpuPercent: online ? percent(item.cpu) : undefined, memoryBytes: online ? positive(item.mem) : undefined, diskBytes: online ? positive(item.disk) : undefined,
    uptimeSeconds: online ? positive(item.uptime) : undefined,
    running: own.filter(guest => guest.state === 'running').length, total: own.length,
  });
}

/** A storage shared by the nodes is listed once per node by Proxmox, and once here. */
export function toStorages(resources: readonly unknown[]): { storage: ProxmoxStorage; node: string; backups: boolean }[] {
  const seen = new Map<string, { storage: ProxmoxStorage; node: string; backups: boolean }>();
  for (const raw of resources) {
    const item = object(raw), name = string(item.storage), node = string(item.node);
    if (item.type !== 'storage' || !name || !node) continue;
    const shared = yes(item.shared), id = shared ? name : `${node}/${name}`, online = string(item.status) === 'available';
    if (seen.has(id) && (seen.get(id)!.storage.online || !online)) continue;
    seen.set(id, {
      node, backups: string(item.content).split(',').includes('backup'),
      storage: plain<ProxmoxStorage>({ id, name, node: shared ? undefined : node, shared, kind: string(item.plugintype), online, usedBytes: online ? amount(item.disk) : undefined, totalBytes: positive(item.maxdisk) }),
    });
  }
  return [...seen.values()];
}

export function toTask(raw: unknown, names: ReadonlyMap<number, string>): ProxmoxTask | undefined {
  const item = object(raw), id = string(item.upid), startedAt = seconds(item.starttime);
  if (!id || !startedAt) return undefined;
  const status = string(item.status).trim(), endedAt = seconds(item.endtime);
  const vmid = /^\d{1,9}$/.test(string(item.id)) ? Number(item.id) : undefined;
  return plain<ProxmoxTask>({
    id, type: string(item.type), node: string(item.node), vmid, guest: vmid === undefined ? undefined : names.get(vmid), startedAt, endedAt,
    state: !endedAt && (!status || status === 'running') ? 'running' : status === 'OK' ? 'ok' : /^WARNINGS/i.test(status) ? 'warning' : 'error',
    message: status && status !== 'OK' && status !== 'running' ? status.slice(0, 200) : undefined,
  });
}

// ---------- Actions ----------

interface Pending { action: ProxmoxAction; task: string; at: number; failure?: string }
/** Per connection: what was asked from NasDash and is not done yet, or failed a moment ago. */
const pending = new Map<string, Map<string, Pending>>();
interface Known { at: number; nodes: ReadonlySet<string>; guests: Map<string, KnownGuest>; storages: ReturnType<typeof toStorages> }
/** What each connection listed last: nothing else is ever acted on or read. */
const known = new Map<string, Known>();
const PENDING_MS = 3 * 60_000, FAILURE_MS = 30_000;

const waiting = (instance: IntegrationInstance) => {
  const list = pending.get(instance.id);
  for (const [id, item] of list ?? []) if (Date.now() - item.at > (item.failure ? FAILURE_MS : PENDING_MS)) list!.delete(id);
  return list;
};

/** An action is over when its task is: done, or failed with Proxmox's own words. */
function settle(instance: IntegrationInstance, tasks: readonly ProxmoxTask[]) {
  const list = waiting(instance);
  for (const [id, item] of list ?? []) {
    const task = item.failure ? undefined : tasks.find(candidate => candidate.id === item.task);
    if (!task || task.state === 'running') continue;
    if (task.state === 'error') { item.failure = task.message ?? 'error'; item.at = Date.now(); }
    else list!.delete(id);
    // What it saved shows at once.
    if (item.action === 'backup') backupCache.delete(serviceIdentity(instance));
  }
}

/** Snapshots NasDash takes are named after their moment, as Proxmox allows (`nasdash-20261227-1612`). */
const snapshotName = (now = new Date()) => `nasdash-${[now.getFullYear(), now.getMonth() + 1, now.getDate()].map(part => String(part).padStart(2, '0')).join('')}-${[now.getHours(), now.getMinutes(), now.getSeconds()].map(part => String(part).padStart(2, '0')).join('')}`;
const SNAPSHOT = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;
const backupStorages = (list: Known, node: string) => list.storages.filter(item => item.backups && item.storage.online && (item.storage.shared || item.node === node));

/** The request of an action; `detail` is the snapshot, or the storage. */
async function request(instance: IntegrationInstance, list: Known, guest: KnownGuest, action: ProxmoxAction, detail: string) {
  switch (action) {
    case 'snapshot':
      return proxmoxRequest(instance, `${guest.path}/snapshot`, 'POST', { snapname: snapshotName(), description: 'NasDash' });
    case 'rollback':
    case 'forget': {
      // Only one Proxmox lists now, on this very guest.
      const saved = array(await proxmoxRequest(instance, `${guest.path}/snapshot`)).map(item => string(object(item).name));
      if (!SNAPSHOT.test(detail) || detail === 'current' || !saved.includes(detail)) throw new ServiceError('widgets.error.notFound', 404);
      const path = `${guest.path}/snapshot/${encodeURIComponent(detail)}`;
      if (action === 'forget') return proxmoxRequest(instance, path, 'DELETE');
      return proxmoxRequest(instance, `${path}/rollback`, 'POST', guest.state === 'running' ? { start: '1' } : {});
    }
    case 'backup': {
      const storage = backupStorages(list, guest.node).find(item => item.storage.name === detail)?.storage;
      if (!storage) throw new ServiceError('widgets.error.notFound', 404);
      // `remove=0`: a backup asked from here never makes Proxmox prune the older ones.
      return proxmoxRequest(instance, `/nodes/${encodeURIComponent(guest.node)}/vzdump`, 'POST', { vmid: String(guest.vmid), storage: storage.name, mode: 'snapshot', remove: '0', 'notes-template': '{{guestname}} - NasDash', ...(storage.kind === 'pbs' ? {} : { compress: 'zstd' }) });
    }
    default:
      return proxmoxRequest(instance, `${guest.path}/status/${action}`, 'POST');
  }
}

/** `target`: the guest (`lxc.101`), then what the action is about (`lxc.101:nasdash-20261227-1612`). */
async function act(instance: IntegrationInstance, target: string | undefined, action: ProxmoxAction) {
  const [id, detail = ''] = (target ?? '').split(':'), list = known.get(instance.id), guest = list?.guests.get(id), rule = PROXMOX_ACTIONS[action];
  if (!reaches(instance.settings, rule.level)) throw new ServiceError('widgets.proxmox.error.level', 403);
  if (!list || !guest) throw new ServiceError('widgets.error.notFound', 404);
  if (rule.risky && isProtected(instance.settings, id)) throw new ServiceError('widgets.proxmox.error.protected', 403);
  const already = waiting(instance)?.get(id);
  if (guest.lock || (already && !already.failure)) throw new ServiceError('widgets.proxmox.error.busy', 409);
  const asked = pending.get(instance.id) ?? new Map<string, Pending>();
  pending.set(instance.id, asked);
  // Held at once: a second press, or another administrator, finds it busy.
  const entry: Pending = { action, task: '', at: Date.now() };
  asked.set(id, entry);
  try { entry.task = string(await request(instance, list, guest, action, detail)); }
  catch (error) {
    asked.delete(id);
    throw isRefused(error) ? new ServiceError(rule.level === 'power' ? 'widgets.proxmox.error.power' : 'widgets.proxmox.error.save', 502) : error;
  }
}

// ---------- Reading ----------

const optional = async <T>(reading: Promise<T>): Promise<T | undefined> => { try { return await reading; } catch { return undefined; } };

async function resourcesOf(instance: IntegrationInstance): Promise<unknown[]> {
  const resources = await proxmoxRequest(instance, '/cluster/resources');
  if (!Array.isArray(resources)) throw new ServiceError('widgets.error.parse');
  // A token without any permission is answered an empty list, not an error.
  if (!resources.some(item => ['node', 'qemu', 'lxc'].includes(string(object(item).type)))) throw new ServiceError('widgets.proxmox.error.nothing', 502);
  return resources;
}

async function readBackups(instance: IntegrationInstance, guests: readonly ProxmoxGuest[], storages: ReturnType<typeof toStorages>, names: ReadonlyMap<number, string>, nodes: readonly ProxmoxNode[]): Promise<ProxmoxBackups> {
  const holders = storages.filter(item => item.backups);
  const since = Math.floor((Date.now() - 7 * DAY) / 1000);
  const [contents, jobs, unscheduled, failed] = await Promise.all([
    Promise.all(holders.map(({ storage, node }) => (storage.online
      ? optional(proxmoxRequest(instance, `/nodes/${encodeURIComponent(node)}/storage/${encodeURIComponent(storage.name)}/content?content=backup`))
      : undefined))),
    optional(proxmoxRequest(instance, '/cluster/backup')),
    optional(proxmoxRequest(instance, '/cluster/backup-info/not-backed-up')),
    Promise.all(nodes.filter(node => node.online).map(node => optional(proxmoxRequest(instance, `/nodes/${encodeURIComponent(node.id)}/tasks?typefilter=vzdump&errors=1&limit=20&since=${since}`)))),
  ]);
  const byGuest = new Map<number, ProxmoxBackup>(guests.map(guest => [guest.vmid, { vmid: guest.vmid, kind: guest.kind, name: guest.name, count: 0 }]));
  contents.forEach((content, index) => {
    for (const raw of array(content)) {
      const item = object(raw), backup = byGuest.get(Number(item.vmid)), at = seconds(item.ctime);
      if (!backup || !at) continue;
      backup.count += 1;
      if (backup.lastAt !== undefined && backup.lastAt >= at) continue;
      const check = string(object(item.verification).state);
      Object.assign(backup, { lastAt: at, sizeBytes: positive(item.size), storage: holders[index].storage.name, verified: check === 'ok' ? true : check === 'failed' ? false : undefined });
    }
  });
  const enabled = Array.isArray(jobs) ? jobs.map(object).filter(job => job.enabled === undefined || yes(job.enabled)) : undefined;
  // Proxmox saves nothing by itself here: being in no job says nothing of a machine.
  if (Array.isArray(unscheduled) && enabled?.length !== 0) {
    const out = new Set(unscheduled.map(item => Number(object(item).vmid)));
    for (const backup of byGuest.values()) backup.scheduled = !out.has(backup.vmid);
  }
  const next = (enabled ?? []).map(job => seconds(job['next-run'])).filter((at): at is number => !!at);
  return plain<ProxmoxBackups>({
    guests: [...byGuest.values()].map(plain),
    nextAt: next.length ? Math.min(...next) : undefined,
    jobs: enabled?.length,
    // The own disk of a node that is off only ever held that node's backups: it hides nothing of the others.
    unreadable: holders.filter(({ storage }, index) => !Array.isArray(contents[index]) && (storage.online || storage.shared)).map(item => item.storage.name),
    failures: failed.flatMap(array).map(item => toTask(item, names)).filter((task): task is ProxmoxTask => !!task && task.state === 'error').sort((a, b) => b.startedAt - a.startedAt).slice(0, 5),
  });
}

/** Backups change once a day: kept apart, so the rest stays fresh. */
const backupCache = new Map<string, { at: number; reading: Promise<ProxmoxBackups> }>();
const BACKUP_MS = 5 * 60_000;

export async function collectProxmox(instance: IntegrationInstance, widget?: string): Promise<ProxmoxSummary> {
  const [resources, status, latest] = await Promise.all([
    resourcesOf(instance),
    optional(proxmoxRequest(instance, '/cluster/status')),
    optional(proxmoxRequest(instance, '/cluster/tasks')),
  ]);
  const guests = resources.map(toGuest).filter((guest): guest is ProxmoxGuest => !!guest).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.vmid - b.vmid);
  const nodes = resources.map(item => toNode(item, guests)).filter((node): node is ProxmoxNode => !!node).sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  const storages = toStorages(resources);
  const names = new Map(guests.map(guest => [guest.vmid, guest.name]));
  const tasks = array(latest).map(item => toTask(item, names)).filter((task): task is ProxmoxTask => !!task).sort((a, b) => b.startedAt - a.startedAt);
  known.set(instance.id, { at: Date.now(), storages, nodes: new Set(nodes.map(node => node.id)), guests: new Map(guests.map(guest => [guest.id, { ...guest, path: `/nodes/${encodeURIComponent(guest.node)}/${guest.kind === 'lxc' ? 'lxc' : 'qemu'}/${guest.vmid}` }])) });
  const addresses = new Map(array(status).map(object).filter(item => item.type === 'node' && string(item.ip)).map(item => [string(item.name), string(item.ip)]));
  for (const node of nodes) if (addresses.has(node.id)) node.address = addresses.get(node.id);
  settle(instance, tasks);
  const cluster = array(status).map(object).find(item => item.type === 'cluster');
  let backups: ProxmoxBackups | undefined;
  if (widget === BACKUPS_WIDGET) {
    const key = serviceIdentity(instance), cached = backupCache.get(key);
    if (!cached || Date.now() - cached.at > BACKUP_MS) {
      const reading = readBackups(instance, guests, storages, names, nodes);
      backupCache.set(key, { at: Date.now(), reading });
      reading.catch(() => backupCache.delete(key));
      while (backupCache.size > 50) backupCache.delete(backupCache.keys().next().value!);
    }
    backups = await backupCache.get(key)!.reading;
  }
  return {
    provider: 'proxmox', name: instance.name,
    ...(cluster ? { cluster: { name: string(cluster.name), quorate: yes(cluster.quorate) } } : {}),
    nodes, guests, storages: storages.map(item => item.storage), tasks: tasks.slice(0, 20),
    ...(backups ? { backups } : {}), fetchedAt: Date.now(),
  };
}

/** One guest as Proxmox lists it now (which server it is on, above all): read again when the last list is not fresh. */
export async function proxmoxGuest(instance: IntegrationInstance, target: string): Promise<ProxmoxGuest | undefined> {
  if (Date.now() - (known.get(instance.id)?.at ?? 0) > 30_000) await collectProxmox(instance);
  return known.get(instance.id)?.guests.get(target);
}

/** The actions in progress, on every answer; and Proxmox's addresses, for administrators only (the demo's are invented). */
export function decorateProxmox(instance: IntegrationInstance, summary: ProxmoxSummary, admin = false): ProxmoxSummary {
  const list = waiting(instance);
  return {
    ...summary,
    nodes: admin || isDemoMode() ? summary.nodes : summary.nodes.map(node => { const { address, ...rest } = node; void address; return rest; }),
    ...(admin && instance.settings.ip ? { link: proxmoxBase(instance) } : {}),
    guests: list?.size ? summary.guests.map(guest => { const item = list.get(guest.id); return item ? { ...guest, ...(item.failure ? { failure: item.failure } : { pending: item.action }) } : guest; }) : summary.guests,
  };
}

type KnownGuest = ProxmoxGuest & { path: string };
const TASK_LINES = 1000;

/** What Proxmox itself did with a guest (start, backup, snapshot…), then what one of these tasks wrote. */
async function guestTasks(instance: IntegrationInstance, guest: KnownGuest, vmid: number): Promise<ProxmoxTask[]> {
  // `source=all`: the task running now, too.
  const tasks = await proxmoxRequest(instance, `/nodes/${encodeURIComponent(guest.node)}/tasks?vmid=${vmid}&limit=50&source=all`);
  return array(tasks).map(item => toTask(item, new Map())).filter((task): task is ProxmoxTask => !!task).sort((a, b) => b.startedAt - a.startedAt);
}

/** What a guest can go back to, and what the token may do about it; its backups only when asked (`saves`). */
async function guestSaves(instance: IntegrationInstance, guest: KnownGuest, part: 'snapshots' | 'saves'): Promise<ProxmoxGuestSaves> {
  const holders = part === 'saves' ? backupStorages(known.get(instance.id)!, guest.node) : [], vm = `/vms/${guest.vmid}`;
  const [snapshots, feature, rights, contents, spaces] = await Promise.all([
    proxmoxRequest(instance, `${guest.path}/snapshot`),
    optional(proxmoxRequest(instance, `${guest.path}/feature?feature=snapshot`)),
    optional(proxmoxRequest(instance, `/access/permissions?path=${encodeURIComponent(vm)}`)),
    Promise.all(holders.map(({ storage }) => optional(proxmoxRequest(instance, `/nodes/${encodeURIComponent(guest.node)}/storage/${encodeURIComponent(storage.name)}/content?content=backup&vmid=${guest.vmid}`)))),
    Promise.all(holders.map(({ storage }) => optional(proxmoxRequest(instance, `/access/permissions?path=${encodeURIComponent(`/storage/${storage.name}`)}`)))),
  ]);
  const own = rights === undefined ? undefined : object(object(rights)[vm]);
  // Proxmox answers only what is granted: 1, or 0 when it does not pass on to what is below.
  const has = (granted: Record<string, unknown>, name: string) => granted[name] !== undefined;
  const writable = holders.map(({ storage }, index) => spaces[index] === undefined || has(object(object(spaces[index])[`/storage/${storage.name}`]), 'Datastore.AllocateSpace'));
  const backups = contents.flatMap((content, index) => array(content).map(raw => {
    const item = object(raw), at = seconds(item.ctime), check = string(object(item.verification).state);
    return at && Number(item.vmid) === guest.vmid ? plain<ProxmoxGuestSaves['backups'][number]>({ id: string(item.volid), at, storage: holders[index].storage.name, sizeBytes: positive(item.size), verified: check === 'ok' ? true : check === 'failed' ? false : undefined, kept: yes(item.protected) || undefined }) : undefined;
  })).filter((item): item is ProxmoxGuestSaves['backups'][number] => !!item).sort((a, b) => b.at - a.at);
  const usual = backups[0]?.storage;
  return plain<ProxmoxGuestSaves>({
    snapshots: array(snapshots).map(object).filter(item => string(item.name) && item.name !== 'current').map(item => plain({ name: string(item.name), at: seconds(item.snaptime), note: string(item.description).trim() || undefined, memory: yes(item.vmstate) || undefined })).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)),
    snapshotable: feature === undefined ? undefined : yes(object(feature).hasFeature),
    backups,
    storages: holders.filter((_, index) => writable[index]).map(item => item.storage.name).sort((a, b) => Number(b === usual) - Number(a === usual)),
    closed: (holders.length > 0 && !writable.includes(true)) || undefined,
    token: own && { snapshot: has(own, 'VM.Snapshot'), backup: has(own, 'VM.Backup'), restore: has(own, 'VM.Snapshot') || has(own, 'VM.Snapshot.Rollback') },
  });
}

async function guestPart(instance: IntegrationInstance, guest: KnownGuest, target: string, part: string, admin: boolean): Promise<ProxmoxGuestTasks | ProxmoxTaskLog | ProxmoxGuestBackup | ProxmoxGuestSaves> {
  const vmid = Number(target.slice(target.indexOf('.') + 1));
  if (part === 'backup') return { backup: (await collectProxmox(instance, BACKUPS_WIDGET)).backups?.guests.find(backup => backup.vmid === vmid) };
  if (!admin) throw new ServiceError('widgets.error.unauthorized', 403);
  if (part === 'saves' || part === 'snapshots') return guestSaves(instance, guest, part);
  const tasks = await guestTasks(instance, guest, vmid);
  if (part === 'tasks') return { tasks };
  // Only a task of this guest, on its node.
  if (!tasks.some(task => task.id === part)) throw new ServiceError('widgets.error.notFound', 404);
  const path = `/nodes/${encodeURIComponent(guest.node)}/tasks/${encodeURIComponent(part)}/log`;
  const lines = await proxmoxRequest(instance, `${path}?limit=${TASK_LINES}`);
  return { lines: array(lines).map(line => string(object(line).t).slice(0, 2000)) };
}

export async function proxmoxGuestDetail(instance: IntegrationInstance, target: string, options: KitDetailOptions): Promise<ProxmoxGuestDetail | ProxmoxGuestTasks | ProxmoxTaskLog | ProxmoxGuestBackup | ProxmoxGuestSaves | ProxmoxNodeDetail> {
  if (isNodeTarget(target)) return nodeDetail(instance, target, options);
  const guest = known.get(instance.id)?.guests.get(target);
  if (!guest) throw new ServiceError('widgets.error.notFound', 404);
  if (options.part) return guestPart(instance, guest, target, options.part, options.admin);
  const lxc = target.startsWith('lxc.');
  const [traffic, config, network, snapshots] = await Promise.all([
    optional(proxmoxRequest(instance, `${guest.path}/rrddata?timeframe=hour&cf=AVERAGE`)),
    optional(proxmoxRequest(instance, `${guest.path}/config`)),
    // Its addresses: the container's own interfaces, or what the guest agent of a virtual machine says.
    options.admin ? optional(proxmoxRequest(instance, lxc ? `${guest.path}/interfaces` : `${guest.path}/agent/network-get-interfaces`)) : undefined,
    optional(proxmoxRequest(instance, `${guest.path}/snapshot`)),
  ]);
  const settings = object(config);
  // A point without traffic (the machine was off) is left out; the latest may still be empty.
  const latest = array(traffic).map(object).filter(point => amount(point.netin) !== undefined).at(-1);
  return plain<ProxmoxGuestDetail>({
    id: target,
    received: latest && amount(latest.netin),
    sent: latest && amount(latest.netout),
    addresses: guestAddresses(network, lxc),
    os: string(settings.ostype) || undefined,
    notes: options.admin ? string(settings.description).trim() || undefined : undefined,
    onBoot: config === undefined ? undefined : yes(settings.onboot),
    // Proxmox lists the present state as a snapshot called "current".
    snapshots: Array.isArray(snapshots) ? snapshots.filter(item => string(object(item).name) !== 'current').length : undefined,
    agent: lxc || config === undefined ? undefined : /^1|(?:^|,)enabled=1/.test(String(settings.agent ?? '')),
    link: options.admin ? `${proxmoxBase(instance)}/#v1:0:=${encodeURIComponent(`${lxc ? 'lxc' : 'qemu'}/${target.slice(target.indexOf('.') + 1)}`)}:4` : undefined,
  });
}

const DISKS: Record<string, ProxmoxDisk['kind']> = { ssd: 'ssd', nvme: 'nvme', hdd: 'hdd' };
export function toDisk(raw: unknown): ProxmoxDisk | undefined {
  const item = object(raw), id = string(item.devpath), health = string(item.health).toUpperCase();
  if (!id) return undefined;
  // Proxmox answers the life left (100: new), or "N/A".
  const left = amount(item.wearout);
  return plain<ProxmoxDisk>({
    id, name: [string(item.vendor), string(item.model)].map(part => part.trim()).filter(part => part && part.toUpperCase() !== 'ATA' && part !== 'unknown').join(' ').replace(/_/g, ' ') || id.replace('/dev/', ''),
    kind: DISKS[string(item.type)] ?? 'other', sizeBytes: positive(item.size),
    healthy: health === 'PASSED' || health === 'OK' ? true : !health || health === 'UNKNOWN' ? undefined : false,
    wornPercent: left === undefined ? undefined : Math.max(0, 100 - left),
  });
}

async function nodeDetail(instance: IntegrationInstance, target: string, { admin }: KitDetailOptions): Promise<ProxmoxNodeDetail> {
  const id = target.slice(target.indexOf('.') + 1);
  if (!admin) throw new ServiceError('widgets.error.unauthorized', 403);
  if (!known.get(instance.id)?.nodes.has(id)) throw new ServiceError('widgets.error.notFound', 404);
  const path = `/nodes/${encodeURIComponent(id)}`;
  const [status, disks, updates] = await Promise.all([
    optional(proxmoxRequest(instance, `${path}/status`)),
    optional(proxmoxRequest(instance, `${path}/disks/list`)),
    optional(proxmoxRequest(instance, `${path}/apt/update`)),
  ]);
  const about = object(status);
  return plain<ProxmoxNodeDetail>({
    id,
    // "pve-manager/9.1.2/9d436f37a0ac4172"
    version: string(about.pveversion).split('/')[1] || undefined,
    kernel: string(object(about['current-kernel']).release) || undefined,
    processor: string(object(about.cpuinfo).model).replace(/\((?:R|TM)\)|\s+(?:CPU|\d+-Core Processor|Processor)\b|\s*@.*$/g, '').trim() || undefined,
    updates: Array.isArray(updates) ? updates.length : undefined,
    disks: array(disks).map(toDisk).filter((disk): disk is ProxmoxDisk => !!disk),
  });
}

export function guestAddresses(answer: unknown, lxc: boolean): string[] {
  const list = lxc
    ? array(answer).map(object).filter(item => item.name !== 'lo').map(item => string(item.inet))
    : array(object(answer).result).map(object).filter(item => item.name !== 'lo' && !/^(?:docker|br-|veth|virbr|cni|flannel)/.test(string(item.name))).flatMap(item => array(item['ip-addresses']).map(object).filter(address => address['ip-address-type'] === 'ipv4').map(address => string(address['ip-address'])));
  // Docker's own bridges say nothing about where the guest is reached.
  return [...new Set(list.map(address => address.split('/')[0]).filter(address => address && !address.startsWith('127.') && !address.startsWith('172.17.')))].slice(0, 4);
}

const actionOf = (action: ProxmoxAction) => ({
  run: async (instance: IntegrationInstance, target?: string) => {
    await act(instance, target, action);
    // Asked for: nobody is told that it stopped.
    if (target && (action === 'shutdown' || action === 'stop')) guestStopWanted.add(`${instance.id}:${target}`);
  },
  demo: (_instance: IntegrationInstance, target?: string) => demoProxmoxAction(target, action),
});

export const proxmoxKit: KitServer<ProxmoxSummary> = {
  ttlMs: 10_000,
  // While an action runs, every few seconds are read afresh.
  revision: instance => ([...waiting(instance)?.values() ?? []].some(item => !item.failure) ? Math.floor(Date.now() / 3000) : 0),
  reading: widget => (widget === BACKUPS_WIDGET ? BACKUPS_WIDGET : ''),
  collect: collectProxmox,
  test: async instance => { await resourcesOf(instance); },
  demo: demoProxmox,
  decorate: decorateProxmox,
  detail: proxmoxGuestDetail,
  demoDetail: demoProxmoxDetail,
  actions: Object.fromEntries((Object.keys(PROXMOX_ACTIONS) as ProxmoxAction[]).map(action => [action, actionOf(action)])),
};
