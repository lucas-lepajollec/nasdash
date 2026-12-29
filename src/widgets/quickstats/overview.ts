import type { DockerContainer, Service } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import { serviceAddress } from '@/lib/serviceAddress';
import type { NotificationEvent, RuleId } from '@/lib/notifications/rules';
import type { DeviceSnapshot } from '../devices/deviceData';

/** Figures read through a widget, wherever it is on the pages: its connection, its choices, and who may see it. */
export const THROUGH_WIDGET = { updates: 'container-updates', downloads: 'media-downloads', guests: 'proxmox-guests', monitors: 'uptime', power: 'ups', requests: 'media-requests', blocked: 'dns' } as const;

/** What the overview can show beside its main figure, in the default order. */
export const OVERVIEW_ITEMS = ['services', 'machines', 'containers', 'storage', 'updates', 'downloads', 'temperature', 'guests', 'monitors', 'power', 'requests', 'blocked', 'latency', 'event', 'categories', 'links', 'ports'] as const;
export type OverviewItem = (typeof OVERVIEW_ITEMS)[number];
/** Shown until chosen otherwise. */
const SHOWN: readonly OverviewItem[] = ['services', 'machines', 'containers', 'storage', 'updates'];
export const OVERVIEW_MAINS = ['state', 'services', 'machines', 'containers', 'storage'] as const;
export type OverviewMain = (typeof OVERVIEW_MAINS)[number];
export const OVERVIEW_DISPLAYS = ['line', 'tiles', 'list'] as const;

/** Every item in the widget's order (new ones last), and whether it is shown. */
export function overviewItems(settings: WidgetSettings): { id: OverviewItem; shown: boolean }[] {
  const saved = Array.isArray(settings.items) ? settings.items.filter((id): id is OverviewItem => OVERVIEW_ITEMS.includes(id as OverviewItem)) : null;
  const order = Array.isArray(settings.itemOrder) ? settings.itemOrder.filter((id): id is OverviewItem => OVERVIEW_ITEMS.includes(id as OverviewItem)) : [];
  const shown = new Set<OverviewItem>(saved ?? SHOWN);
  return [...new Set([...order, ...OVERVIEW_ITEMS])].map(id => ({ id, shown: shown.has(id) }));
}

export type Pings = Record<string, { status: string } | undefined>;

/** The services that have an address: how many answer among those already asked. */
export function serviceHealth(services: readonly Service[], pings: Pings) {
  const asked = services.flatMap(service => {
    const { url } = serviceAddress(service, pings);
    const status = url ? pings[url]?.status : undefined;
    return url && status ? [{ service, url, down: status === 'offline' }] : [];
  });
  return { asked: asked.length, online: asked.filter(entry => !entry.down).length, down: asked.filter(entry => entry.down) };
}

/** Docker says it in the status text: "Up 3 hours (unhealthy)". */
export const isUnhealthy = (container: Pick<DockerContainer, 'state' | 'status'>) => container.state === 'dead' || container.state === 'restarting' || /\(unhealthy\)/i.test(container.status ?? '');

export type Problem =
  | { kind: 'service'; id: string; name: string; url: string }
  | { kind: 'machine' | 'container' | 'docker'; id: string; name: string }
  | { kind: 'disk'; id: string; name: string; disk: string; percent: number }
  | { kind: 'temperature'; id: string; name: string; value: number }
  /** An open problem of the notifications. */
  | { kind: 'event'; id: string; name: string; rule: RuleId; critical: boolean };

/** What the overview finds by itself, live: the notifications would say it a second time. */
export const FOUND_HERE: readonly RuleId[] = ['machine-offline', 'machine-disk', 'machine-temperature', 'service-down', 'docker-down', 'container-unhealthy'];
/** The open problems the notifications know of and the overview does not: a new rule shows here by itself. */
export const problemsOf = (events: readonly NotificationEvent[], hidden: ReadonlySet<string> = new Set()): Problem[] => events
  .filter(event => !event.once && !event.endedAt && event.level !== 'info' && !FOUND_HERE.includes(event.rule) && !hidden.has(event.name.toLowerCase().trim()))
  .map(event => ({ kind: 'event', id: event.key, name: event.name, rule: event.rule, critical: event.level === 'critical' }));

/** The usual danger thresholds of the machine widgets. */
const DISK_FULL = 90, TOO_HOT = 80;

export interface OverviewMachine { id: string; name: string; state: 'online' | 'offline' | 'waiting'; data?: DeviceSnapshot }
export interface OverviewHost { id: string; name: string; containers?: DockerContainer[]; failed: boolean }

/** What needs attention, the most serious first. */
export function overviewProblems({ services, pings, machines, hosts }: { services: readonly Service[]; pings: Pings; machines: readonly OverviewMachine[]; hosts: readonly OverviewHost[] }): Problem[] {
  const online = machines.filter(machine => machine.state === 'online');
  return [
    ...machines.filter(machine => machine.state === 'offline').map(({ id, name }): Problem => ({ kind: 'machine', id, name })),
    ...hosts.filter(host => host.failed).map(({ id, name }): Problem => ({ kind: 'docker', id, name })),
    ...serviceHealth(services, pings).down.map(({ service, url }): Problem => ({ kind: 'service', id: service.id, name: service.name, url })),
    ...hosts.flatMap(host => (host.containers ?? []).filter(isUnhealthy).map((container): Problem => ({ kind: 'container', id: `${host.id}:${container.id}`, name: (container.names?.[0] ?? container.id).replace(/^\//, '') }))),
    ...online.flatMap(machine => (machine.data?.metrics ?? []).filter(metric => metric.kind === 'disk' && metric.percent >= DISK_FULL)
      .map((metric): Problem => ({ kind: 'disk', id: `${machine.id}:${metric.key}`, name: machine.name, disk: metric.name?.trim() ?? '', percent: Math.round(metric.percent) }))),
    ...online.flatMap(machine => (machine.data?.metrics ?? []).filter(metric => metric.kind === 'cpu' && (metric.temperatureC ?? 0) >= TOO_HOT)
      .map((metric): Problem => ({ kind: 'temperature', id: `${machine.id}:temperature`, name: machine.name, value: Math.round(metric.temperatureC!) }))),
  ];
}

/** Free space on the disks of the machines that answer, in bytes; undefined when none says its size. */
export function freeSpace(machines: readonly OverviewMachine[]): number | undefined {
  const disks = machines.filter(machine => machine.state === 'online').flatMap(machine => (machine.data?.metrics ?? []).filter(metric => metric.kind === 'disk' && metric.totalBytes));
  return disks.length ? disks.reduce((sum, disk) => sum + disk.totalBytes! - (disk.usedBytes ?? (disk.totalBytes! * disk.percent) / 100), 0) : undefined;
}

/** The machine whose processor is the hottest. */
export function hottest(machines: readonly OverviewMachine[]): { name: string; value: number } | undefined {
  return machines.filter(machine => machine.state === 'online')
    .flatMap(machine => (machine.data?.metrics ?? []).flatMap(metric => metric.kind === 'cpu' && Number.isFinite(metric.temperatureC) ? [{ name: machine.name, value: metric.temperatureC! }] : []))
    .sort((a, b) => b.value - a.value)[0];
}
