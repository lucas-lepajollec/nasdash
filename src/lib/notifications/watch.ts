import { waitingRequests } from '@/lib/mcp/requests';
import type { DashboardConfig, DockerHost } from '@/lib/types';
import type { DeviceStatus } from '@/integrations/runtime';
import { resolveDeviceConnection } from '@/integrations/sources';
import { KIT_FAMILIES } from '@/integrations/kit';
import { kitServer } from '@/integrations/kitServer';
import { collectNut } from '@/integrations/nut/collect';
import { collectApcupsd } from '@/integrations/apcupsd/collect';
import { collectAdguard } from '@/integrations/adguard/collect';
import { collectArrStatus } from '@/integrations/arr/collect';
import { collectDownloadClient } from '@/integrations/downloads/collect';
import { collectGluetun } from '@/integrations/gluetun/collect';
import { collectPihole } from '@/integrations/pihole/collect';
import { collectTechnitium } from '@/integrations/technitium/collect';
import { BACKUPS_WIDGET, collectProxmox, proxmoxGuestDetail } from '@/integrations/proxmox/kit';
import { isDemoMode } from '@/lib/demoMode';
import { classifyDockerError, fetchDockerApi, readDockerJson, requireDockerArray } from '@/lib/dockerClient';
import { placedCategories } from '@/lib/pages/placed';
import { readPagesDocument } from '@/lib/pages/store';
import { pingUrl } from '@/lib/ping';
import { normalizePingTarget } from '@/lib/pingTargets';
import { lastTaskRuns } from '@/lib/tasks';
import type { ContainerUpdatesSummary, GameServersSummary, MediaRequestsSummary, ProxmoxNodeDetail, ProxyDomainsSummary, SyncthingSummary, UpsSummary, UptimeSummary } from '@/lib/widgetData/contracts';
import { ARR_TYPES, DNS_TYPES, DOWNLOAD_CLIENT_TYPES, UPS_TYPES, VPN_TUNNEL_TYPES } from '@/lib/widgetData/contracts';
import { closeKeys, step, type Reading, type Sample } from './engine';
import { compose, failureKey, send, wantedBy, type Outgoing } from './channels';
import type { NotificationChannel } from './channelTypes';
import { effectiveRule, RULES, type NotificationEvent, type RuleId } from './rules';
import { downloadSamples, dnsSamples, gameSamples, guestStopWanted, mediaAppSamples, monitorSamples, proxmoxHardwareSamples, proxmoxStateSamples, requestSamples, syncSamples, vpnSamples, type Answers } from './serviceSamples';
import { readChoices, readLog, writeChoices, writeLog } from './store';

/**
 * Watches what the rules ask for, from the server's own loop (`runtime.ts`),
 * whether or not a dashboard is open. Each source has its rhythm and is read
 * only when one of its rules is on; a source that cannot be read says nothing.
 */
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE;
type Context = { config: DashboardConfig; machines: Readonly<Record<string, DeviceStatus>>; now: number; on: (rule: RuleId) => boolean; at: (rule: RuleId) => ReturnType<typeof effectiveRule> };
interface Source { id: string; rules: readonly RuleId[]; every: number; read: (context: Context) => Promise<Sample[]> | Sample[] }

const runtime = globalThis as typeof globalThis & { __notificationWatch?: { last: Record<string, number>; running: Set<string>; wanted: Set<string> } };
const watch = (runtime.__notificationWatch ??= { last: {}, running: new Set(), wanted: new Set() });

export function machineSamples({ config, machines, on, at }: Context): Sample[] {
  const watched = (config.devices ?? []).filter(device => resolveDeviceConnection(device, config));
  const samples: Sample[] = [];
  const add = (rule: RuleId, readings: Reading[], unread: string[]) => { if (on(rule)) samples.push({ rule, readings, unread }); };
  const read = watched.flatMap(device => (machines[device.id] ? [{ device, status: machines[device.id] }] : []));
  add('machine-offline', read.map(({ device, status }) => ({ subject: device.id, name: device.name, active: !status.online, ...(status.error ? { detail: status.error, ...(status.errorParameters ? { parameters: status.errorParameters } : {}) } : {}) })), watched.filter(device => !machines[device.id]).map(device => device.id));
  // The measures of a machine that is off are unknown, not fine.
  const online = read.filter(item => item.status.online && item.status.metrics), unread = watched.filter(device => !online.some(item => item.device.id === device.id)).map(device => `${device.id}:`);
  const measures = online.flatMap(({ device, status }) => status.metrics!.map(metric => ({ device, metric, subject: `${device.id}:${metric.key}`, name: device.name })));
  add('machine-disk', measures.filter(item => item.metric.kind === 'disk').map(({ metric, subject, name }) => ({ subject, name, active: metric.percent >= at('machine-disk').percent, value: Math.round(metric.percent), ...(metric.name ? { detail: metric.name } : {}) })), unread);
  add('machine-temperature', measures.filter(item => item.metric.temperatureC !== undefined).map(({ metric, subject, name }) => ({ subject, name, active: metric.temperatureC! >= at('machine-temperature').degrees, value: Math.round(metric.temperatureC!), ...(metric.kind !== 'cpu' && metric.name ? { detail: metric.name } : {}) })), unread);
  for (const kind of ['memory', 'cpu'] as const) add(`machine-${kind}`, measures.filter(item => item.metric.kind === kind).map(({ metric, subject, name }) => ({ subject, name, active: metric.percent >= at(`machine-${kind}`).percent, value: Math.round(metric.percent) })), unread);
  return samples;
}

