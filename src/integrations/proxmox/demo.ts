import { demoGuestActions } from '@/lib/demoSession';
import type { IntegrationInstance } from '@/lib/types';
import type { ProxmoxAction, ProxmoxGuest, ProxmoxGuestAction, ProxmoxGuestBackup, ProxmoxGuestSaves, ProxmoxGuestDetail, ProxmoxGuestTasks, ProxmoxNodeDetail, ProxmoxSummary, ProxmoxTask, ProxmoxTaskLog } from '@/lib/widgetData/contracts';
import type { KitDetailOptions } from '../kitServer';

/**
 * The public demo: a fictional cluster of two nodes, and a second Proxmox of a
 * single one, elsewhere, which saves nothing by itself. Nothing here is asked
 * to a real server.
 */
const GB = 1024 ** 3, TB = 1024 ** 4, HOUR = 3_600_000;

type Seed = [vmid: number, kind: 'vm' | 'lxc', name: string, node: string, cores: number, memory: number, cpu: number, memoryShare: number, disk: number, days: number, tags: string];
const GUESTS: Seed[] = [
  [100, 'vm', 'home-assistant', 'orion', 2, 4, 6, 58, 32, 41, 'maison'],
  [101, 'lxc', 'nginx-proxy', 'orion', 1, 0.5, 2, 34, 8, 41, 'réseau'],
  [102, 'lxc', 'jellyfin', 'orion', 6, 6, 38, 61, 24, 17, 'médias'],
  [103, 'lxc', 'grafana', 'orion', 2, 2, 7, 44, 16, 41, 'suivi'],
  [104, 'lxc', 'postgres', 'orion', 4, 8, 12, 72, 60, 41, 'données'],
  [105, 'vm', 'docker-host', 'orion', 8, 16, 27, 81, 120, 41, 'docker'],
  [110, 'vm', 'windows-lab', 'vega', 6, 12, 0, 0, 180, 0, 'labo'],
  [111, 'lxc', 'pihole', 'vega', 1, 0.5, 1, 29, 6, 63, 'réseau'],
  [112, 'lxc', 'backup-relay', 'vega', 2, 2, 4, 22, 40, 63, 'sauvegarde'],
  [113, 'vm', 'dev-box', 'vega', 4, 8, 19, 53, 80, 9, 'labo'],
  [114, 'lxc', 'old-wiki', 'vega', 1, 1, 0, 0, 10, 0, ''],
  [201, 'lxc', 'print-server', 'atlas', 1, 1, 1, 31, 8, 122, ''],
  [202, 'vm', 'accounting', 'atlas', 4, 8, 9, 64, 100, 122, ''],
  [203, 'lxc', 'file-share', 'atlas', 2, 2, 5, 38, 30, 122, ''],
  [204, 'vm', 'staging', 'atlas', 2, 4, 0, 0, 40, 0, ''],
];
const OFFICE = 'atlas';
/** The second connection of the demo. */
const isOffice = (instance: IntegrationInstance) => instance.id === 'proxmox-2';
const wave = (seed: number, minute: number, size: number) => Math.round(Math.sin((minute + seed * 7) / 5) * size + Math.cos((minute + seed * 3) / 11) * size * 0.6);

/** What this visitor asked for: under way for a few seconds, then shown for ten minutes. */
type Asked = { action: ProxmoxGuestAction; at: number };
const SETTLE = 5_000;
/** Snapshots and backups asked by this visitor, apart from what starts and stops: `save:lxc.101:<name or storage>`. */
type Saved = { action: 'snapshot' | 'backup' | 'forget'; at: number; name: string };
const SAVE = 'save:';
const savesOf = (id: string) => [...demoGuestActions<Saved>()].filter(([key]) => key.startsWith(`${SAVE}${id}:`)).map(([, item]) => item);
const isGuest = (id: string) => GUESTS.some(([vmid, kind]) => id === `${kind === 'lxc' ? 'lxc' : 'qemu'}.${vmid}`);

export function demoProxmoxAction(target: string | undefined, asked: ProxmoxAction) {
  const [id, detail = ''] = (target ?? '').split(':');
  if (asked === 'snapshot' || asked === 'backup' || asked === 'forget') {
    const at = Date.now(), name = asked === 'snapshot' ? `nasdash-${at}` : detail;
    if (isGuest(id)) demoGuestActions<Saved>().set(`${SAVE}${id}:${asked === 'backup' ? at : name}`, { action: asked, at, name });
    return;
  }
  // Back to a snapshot: the machine stops, then starts again.
  const action: ProxmoxGuestAction = asked === 'rollback' ? 'reboot' : asked;
  target = id;
  if (target && GUESTS.some(([vmid, kind]) => target === `${kind === 'lxc' ? 'lxc' : 'qemu'}.${vmid}`)) demoGuestActions<Asked>().set(target, { action, at: Date.now() });
}

export function demoProxmox(instance: IntegrationInstance): ProxmoxSummary {
  const now = Date.now(), minute = Math.floor(now / 60_000), asked = new Map([...demoGuestActions<Asked>()].filter(([key]) => !key.startsWith(SAVE)));
  const office = isOffice(instance);
  const guests = GUESTS.filter(guest => (guest[3] === OFFICE) === office).map(([vmid, kind, name, node, cores, memory, cpu, share, disk, days, tags]): ProxmoxGuest => {
    const id = `${kind === 'lxc' ? 'lxc' : 'qemu'}.${vmid}`, chosen = asked.get(id);
    const recent = chosen && now - chosen.at < 600_000 ? chosen : undefined, settled = recent && now - recent.at > SETTLE;
    const running = settled ? recent.action === 'start' || recent.action === 'reboot' : days > 0;
    const load = cpu || 4, used = share || 30;
    return {
      id, vmid, kind, name, node, cores, state: running ? 'running' : 'stopped', memoryTotal: memory * GB, diskTotal: disk * GB, tags: tags ? [tags] : [],
      ...(running ? {
        cpuPercent: Math.max(0.4, load + wave(vmid, minute, load / 6)), memoryBytes: Math.round(memory * GB * Math.min(97, used + wave(vmid, minute, 2)) / 100),
        uptimeSeconds: settled ? Math.round((now - recent.at) / 1000) : days * 86_400 + (minute % 600) * 60,
      } : {}),
      ...(kind === 'lxc' ? { diskBytes: Math.round(disk * GB * (0.3 + (vmid % 5) / 10)) } : {}),
      ...(vmid === 100 ? { ha: true } : {}),
      ...(recent && !settled ? { pending: recent.action } : {}),
      ...(savesOf(id).filter(item => now - item.at < SETTLE).map(item => ({ pending: item.action }))[0] ?? {}),
    };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const node = (id: string, cores: number, cpu: number, memory: number, share: number, disk: number, used: number, days: number) => {
    const own = guests.filter(guest => guest.node === id);
    return { id, online: true, cores, cpuPercent: cpu + wave(cores, minute, 3), memoryTotal: memory * GB, memoryBytes: Math.round(memory * GB * share / 100), diskTotal: disk * GB, diskBytes: used * GB, uptimeSeconds: days * 86_400, running: own.filter(guest => guest.state === 'running').length, total: own.length, address: id === OFFICE ? '192.0.2.21' : id === 'orion' ? '192.0.2.11' : '192.0.2.12' };
  };
  const midnight = new Date(now); midnight.setHours(2, 0, 0, 0);
  const night = midnight.getTime() > now ? midnight.getTime() - 24 * HOUR : midnight.getTime();
  const task = (id: string, type: string, on: string, vmid: number | undefined, startedAt: number, lasts: number, state: ProxmoxTask['state'] = 'ok', message?: string): ProxmoxTask => ({
    id, type, node: on, startedAt, endedAt: startedAt + lasts, state, ...(vmid ? { vmid, guest: GUESTS.find(guest => guest[0] === vmid)?.[2] } : {}), ...(message ? { message } : {}),
  });
  const failure = task('demo-3', 'vzdump', 'vega', 113, night - 2 * 24 * HOUR + 1_800_000, 41_000, 'error', 'job errors');
  const actions = [...asked].filter(([id, item]) => now - item.at < 600_000 && guests.some(guest => guest.id === id)).map(([id, item]): ProxmoxTask => {
    const vmid = Number(id.split('.')[1]), guest = GUESTS.find(seed => seed[0] === vmid)!;
    const type = `${guest[1] === 'lxc' ? 'vz' : 'qm'}${item.action}`;
    return now - item.at < SETTLE ? { id: `demo-${id}`, type, node: guest[3], vmid, guest: guest[2], startedAt: item.at, state: 'running' } : task(`demo-${id}`, type, guest[3], vmid, item.at, SETTLE);
  }).reverse();
  if (office) return {
    provider: 'proxmox', name: instance.name, nodes: [node(OFFICE, 8, 9, 32, 41, 100, 38, 122)], guests,
    storages: [{ id: `${OFFICE}/local-zfs`, name: 'local-zfs', node: OFFICE, shared: false, kind: 'zfspool', online: true, usedBytes: 0.35 * TB, totalBytes: 1 * TB }],
    tasks: [...actions, task('demo-6', 'aptupdate', OFFICE, undefined, night + 2 * HOUR, 7_000)],
    backups: { guests: guests.map(guest => ({ vmid: guest.vmid, kind: guest.kind, name: guest.name, count: 0 })), jobs: 0, unreadable: [], failures: [] },
    fetchedAt: now,
  };
  return {
    provider: 'proxmox', name: instance.name, cluster: { name: 'homelab', quorate: true },
    nodes: [node('orion', 16, 22, 64, 67, 100, 31, 41), node('vega', 8, 11, 32, 48, 100, 44, 63)],
    guests,
    storages: [
      { id: 'backup-nas', name: 'backup-nas', shared: true, kind: 'nfs', online: true, usedBytes: 2.9 * TB, totalBytes: 4 * TB },
      { id: 'orion/local-zfs', name: 'local-zfs', node: 'orion', shared: false, kind: 'zfspool', online: true, usedBytes: 0.82 * TB, totalBytes: 1.8 * TB },
      { id: 'vega/local-lvm', name: 'local-lvm', node: 'vega', shared: false, kind: 'lvmthin', online: true, usedBytes: 0.41 * TB, totalBytes: 0.9 * TB },
    ],
    tasks: [
      ...actions,
      task('demo-1', 'vzdump', 'orion', undefined, night, 1_460_000),
      task('demo-2', 'vzdump', 'vega', undefined, night + 1_800_000, 820_000),
      task('demo-4', 'aptupdate', 'orion', undefined, night + 2 * HOUR, 9_000),
      task('demo-5', 'qmsnapshot', 'orion', 105, night - 5 * HOUR, 12_000),
      failure,
    ],
    backups: {
      // One guest nobody thought of, and one whose last backup failed.
      guests: guests.map(guest => ({
        vmid: guest.vmid, kind: guest.kind, name: guest.name, scheduled: guest.vmid !== 114, count: guest.vmid === 114 ? 0 : guest.vmid === 113 ? 4 : 7,
        ...(guest.vmid === 114 ? {} : { storage: 'backup-nas', verified: true, lastAt: guest.vmid === 113 ? night - 3 * 24 * HOUR : night + guest.vmid * 7_000, sizeBytes: Math.round((guest.diskTotal ?? GB) * 0.21) }),
      })),
      nextAt: night + 24 * HOUR, jobs: 2, unreadable: [], failures: [failure],
    },
    fetchedAt: now,
  };
}

/** What a fictional guest went through: this visitor's own actions, its nightly backups and its last start. */
function demoTasks(summary: ProxmoxSummary, guest: ProxmoxGuest): ProxmoxTask[] {
  const backup = summary.backups!.guests.find(item => item.vmid === guest.vmid), prefix = guest.kind === 'lxc' ? 'vz' : 'qm';
  const own = (id: string, type: string, startedAt: number, lasts: number): ProxmoxTask => ({ id: `demo-${guest.vmid}-${id}`, type, node: guest.node, vmid: guest.vmid, startedAt, endedAt: startedAt + lasts, state: 'ok' });
  return [
    ...summary.tasks.filter(task => task.vmid === guest.vmid),
    ...(backup?.lastAt ? Array.from({ length: 5 }, (_, index) => own(`backup-${index}`, 'vzdump', backup.lastAt! - index * 24 * HOUR, 60_000 + guest.vmid * 900)) : []),
    ...(guest.uptimeSeconds && guest.uptimeSeconds > 86_400 ? [own('start', `${prefix}start`, Date.now() - guest.uptimeSeconds * 1000, 3_000)] : []),
  ].sort((a, b) => b.startedAt - a.startedAt);
}

function demoTaskLog(task: ProxmoxTask, guest: ProxmoxGuest): string[] {
  const clock = (after: number) => new Date(task.startedAt + after).toISOString().slice(0, 19).replace('T', ' ');
  if (task.type !== 'vzdump') return [...(task.type.endsWith('snapshot') ? ['snapshot saved'] : []), ...(task.state === 'running' ? [] : ['TASK OK'])];
  const size = Math.round((guest.diskTotal ?? GB) / GB);
  const start = [
    `INFO: starting new backup job: vzdump ${guest.vmid} --storage backup-nas --mode snapshot --compress zstd`,
    `INFO: Starting Backup of VM ${guest.vmid} (${guest.kind === 'lxc' ? 'lxc' : 'qemu'})`, `INFO: Backup started at ${clock(0)}`,
    'INFO: status = running', 'INFO: backup mode: snapshot', 'INFO: ionice priority: 7',
    `INFO: creating vzdump archive '/mnt/pve/backup-nas/dump/vzdump-${guest.kind === 'lxc' ? 'lxc' : 'qemu'}-${guest.vmid}.zst'`,
  ];
  return task.state === 'error'
    ? [...start, `ERROR: Backup of VM ${guest.vmid} failed - no space left on device`, `INFO: Failed at ${clock(41_000)}`, 'INFO: Backup job finished with errors', 'TASK ERROR: job errors']
    : [...start, ...[12, 37, 64, 88, 100].map(share => `INFO: ${String(share).padStart(3)}% (${Math.round(size * share) / 100} GiB of ${size} GiB)`), `INFO: Finished Backup of VM ${guest.vmid}`, `INFO: Backup finished at ${clock((task.endedAt ?? task.startedAt) - task.startedAt)}`, 'INFO: Backup job finished successfully', 'TASK OK'];
}

const NODES: Record<string, ProxmoxNodeDetail> = {
  orion: {
    id: 'orion', version: '9.1.4', kernel: '6.17.4-2-pve', processor: 'AMD Ryzen 9 7940HS', updates: 12,
    disks: [
      { id: '/dev/nvme0n1', name: 'Samsung SSD 980 PRO', kind: 'nvme', sizeBytes: 1000 * 1000 ** 3, healthy: true, wornPercent: 7 },
      { id: '/dev/nvme1n1', name: 'WD Red SN700', kind: 'nvme', sizeBytes: 1000 * 1000 ** 3, healthy: true, wornPercent: 91 },
    ],
  },
  vega: {
    id: 'vega', version: '9.1.4', kernel: '6.17.4-2-pve', processor: 'Intel N305', updates: 0,
    disks: [
      { id: '/dev/sda', name: 'Crucial MX500', kind: 'ssd', sizeBytes: 500 * 1000 ** 3, healthy: true, wornPercent: 18 },
      { id: '/dev/sdb', name: 'Seagate IronWolf', kind: 'hdd', sizeBytes: 4000 * 1000 ** 3, healthy: true },
    ],
  },
  atlas: {
    id: 'atlas', version: '9.1.4', kernel: '6.17.4-2-pve', processor: 'Intel Core i5-13500', updates: 3,
    disks: [{ id: '/dev/nvme0n1', name: 'Crucial T500', kind: 'nvme', sizeBytes: 1000 * 1000 ** 3, healthy: true, wornPercent: 4 }],
  },
};

function demoSaves(summary: ProxmoxSummary, guest: ProxmoxGuest): ProxmoxGuestSaves {
  const done = savesOf(guest.id).filter(item => Date.now() - item.at > SETTLE), gone = new Set(done.filter(item => item.action === 'forget').map(item => item.name));
  const backup = summary.backups!.guests.find(item => item.vmid === guest.vmid)!;
  const kept = [{ name: 'before-upgrade', at: Date.now() - 9 * 24 * HOUR, note: 'Avant la mise à jour' }, { name: 'base', at: Date.now() - 74 * 24 * HOUR }].slice(0, guest.vmid % 3);
  return {
    snapshots: [...done.filter(item => item.action === 'snapshot').map(item => ({ name: item.name, at: item.at, note: 'NasDash' })), ...kept].filter(item => !gone.has(item.name)).sort((a, b) => b.at - a.at),
    snapshotable: true,
    backups: [
      ...done.filter(item => item.action === 'backup').map(item => ({ id: `demo:${item.at}`, at: item.at, storage: item.name, sizeBytes: backup.sizeBytes ?? GB })),
      ...(backup.lastAt ? Array.from({ length: backup.count }, (_, index) => ({ id: `demo:${guest.vmid}:${index}`, at: backup.lastAt! - index * 24 * HOUR, storage: 'backup-nas', sizeBytes: Math.round((backup.sizeBytes ?? GB) * (1 - index * 0.006)), verified: true, ...(index === backup.count - 1 ? { kept: true } : {}) })) : []),
    ].sort((a, b) => b.at - a.at),
    storages: guest.node === OFFICE ? [] : ['backup-nas'], token: { snapshot: true, backup: true, restore: true },
  };
}

export function demoProxmoxDetail(instance: IntegrationInstance, target: string, { part }: KitDetailOptions): ProxmoxGuestSaves | ProxmoxNodeDetail | ProxmoxGuestDetail | ProxmoxGuestTasks | ProxmoxTaskLog | ProxmoxGuestBackup {
  if (target.startsWith('node.')) return NODES[target.slice(5)] ?? NODES.orion;
  const summary = demoProxmox(instance), guest = summary.guests.find(item => item.id === target) ?? summary.guests[0];
  if (part === 'backup') return { backup: summary.backups!.guests.find(item => item.vmid === guest.vmid) };
  if (part === 'saves' || part === 'snapshots') return demoSaves(summary, guest);
  if (part) {
    const tasks = demoTasks(summary, guest), task = tasks.find(item => item.id === part);
    return part === 'tasks' ? { tasks } : { lines: task ? demoTaskLog(task, guest) : [] };
  }
  const minute = Math.floor(Date.now() / 60_000);
  return {
    id: guest.id,
    ...(guest.state === 'running' ? { received: 40_000 * (guest.vmid % 9 + 1) + wave(guest.vmid, minute * 3, 20_000), sent: 15_000 * (guest.vmid % 7 + 1) + wave(guest.vmid, minute, 9_000) } : {}),
    addresses: [`192.0.2.${guest.vmid}`], os: guest.kind === 'lxc' ? 'debian' : guest.name.includes('windows') ? 'win11' : 'l26', onBoot: guest.state === 'running', snapshots: guest.vmid % 3,
    ...(guest.kind === 'vm' ? { agent: guest.vmid !== 100 } : {}),
  };
}