async function serviceSamples({ config }: Context): Promise<Sample[]> {
  // A category taken off the pages is not watched any more.
  const services = placedCategories(config.categories, readPagesDocument().pages).flatMap(category => category.services).filter(service => service.localUrl || service.proxyUrl);
  const addresses = (service: (typeof services)[number]) => [service.localUrl, service.proxyUrl, service.secondaryUrl ?? service.tailscaleUrl].flatMap(url => (url && normalizePingTarget(url)) || []);
  const all = [...new Set(services.flatMap(addresses))], answers = new Map<string, boolean>();
  // A few at a time: a homelab of eighty services is not asked all at once.
  for (let index = 0; index < all.length; index += 12) await Promise.all(all.slice(index, index + 12).map(async url => { answers.set(url, (await pingUrl(url)).status === 'online'); }));
  // Down when none of its addresses answers.
  return [{ rule: 'service-down', readings: services.filter(service => addresses(service).length).map(service => ({ subject: service.id, name: service.name, active: addresses(service).every(url => !answers.get(url)), detail: service.localUrl || service.proxyUrl })) }];
}

interface Container { Id?: string; Names?: string[]; State?: string; Status?: string }
const containerName = (container: Container) => (container.Names?.[0] ?? container.Id ?? '').replace(/^\//, '');
/** A stop asked from NasDash is wanted: the container (its id or its name) is watched again once it runs. */
export function containerStopWanted(hostId: string, container: string) { watch.wanted.add(`${hostId}:${container.replace(/^\//, '')}`); }
const stopWanted = (hostId: string, container: Container) => [...watch.wanted].find(item => { const id = item.slice(hostId.length + 1); return item.startsWith(`${hostId}:`) && (id === containerName(container) || (id.length >= 12 && (container.Id ?? '').startsWith(id))); });

/** `ran`: the containers of this host seen running before; what is always stopped is meant to be. */
export function containerSamples(host: Pick<DockerHost, 'id' | 'name'>, containers: readonly Container[], several: boolean, before: readonly string[]): { stopped: Reading[]; unhealthy: Reading[]; ran: string[] } {
  const named = containers.filter(containerName), label = (name: string) => ({ subject: `${host.id}:${name}`, name, ...(several ? { detail: host.name } : {}) });
  const ran = named.filter(container => container.State === 'running' || before.includes(containerName(container))).map(containerName);
  return {
    ran,
    stopped: named.filter(container => ran.includes(containerName(container))).map(container => ({ ...label(containerName(container)), active: container.State !== 'running' && container.State !== 'paused' })),
    unhealthy: named.filter(container => container.State === 'running').map(container => ({ ...label(containerName(container)), active: /\(unhealthy\)/i.test(container.Status ?? '') })),
  };
}
async function dockerSamples({ config, on }: Context): Promise<Sample[]> {
  const hosts = config.dockerHosts ?? [], down: Reading[] = [], stopped: Reading[] = [], unhealthy: Reading[] = [], unread: string[] = [];
  await Promise.all(hosts.map(async host => {
    try {
      const containers = requireDockerArray<Container>(await readDockerJson(await fetchDockerApi(host, '/containers/json?all=1')), 'Id'), log = readLog();
      const wanted = containers.filter(container => { const asked = container.State !== 'running' && stopWanted(host.id, container); if (asked) watch.wanted.delete(asked); return asked; }).map(containerName);
      const found = containerSamples(host, containers, hosts.length > 1, (log.ran[host.id] ?? []).filter(name => !wanted.includes(name)));
      log.ran[host.id] = found.ran;
      down.push({ subject: host.id, name: host.name, active: false });
      stopped.push(...found.stopped); unhealthy.push(...found.unhealthy);
    } catch (error) {
      unread.push(`${host.id}:`);
      down.push({ subject: host.id, name: host.name, active: true, detail: classifyDockerError(error).hint });
    }
  }));
  return ([{ rule: 'docker-down', readings: down }, { rule: 'container-stopped', readings: stopped, unread }, { rule: 'container-unhealthy', readings: unhealthy, unread }] as Sample[]).filter(sample => on(sample.rule));
}

/** Each connection of a kind; one that does not answer is named, so its problems are not taken for over. */
async function everyOne<T>(config: DashboardConfig, types: readonly string[], read: (instance: NonNullable<DashboardConfig['integrations']>[number]) => Promise<T>): Promise<Answers<T>> {
  const unread: string[] = [], answers: { id: string; name: string; answer: T }[] = [];
  await Promise.all((config.integrations ?? []).filter(instance => types.includes(instance.type)).map(async instance => {
    try { answers.push({ id: instance.id, name: instance.name, answer: await read(instance) }); } catch { unread.push(instance.id); }
  }));
  return { answers, unread };
}

export function powerSamples({ answers, unread }: { answers: readonly { id: string; name: string; answer: UpsSummary }[]; unread: string[] }): Sample[] {
  const lost = [...unread, ...answers.filter(({ answer }) => answer.offline).map(({ id }) => id)];
  const readings = (active: (summary: UpsSummary) => boolean) => answers.filter(({ answer }) => !answer.offline).map(({ id, name, answer: summary }) => ({ subject: id, name: summary.description || name, active: active(summary), ...(summary.batteryPercent !== undefined ? { value: Math.round(summary.batteryPercent) } : {}) }));
  return [{ rule: 'power-battery', readings: readings(summary => summary.power === 'battery'), unread: lost }, { rule: 'power-low', readings: readings(summary => summary.lowBattery === true), unread: lost }, { rule: 'power-replace', readings: readings(summary => summary.replaceBattery === true), unread: lost }];
}

const PROXIES = KIT_FAMILIES.find(family => family.section === 'proxy')!.types;
export function certificateReadings(answers: readonly { id: string; answer: ProxyDomainsSummary }[], withinDays: number, now: number): Reading[] {
  return answers.flatMap(({ id, answer }) => answer.routes.flatMap(route => {
    const { notAfter, notBefore, issuer } = route.certificate ?? {};
    if (!notAfter) return [];
    // A certificate of a few hours (a local authority) is renewed near its end: only a fifth of its life left is news.
    const life = notBefore && notAfter > notBefore ? notAfter - notBefore : 90 * 24 * HOUR, left = notAfter - now;
    return [{ subject: `${id}:${route.host}`, name: route.host, active: left < Math.min(withinDays * 24 * HOUR, life / 5), value: Math.max(0, Math.floor(left / (24 * HOUR))), ...(issuer ? { detail: issuer } : {}) }];
  }));
}

/** Everything of a kit service, read as its widget reads it. */
const ofKit = <T>(instance: NonNullable<DashboardConfig['integrations']>[number]) => kitServer(instance.type)!.collect(instance) as Promise<T>;
const only = (samples: Sample[], on: Context['on']) => samples.filter(sample => on(sample.rule));

const SOURCES: readonly Source[] = [
  { id: 'machines', rules: ['machine-offline', 'machine-disk', 'machine-temperature', 'machine-memory', 'machine-cpu'], every: 10 * SECOND, read: machineSamples },
  { id: 'services', rules: ['service-down'], every: MINUTE, read: serviceSamples },
  { id: 'docker', rules: ['docker-down', 'container-stopped', 'container-unhealthy'], every: MINUTE, read: dockerSamples },
  { id: 'power', rules: ['power-battery', 'power-low', 'power-replace'], every: 20 * SECOND, read: async ({ config }) => powerSamples(await everyOne(config, UPS_TYPES, instance => (instance.type === 'nut' ? collectNut(instance, undefined) : collectApcupsd(instance)))) },
  { id: 'certificates', rules: ['certificate-ending'], every: 6 * HOUR, read: async ({ config, at, now }) => {
    const { answers, unread } = await everyOne(config, PROXIES, instance => kitServer(instance.type)!.collect(instance) as Promise<ProxyDomainsSummary>);
    return [{ rule: 'certificate-ending', readings: certificateReadings(answers, at('certificate-ending').days, now), unread }];
  } },
  { id: 'updates', rules: ['container-update'], every: HOUR, read: async ({ config }) => {
    const { answers, unread } = await everyOne(config, ['wud'], instance => kitServer('wud')!.collect(instance) as Promise<ContainerUpdatesSummary>);
    return [{ rule: 'container-update', once: true, unread, readings: answers.flatMap(({ id, answer }) => answer.updates.map(update => ({ subject: `${id}:${update.name}:${update.latest}`, name: update.name, active: true, detail: `${update.current} → ${update.latest}` }))) }];
  } },
  { id: 'proxmox', rules: ['proxmox-failed', 'proxmox-late'], every: 10 * MINUTE, read: async ({ config, at, now, on }) => {
    const { answers, unread } = await everyOne(config, ['proxmox'], instance => collectProxmox(instance, BACKUPS_WIDGET)), late = at('proxmox-late').days * 24 * HOUR + HOUR;
    // Backups that could not be read are not late.
    const blind = [...unread, ...answers.filter(({ answer }) => answer.backups?.unreadable.length).map(({ id }) => id)];
    return ([
      { rule: 'proxmox-failed', once: true, unread, readings: answers.flatMap(({ id, answer }) => (answer.backups?.failures ?? []).map(task => ({ subject: `${id}:${task.id}`, name: task.guest ?? task.node, active: true, ...(task.message ? { detail: task.message } : {}) }))) },
      { rule: 'proxmox-late', unread: blind, readings: answers.filter(({ id }) => !blind.includes(id)).flatMap(({ id, answer }) => (answer.backups?.guests ?? []).filter(guest => guest.scheduled !== false && (guest.lastAt || guest.scheduled)).map(guest => ({ subject: `${id}:${guest.vmid}`, name: guest.name, active: now - (guest.lastAt ?? 0) > late, ...(guest.lastAt ? { value: Math.floor((now - guest.lastAt) / (24 * HOUR)) } : { detail: 'widgets.proxmox.never' }) }))) },
    ] as Sample[]).filter(sample => on(sample.rule));
  } },
  { id: 'proxmox-state', rules: ['proxmox-node', 'proxmox-guest', 'proxmox-storage'], every: MINUTE, read: async ({ config, at, on }) => {
    const answers = await everyOne(config, ['proxmox'], instance => collectProxmox(instance)), log = readLog();
    const { samples, ran } = proxmoxStateSamples(answers, { percent: at('proxmox-storage').percent, ran: log.ran, wanted: guestStopWanted });
    Object.assign(log.ran, ran);
    return only(samples, on);
  } },
  { id: 'proxmox-hardware', rules: ['proxmox-disk', 'proxmox-update'], every: 6 * HOUR, read: async ({ config, on }) => only(proxmoxHardwareSamples(await everyOne(config, ['proxmox'], async instance => {
    const { nodes } = await collectProxmox(instance);
    return Promise.all(nodes.map(async node => ({ node: node.id, detail: node.online ? await proxmoxGuestDetail(instance, `node.${node.id}`, { admin: true }).catch(() => undefined) as ProxmoxNodeDetail | undefined : undefined })));
  })), on) },
  { id: 'vpn', rules: ['vpn-down'], every: MINUTE, read: async ({ config }) => vpnSamples(await everyOne(config, VPN_TUNNEL_TYPES, collectGluetun)) },
  { id: 'dns', rules: ['dns-off'], every: 5 * MINUTE, read: async ({ config }) => dnsSamples(await everyOne(config, DNS_TYPES, instance => (instance.type === 'pihole' ? collectPihole(instance) : instance.type === 'technitium' ? collectTechnitium(instance) : collectAdguard(instance)))) },
  { id: 'monitors', rules: ['monitor-down'], every: MINUTE, read: async ({ config }) => monitorSamples(await everyOne(config, ['uptimekuma'], ofKit<UptimeSummary>)) },
  { id: 'media-apps', rules: ['media-app', 'indexer-down'], every: 10 * MINUTE, read: async ({ config, on }) => only(mediaAppSamples(await everyOne(config, ARR_TYPES, collectArrStatus)), on) },
  { id: 'downloads', rules: ['download-failed'], every: 5 * MINUTE, read: async ({ config }) => downloadSamples(await everyOne(config, DOWNLOAD_CLIENT_TYPES, collectDownloadClient)) },
  { id: 'requests', rules: ['request-waiting'], every: 5 * MINUTE, read: async ({ config }) => requestSamples(await everyOne(config, ['seerr'], ofKit<MediaRequestsSummary>)) },
  { id: 'games', rules: ['game-down'], every: MINUTE, read: async ({ config }) => gameSamples(await everyOne(config, ['crafty', 'minecraft'], ofKit<GameServersSummary>)) },
  { id: 'sync', rules: ['sync-failed'], every: 5 * MINUTE, read: async ({ config }) => syncSamples(await everyOne(config, ['syncthing'], ofKit<SyncthingSummary>)) },
  { id: 'backup', rules: ['nasdash-backup'], every: MINUTE, read: () => { const run = lastTaskRuns().backups; return run ? [{ rule: 'nasdash-backup', readings: [{ subject: 'backup', name: 'NasDash', active: !run.ok, ...(run.note && !run.ok ? { detail: run.note } : {}) }] }] : []; } },
  // An AI that waits for an answer: told once, wherever the administrator is. Never a link of its own, which a phone would make a button of.
  { id: 'ai', rules: ['ai-request'], every: 5_000, read: () => [{ rule: 'ai-request', once: true, readings: waitingRequests().map(({ id, kind, name, action, detail = '', questions }) => {
    const [said, about] = kind === 'deed' ? [`mcp.do.${action}`, detail] : kind === 'join' ? ['mcp.join.title', ''] : ['mcp.said', questions![0].ask.replace(/\S*:\/\/\S*/g, '[…]')];
    return { subject: id, name, active: true, detail: said, parameters: { name, about } };
  }) }] },
];

/** What is read from somewhere: a rule outside of it would never tell anything. */
export const WATCHED_RULES: readonly RuleId[] = SOURCES.flatMap(source => source.rules);

/** Tried again twice when a service does not answer: the network often comes back with what it announces. */
const RETRIES = [MINUTE, 5 * MINUTE];
export async function deliver(channel: NotificationChannel, message: Outgoing, attempt = 0): Promise<boolean> {
  let last: NotificationChannel['last'];
  try { await send(channel, message); last = { at: Date.now(), ok: true }; }
  catch (error) {
    last = { at: Date.now(), ok: false, error: failureKey(error) };
    if (attempt < RETRIES.length && message.events.length) setTimeout(() => { const now = readChoices().channels.find(item => item.id === channel.id); if (now?.enabled) void deliver(now, message, attempt + 1); }, RETRIES[attempt]).unref?.();
  }
  const choices = readChoices();
  if (choices.channels.some(item => item.id === channel.id)) {
    try { writeChoices({ ...choices, channels: choices.channels.map(item => (item.id === channel.id ? { ...item, last } : item)) }); } catch { /* The state of a channel is a nicety. */ }
  }
  return last.ok;
}

function tell(raised: NotificationEvent[], ended: NotificationEvent[], config: DashboardConfig, now: number) {
  const { settings, channels } = readChoices(), language = config.settings?.uiLanguage ?? 'en';
  for (const channel of channels) {
    const messages = [...compose(wantedBy(channel, raised, settings, now), false, language, now), ...(settings.tellEnd ? compose(wantedBy(channel, ended, settings, now), true, language, now) : [])];
    // One after the other: they arrive in order.
    void messages.reduce<Promise<unknown>>((before, message) => before.then(() => deliver(channel, message)), Promise.resolve());
  }
}

/** Called by the server's loop every few seconds: reads what is due, tells what changed. */
export function watchNotifications(config: DashboardConfig, machines: Readonly<Record<string, DeviceStatus>>, now = Date.now()) {
  if (isDemoMode()) return;
  const { settings } = readChoices();
  if (!settings.enabled) return;
  const at = (rule: RuleId) => effectiveRule(settings, rule), on = (rule: RuleId) => at(rule).enabled;
  for (const source of SOURCES) {
    if (watch.running.has(source.id) || now - (watch.last[source.id] ?? 0) < source.every || !source.rules.some(on)) continue;
    watch.running.add(source.id);
    watch.last[source.id] = now;
    void Promise.resolve().then(() => source.read({ config, machines, now, on, at })).then(samples => {
      const seenAt = Date.now(), log = readLog(), { raised, ended, changed } = step(log, samples, readChoices().settings, seenAt);
      if (changed) writeLog();
      if (raised.length || ended.length) tell(raised, ended, config, seenAt);
    }).catch(() => { /* A source out of reach has its own state in its widget. */ }).finally(() => watch.running.delete(source.id));
  }
}

/** After a change of settings: rules turned off end their problems, the others are read again at once. */
export function settingsChanged(muted: readonly string[] = []) {
  const { settings } = readChoices(), off = RULES.map(rule => rule.id).filter(rule => !effectiveRule(settings, rule).enabled);
  if (closeKeys(readLog(), key => muted.includes(key) || off.some(rule => key.startsWith(`${rule}:`)), Date.now())) writeLog();
  watch.last = {};
}
