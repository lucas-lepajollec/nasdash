import type { NextRequest } from 'next/server';
import { controlDownloadClient } from '@/integrations/downloads/action';
import { isHex } from '@/lib/color';
import { isDemoMode } from '@/lib/demoMode';
import { invalidateDownloadStatus } from '@/lib/widgetData/downloadStatus';
import { CUSTOM_THEME_LIMIT, isLightColors, mendTheme, newThemeId, readCustomThemes, THEME_COLORS, themeFromColor, themeProblems, type CustomTheme } from '@/lib/customThemes';
import { LIGHT_THEMES } from '@/lib/themes';
import { THEMED_WALLPAPERS } from '@/lib/wallpapers';
import type { NotificationEvent } from '@/lib/notifications/rules';
import { applyPlacements, clearOfLocked, isLocked, lockedIds, newWidgetInstance, placementProblem, pushOverlaps, removeWidget, updateWidget } from '@/lib/pages/operations';
import { isLastRequiredWidget } from '@/lib/pages/header';
import { readPagesDocument } from '@/lib/pages/store';
import { GRID_COLUMNS, type Page, type WidgetInstance, type WidgetSettings } from '@/lib/pages/types';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import type { McpActionId } from './areas';
import { ask } from './inside';
import { english, everyName, spoken, ToolError } from './errors';
import { READINGS, type Reading } from './readings';
import type { Deed } from './requests';
import type { Arguments, Property, ToolContext } from './context';
import { connectionsOf, containersOf, hostsNamed } from './found';
import { remember } from './undo';

/**
 * What an AI can do: each tool turns its arguments into a deed (what it is,
 * what it is about, how it is done), which `requests.ts` carries out, submits
 * to an administrator or refuses. Everything goes through NasDash's own routes,
 * so a Proxmox connection that only looks still only looks.
 */
export interface Act {
  name: string;
  title: string;
  description: string;
  /** The actions it can lead to: the tool is offered when one of them may be done. */
  actions: readonly McpActionId[];
  properties: Record<string, Property>;
  required?: readonly string[];
  plan(context: ToolContext, args: Arguments): Promise<Deed>;
}
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const DRAFT_ID = 'ai';

/** One action of a kit connection. */
async function kitAction(context: ToolContext, widget: string, connection: string, action: string, target?: string) {
  const { POST } = await import('@/app/api/widgets/kit/route');
  await ask(context.user, POST, '/api/widgets/kit', { method: 'POST', body: { widget, widgetId: DRAFT_ID, draft: { integrationId: connection }, action, ...(target === undefined ? {} : { target }) } });
}
async function kitSummary<T>(context: ToolContext, id: keyof typeof READINGS, connection: string): Promise<T> {
  const entry = READINGS[id] as Reading, { GET } = await entry.route();
  return ask<T>(context.user, GET, entry.path(connection));
}
/** Finds one thing by its name among the connections that may hold it. */
async function among<T extends { id?: string }>(context: ToolContext, id: keyof typeof READINGS, wanted: { connection?: string; name: string }, list: (summary: never) => T[], nameOf: (item: T) => string) {
  const found: { connection: string; connectionName: string; item: T; name: string }[] = [], seen: string[] = [];
  for (const instance of connectionsOf(context, READINGS[id] as Reading, wanted.connection)) {
    const items = await kitSummary(context, id, instance.id).then(summary => list(summary as never)).catch(() => []);
    for (const item of items) { const name = nameOf(item); seen.push(name); if (item.id === wanted.name || name.toLowerCase() === wanted.name.toLowerCase()) found.push({ connection: instance.id, connectionName: instance.name, item, name }); }
  }
  if (!found.length) throw new ToolError(`Nothing is named "${wanted.name}" here. There is: ${seen.slice(0, 40).join(', ') || 'nothing'}.`);
  if (found.length > 1) throw new ToolError(`Several are named "${wanted.name}": say which connection (${found.map(item => item.connectionName).join(', ')}).`);
  return found[0];
}

/* ---------- Pages ---------- */
function pageNamed(wanted: string): Page {
  const { pages } = readPagesDocument(), name = wanted.toLowerCase();
  const page = pages.find(item => item.id === wanted) ?? pages.find(item => everyName(item.name).some(own => own.toLowerCase() === name));
  if (!page) throw new ToolError(`No page named "${wanted}". Pages: ${pages.map(item => english(item.name)).join(', ')}.`);
  return structuredClone(page);
}
const nameKey = (widget: WidgetInstance) => getWidgetCatalogEntry(widget.type)?.nameKey ?? widget.type;
const titleOf = (widget: WidgetInstance) => text(widget.settings.customTitle) || english(nameKey(widget));
/** As the administrator reads it, in the journal and in what they are asked. */
const say = (context: ToolContext, value: string) => spoken(value, context.config.settings?.uiLanguage);
const sayWidget = (context: ToolContext, widget: WidgetInstance) => text(widget.settings.customTitle) || say(context, nameKey(widget));
function widgetOf(page: Page, id: string): WidgetInstance {
  const widget = page.widgets.find(item => item.id === id);
  if (!widget) throw new ToolError(`No widget ${id} on "${english(page.name)}". Read the page again with show_dashboard.`);
  return widget;
}
/** Saves a page as an administrator's own editor would, and keeps the one it replaces. */
async function savePage(context: ToolContext, before: Page, after: Page) {
  const { PUT } = await import('@/app/api/pages/route');
  const { page } = await ask<{ page: Page }>(context.user, PUT, '/api/pages', { method: 'PUT', body: { page: { ...after, revision: before.revision } } });
  return { page, undo: remember({ kind: 'page', page: before }) };
}
/** The settings an AI may write on a widget: its own, never what it is locked or fed by an id that does not exist. */
function safeSettings(context: ToolContext, type: string, value: unknown): WidgetSettings {
  if (value === undefined) return {};
  const settings = value as WidgetSettings;
  if ('locked' in settings) throw new ToolError('Locking a widget is for a person.');
  const { categoryId, integrationId } = settings;
  if (categoryId != null && !(context.config.categories ?? []).some(category => category.id === categoryId && !category.isSecret)) throw new ToolError(`Unknown categoryId. Categories: ${(context.config.categories ?? []).filter(category => !category.isSecret).map(category => `${category.title} (${category.id})`).join(', ')}.`);
  if (integrationId != null && !(context.config.integrations ?? []).some(instance => instance.id === integrationId)) throw new ToolError(`Unknown integrationId. Connections: ${(context.config.integrations ?? []).map(instance => `${instance.name} (${instance.id})`).join(', ')}.`);
  // A page shown inside the dashboard, or an address it would fetch, is a person's choice.
  if (type === 'webpage' || ['url', 'feeds', 'css', 'html'].some(name => name in settings)) throw new ToolError('Addresses in a widget are for a person to write.');
  return settings;
}
const place = (page: Page, widget: WidgetInstance): Page => {
  const locked = lockedIds(page.widgets), placed = pushOverlaps(clearOfLocked(page.widgets, widget.id, locked), widget.id, locked);
  return applyPlacements(page, placed);
};
const PAGE = { page: { type: 'string', description: 'The page, by name or id.' } } satisfies Record<string, Property>;
const PLACE = { x: { type: 'integer', description: 'Column of its left side, 0 to 23.', minimum: 0, maximum: 23 }, y: { type: 'integer', description: 'Row of its top (rows of 4 pixels).', minimum: 0, maximum: 20000 }, w: { type: 'integer', description: 'Width in columns, 1 to 24.', minimum: 1, maximum: 24 } } satisfies Record<string, Property>;
const SETTINGS: Property = { type: 'object', description: 'Settings of the widget, as show_dashboard with "settings" shows them on one of the same type. Usual ones: integrationId (which connection), categoryId (service-category), showTitle, look ({opacity 0-1, blur 0-24, radius 0-32, outline, accent "#rrggbb"}).' };

/* ---------- Appearance ---------- */
const themesOf = (context: ToolContext) => readCustomThemes(context.config.settings?.customThemes);
async function saveSettings(context: ToolContext, before: Record<string, unknown>, after: Record<string, unknown>) {
  const { PUT } = await import('@/app/api/config/route');
  await ask(context.user, PUT, '/api/config', { method: 'PUT', body: { type: 'settings', ...after } });
  return remember({ kind: 'settings', settings: before });
}

const POWER: Record<string, { action: McpActionId; done: string }> = { start: { action: 'docker.start', done: 'started' }, restart: { action: 'docker.restart', done: 'restarted' }, stop: { action: 'docker.stop', done: 'stopped' } };
const GAME: Record<string, McpActionId> = { start: 'games.start', restart: 'games.restart', stop: 'games.stop' };
const GUEST: Record<string, McpActionId> = { start: 'proxmox.start', reboot: 'proxmox.reboot', shutdown: 'proxmox.shutdown', snapshot: 'proxmox.snapshot', backup: 'proxmox.backup' };

export const ACTS: readonly Act[] = [
  {
    name: 'control_container', title: 'Start or stop a container', actions: ['docker.start', 'docker.restart', 'docker.stop'], description: 'Starts, restarts or stops one Docker container.',
    properties: { container: { type: 'string', description: 'Its name or id.' }, action: { type: 'string', description: 'What to do.', enum: ['start', 'restart', 'stop'] }, host: { type: 'string', description: 'Its Docker host, by name, when there are several.' } }, required: ['container', 'action'],
    async plan(context, args) {
      const wanted = text(args.container).replace(/^\//, '').toLowerCase(), found: { host: { id: string; name: string }; id: string; name: string }[] = [];
      for (const host of hostsNamed(context, args.host as string | undefined)) for (const item of await containersOf(context, host.id).catch(() => [])) {
        const names = (item.names ?? []).map(name => name.replace(/^\//, ''));
        if (item.id === args.container || item.fullId === args.container || names.some(name => name.toLowerCase() === wanted)) found.push({ host, id: item.id, name: names[0] ?? item.id });
      }
      if (!found.length) throw new ToolError(`No container named "${args.container}".`);
      if (found.length > 1) throw new ToolError(`"${args.container}" exists on several hosts: say which (${found.map(item => item.host.name).join(', ')}).`);
      const [{ host, id, name }] = found, { action, done } = POWER[String(args.action)];
      return { action, about: name, touches: [name, host.name], run: async () => {
        const { POST } = await import('@/app/api/docker/[hostId]/containers/[id]/route');
        await ask(context.user, POST, `/api/docker/${encodeURIComponent(host.id)}/containers/${encodeURIComponent(id)}?action=${args.action}`, { method: 'POST', params: { hostId: host.id, id } });
        return { result: `${name} was ${done} on ${host.name}.` };
      } };
    },
  },
  {
    name: 'update_container', title: 'Update a container', actions: ['docker.update'], description: 'Installs the newer image What\'s Up Docker found for one container. See read_service "container_updates" first.',
    properties: { name: { type: 'string', description: 'The container, as the list of updates names it.' }, connection: { type: 'string', description: 'The connection, by name, when there are several.' } }, required: ['name'],
    async plan(context, args) {
      const { connection, item, name } = await among<{ id?: string; name: string; updatable?: boolean; latest?: string }>(context, 'container_updates', { name: text(args.name), connection: args.connection as string | undefined }, (summary: { updates?: [] }) => summary.updates ?? [], update => update.name);
      if (!item.id || !item.updatable) throw new ToolError(`${name} cannot be updated from here.`);
      return { action: 'docker.update', about: [name, item.latest].filter(Boolean).join(' · '), touches: [name], run: async () => { await kitAction(context, 'container-updates', connection, 'update', item.id); return { result: `The update of ${name} has started. Read container_updates again in a few minutes.` }; } };
    },
  },
  {
    name: 'control_proxmox_machine', title: 'Act on a Proxmox machine', actions: ['proxmox.start', 'proxmox.reboot', 'proxmox.shutdown', 'proxmox.snapshot', 'proxmox.backup'], description: 'Starts, reboots, shuts down (properly), takes a snapshot of or backs up one virtual machine or container of Proxmox. The connection has its own limits too, and a protected machine is never stopped.',
    properties: { id: { type: 'string', description: 'Its id, such as qemu.100 or lxc.101 (read_service "proxmox").' }, action: { type: 'string', description: 'What to do.', enum: Object.keys(GUEST) }, connection: { type: 'string', description: 'The Proxmox connection, by name, when there are several.' }, storage: { type: 'string', description: 'For a backup: the storage it goes to.' } }, required: ['id', 'action'],
    async plan(context, args) {
      const { connection, item } = await among<{ id: string; name: string; node: string }>(context, 'proxmox', { name: text(args.id), connection: args.connection as string | undefined }, (summary: { guests?: [] }) => summary.guests ?? [], guest => guest.name);
      const action = String(args.action), storage = text(args.storage);
      if (action === 'backup' && !/^[A-Za-z0-9_.-]{1,64}$/.test(storage)) throw new ToolError('Say which storage the backup goes to (read_service "proxmox" lists them).');
      return { action: GUEST[action], about: [item.name, storage && action === 'backup' ? storage : ''].filter(Boolean).join(' · '), touches: [item.name, item.id, item.node], run: async () => { await kitAction(context, 'proxmox-guests', connection, action, action === 'backup' ? `${item.id}:${storage}` : item.id); return { result: `Proxmox accepted: ${action} of ${item.name}. Read "proxmox" again to follow it.` }; } };
    },
  },
  {
    name: 'control_downloads', title: 'Pause or resume downloads', actions: ['downloads.pause', 'downloads.resume'], description: 'Pauses or resumes a whole download client.',
    properties: { client: { type: 'string', description: 'The client, by name.' }, action: { type: 'string', description: 'What to do.', enum: ['pause', 'resume'] } }, required: ['client', 'action'],
    async plan(context, args) {
      const [instance] = connectionsOf(context, READINGS.downloads, text(args.client));
      return { action: args.action === 'pause' ? 'downloads.pause' : 'downloads.resume', about: instance.name, run: async () => {
        // Its route only answers a widget placed on a page: the same work, without one.
        if (!isDemoMode()) { try { await controlDownloadClient(instance, args.action as 'pause' | 'resume'); } finally { invalidateDownloadStatus(instance); } }
        return { result: `${instance.name}: ${args.action === 'pause' ? 'paused' : 'resumed'}.` };
      } };
    },
  },
  {
    name: 'answer_media_request', title: 'Answer a media request', actions: ['media.request'], description: 'Approves or declines something asked for on Seerr (read_service "media_requests" gives the ids).',
    properties: { id: { type: 'string', description: 'The request\'s id.' }, approve: { type: 'boolean', description: 'true to approve, false to decline.' }, connection: { type: 'string', description: 'The connection, by name, when there are several.' } }, required: ['id', 'approve'],
    async plan(context, args) {
      const { connection, item } = await among<{ id: string; title: string }>(context, 'media_requests', { name: text(args.id), connection: args.connection as string | undefined }, (summary: { requests?: [] }) => summary.requests ?? [], request => request.title);
      return { action: 'media.request', about: `${item.title} · ${args.approve ? '✓' : '✕'}`, touches: [item.title], run: async () => { await kitAction(context, 'media-requests', connection, args.approve ? 'approve' : 'decline', item.id); return { result: `"${item.title}" was ${args.approve ? 'approved' : 'declined'}.` }; } };
    },
  },
  {
    name: 'run_speed_test', title: 'Run a speed test', actions: ['network.speedtest'], description: 'Measures the internet line now.', properties: { connection: { type: 'string', description: 'The connection, by name, when there are several.' } },
    async plan(context, args) {
      const [instance] = connectionsOf(context, READINGS.internet_speed, args.connection as string | undefined);
      if (!instance) throw new ToolError('Nothing measures the internet line here.');
      return { action: 'network.speedtest', about: instance.name, run: async () => { await kitAction(context, 'speedtest', instance.id, 'run'); return { result: 'The test is running; it takes about a minute. Read "internet_speed" then.' }; } };
    },
  },
  {
    name: 'pause_dns_blocking', title: 'Pause or resume DNS blocking', actions: ['network.dns'], description: 'Pauses ad and tracker blocking for some minutes, or turns it back on.',
    properties: { minutes: { type: 'integer', description: 'How long to pause; 0 turns blocking back on.', minimum: 0, maximum: 120 }, connection: { type: 'string', description: 'The DNS server, by name, when there are several.' } }, required: ['minutes'],
    async plan(context, args) {
      const found = connectionsOf(context, READINGS.dns_blocking, args.connection as string | undefined), minutes = Number(args.minutes);
      if (found.length !== 1) throw new ToolError(found.length ? `Say which: ${found.map(item => item.name).join(', ')}.` : 'No DNS blocker is connected.');
      const [instance] = found;
      return { action: 'network.dns', about: `${instance.name} · ${minutes ? `${minutes} min` : '✓'}`, touches: [instance.name], run: async () => {
        const { POST } = await import('@/app/api/widgets/dns/route');
        await ask(context.user, POST, '/api/widgets/dns', { method: 'POST', body: { widgetId: DRAFT_ID, draft: { integrationId: instance.id }, blocking: minutes === 0, ...(minutes ? { durationSeconds: minutes * 60 } : {}) } });
        return { result: minutes ? `${instance.name}: blocking paused for ${minutes} minutes.` : `${instance.name}: blocking is on again.` };
      } };
    },
  },
  {
    name: 'restart_vpn', title: 'Restart the VPN tunnel', actions: ['network.vpn'], description: 'Restarts the VPN tunnel (Gluetun): what goes through it is cut off for a few seconds.', properties: { connection: { type: 'string', description: 'The connection, by name, when there are several.' } },
    async plan(context, args) {
      const [instance] = connectionsOf(context, READINGS.vpn_tunnel, args.connection as string | undefined);
      if (!instance) throw new ToolError('No VPN tunnel is connected.');
      return { action: 'network.vpn', about: instance.name, run: async () => {
        const { POST } = await import('@/app/api/widgets/vpn/route');
        await ask(context.user, POST, '/api/widgets/vpn', { method: 'POST', body: { widgetId: DRAFT_ID, draft: { integrationId: instance.id }, action: 'restart' } });
        return { result: `${instance.name} was restarted.` };
      } };
    },
  },
  {
    name: 'control_game_server', title: 'Start or stop a game server', actions: ['games.start', 'games.restart', 'games.stop'], description: 'Starts, restarts or stops a game server managed by Crafty. Stopping disconnects who is playing: look at the players first.',
    properties: { server: { type: 'string', description: 'Its name.' }, action: { type: 'string', description: 'What to do.', enum: Object.keys(GAME) }, connection: { type: 'string', description: 'The connection, by name, when there are several.' } }, required: ['server', 'action'],
    async plan(context, args) {
      const { connection, item, name } = await among<{ id: string; name: string; controllable?: boolean }>(context, 'game_servers', { name: text(args.server), connection: args.connection as string | undefined }, (summary: { servers?: [] }) => summary.servers ?? [], server => server.name), action = String(args.action);
      if (!item.controllable) throw new ToolError(`${name} is only watched: it cannot be controlled from here.`);
      return { action: GAME[action], about: name, run: async () => { await kitAction(context, 'game-servers', connection, action, item.id); return { result: `${name}: ${action} asked.` }; } };
    },
  },
  {
    name: 'mute_alert', title: 'Mute an alert', actions: ['alerts.mute'], description: 'Never warns again about one thing (a person can undo it in the notification settings). Only when they asked for it.',
    properties: { about: { type: 'string', description: 'What the alert is about, as list_alerts says it.' } }, required: ['about'],
    async plan(context, args) {
      const { GET, POST } = await import('@/app/api/notifications/route');
      const { events } = await ask<{ events: NotificationEvent[] }>(context.user, GET, '/api/notifications'), event = events.find(item => item.name.toLowerCase() === text(args.about).toLowerCase());
      if (!event) throw new ToolError(`No alert is about "${args.about}".`);
      return { action: 'alerts.mute', about: event.name, run: async () => { await ask(context.user, POST, '/api/notifications', { method: 'POST', body: { action: 'mute', key: event.key } }); return { result: `NasDash will not warn about ${event.name} any more.` }; } };
    },
  },
  {
    name: 'add_event', title: 'Add to the calendar', actions: ['personal.event'], description: 'Adds an event to NasDash\'s own calendar.',
    properties: { title: { type: 'string', description: 'What it is.' }, start: { type: 'string', description: 'When it starts, ISO 8601 (2027-01-15T18:00:00+01:00), or a date alone for a whole day.' }, end: { type: 'string', description: 'When it ends, the same way.' } }, required: ['title', 'start'],
    async plan(context, args) {
      const start = text(args.start), day = /^\d{4}-\d{2}-\d{2}$/.test(start);
      if (Number.isNaN(Date.parse(start)) || (args.end && Number.isNaN(Date.parse(text(args.end))))) throw new ToolError('Write the dates in ISO 8601.');
      return { action: 'personal.event', about: `${text(args.title).slice(0, 80)} · ${start.slice(0, 16).replace('T', ' ')}`, run: async () => {
        const { POST } = await import('@/app/api/config/calendar/route');
        await ask(context.user, POST, '/api/config/calendar', { method: 'POST', body: { title: text(args.title), start, ...(args.end ? { end: text(args.end) } : {}), isAllDay: day } });
        return { result: 'Added to the calendar.' };
      } };
    },
  },
  {
    name: 'create_page', title: 'Create a page', actions: ['dashboard.page'], description: 'Creates an empty page on the dashboard, with its search, menu and buttons. Then fill it with add_widget.',
    properties: { name: { type: 'string', description: 'Its name.' }, icon: { type: 'string', description: 'Its icon: "lucide:" and a Lucide icon name, such as lucide:Server.' } }, required: ['name'],
    async plan(context, args) {
      const name = text(args.name).slice(0, 60), icon = text(args.icon);
      if (icon && !/^lucide:[A-Za-z0-9]{1,40}$/.test(icon)) throw new ToolError('An icon looks like lucide:Server.');
      return { action: 'dashboard.page', about: name, run: async () => {
        const { POST } = await import('@/app/api/pages/route');
        const { page } = await ask<{ page: Page }>(context.user, POST, '/api/pages', { method: 'POST', body: { action: 'create', name, icon: icon || 'lucide:LayoutGrid' } });
        return { result: { created: page.name, id: page.id, widgets: page.widgets.map(({ id, type, x, y, w, h }) => ({ id, type, x, y, w, h })) }, undo: remember({ kind: 'page-added', id: page.id }) };
      } };
    },
  },
  {
    name: 'rename_page', title: 'Rename a page', actions: ['dashboard.page'], description: 'Changes the name or the icon of a page.', properties: { ...PAGE, name: { type: 'string', description: 'Its new name.' }, icon: { type: 'string', description: 'Its new icon, such as lucide:Server.' } }, required: ['page'],
    async plan(context, args) {
      const page = pageNamed(text(args.page)), name = text(args.name).slice(0, 60), icon = text(args.icon);
      if (!name && !icon) throw new ToolError('Give a name or an icon.');
      if (icon && !/^lucide:[A-Za-z0-9]{1,40}$/.test(icon)) throw new ToolError('An icon looks like lucide:Server.');
      return { action: 'dashboard.page', about: [say(context, page.name), name].filter(Boolean).join(' → '), touches: everyName(page.name), run: async () => { const { undo } = await savePage(context, pageNamed(page.id), { ...page, ...(name ? { name } : {}), ...(icon ? { icon } : {}) }); return { result: 'Done.', undo }; } };
    },
  },
  {
    name: 'delete_page', title: 'Delete a page', actions: ['dashboard.deletePage'], description: 'Deletes a page and its widgets. Always asked to a person.', properties: PAGE, required: ['page'],
    async plan(context, args) {
      const page = pageNamed(text(args.page));
      return { action: 'dashboard.deletePage', about: say(context, page.name), touches: everyName(page.name), run: async () => {
        const { DELETE } = await import('@/app/api/pages/route'), before = pageNamed(page.id);
        await ask(context.user, DELETE as (request: NextRequest) => Promise<Response>, `/api/pages?id=${encodeURIComponent(page.id)}`, { method: 'DELETE' });
        return { result: `"${english(page.name)}" was deleted.`, undo: remember({ kind: 'page', page: before }) };
      } };
    },
  },
  {
    name: 'add_widget', title: 'Add a widget', actions: ['dashboard.widget'], description: 'Adds a widget to a page. Without x and y it takes the first free place. list_widget_types says which exist and which have something to show here ("ready"). Its height follows its content: leave room, or let it be placed.',
    properties: { ...PAGE, type: { type: 'string', description: 'Its type, from list_widget_types.' }, title: { type: 'string', description: 'A title of its own.' }, ...PLACE, settings: SETTINGS }, required: ['page', 'type'],
    async plan(context, args) {
      const page = pageNamed(text(args.page)), type = text(args.type), entry = getWidgetCatalogEntry(type);
      if (!entry || entry.internal) throw new ToolError(`Unknown type "${type}": see list_widget_types.`);
      if (placementProblem(readPagesDocument(), page, type)) throw new ToolError(`"${type}" is there already, and only one is allowed.`);
      const settings = safeSettings(context, type, args.settings);
      if (type === 'service-category' && !settings.categoryId) throw new ToolError('A service-category needs settings.categoryId (list_services gives the categories).');
      const { sizes } = entry.grid, title = text(args.title).slice(0, 80);
      return { action: 'dashboard.widget', about: `${say(context, page.name)} · ${title || say(context, entry.nameKey)}`, touches: everyName(page.name), run: async () => {
        const before = pageNamed(page.id);
        let widget = newWidgetInstance(type, { ...settings, ...(title ? { customTitle: title } : {}) }, before);
        const w = args.w === undefined ? widget.w : [...sizes].sort((a, b) => Math.abs(a - Number(args.w)) - Math.abs(b - Number(args.w)))[0];
        widget = args.x === undefined && args.y === undefined ? (w === widget.w ? widget : { ...newWidgetInstance(type, widget.settings, { widgets: before.widgets }), id: widget.id, w, x: 0, y: before.widgets.reduce((bottom, item) => Math.max(bottom, item.y + item.h), 0) }) : { ...widget, w, x: Math.min(GRID_COLUMNS - w, Number(args.x ?? 0)), y: Number(args.y ?? 0) };
        const { page: saved, undo } = await savePage(context, before, place({ ...before, widgets: [...before.widgets, widget] }, widget)), { id, x, y, h } = saved.widgets.find(item => item.id === widget.id)!;
        return { result: { added: type, id, x, y, w, h }, undo };
      } };
    },
  },
  {
    name: 'change_widget', title: 'Move or set up a widget', actions: ['dashboard.widget'], description: 'Moves, resizes, renames or sets up a widget. What is not given stays. Settings are added to those it has; null takes one away. A locked widget does not move.',
    properties: { ...PAGE, widget: { type: 'string', description: 'Its id, from show_dashboard.' }, title: { type: 'string', description: 'Its title; empty for its usual one.' }, ...PLACE, settings: SETTINGS }, required: ['page', 'widget'],
    async plan(context, args) {
      const page = pageNamed(text(args.page)), widget = widgetOf(page, text(args.widget)), settings = safeSettings(context, widget.type, args.settings), moves = args.x !== undefined || args.y !== undefined || args.w !== undefined;
      if (moves && isLocked(widget)) throw new ToolError('This widget is locked in place: a person unlocks it in edit mode.');
      return { action: 'dashboard.widget', about: `${say(context, page.name)} · ${sayWidget(context, widget)}`, touches: [...everyName(page.name), text(widget.settings.customTitle), ...everyName(nameKey(widget))], run: async () => {
        const before = pageNamed(page.id), current = widgetOf(before, widget.id), sizes = getWidgetCatalogEntry(current.type)?.grid.sizes ?? [current.w];
        const w = args.w === undefined ? current.w : [...sizes].sort((a, b) => Math.abs(a - Number(args.w)) - Math.abs(b - Number(args.w)))[0];
        const next = { ...current, w, x: Math.min(GRID_COLUMNS - w, Number(args.x ?? current.x)), y: Number(args.y ?? current.y), settings: Object.fromEntries(Object.entries({ ...current.settings, ...settings, ...(args.title === undefined ? {} : { customTitle: text(args.title).slice(0, 80) }) }).filter(([, value]) => value !== null)) as WidgetSettings };
        const changed = updateWidget(before, widget.id, () => next), { page: saved, undo } = await savePage(context, before, moves ? place(changed, next) : changed), { x, y, h } = widgetOf(saved, widget.id);
        return { result: { id: widget.id, x, y, w, h }, undo };
      } };
    },
  },
  {
    name: 'arrange_page', title: 'Arrange a page', actions: ['dashboard.widget'], description: 'Places several widgets of a page at once, in one change. Those not named stay where they are; overlaps are pushed down.',
    properties: { ...PAGE, places: { type: 'array', description: 'Where each goes: [{"widget": id, "x": 0-23, "y": row, "w": 1-24}, …].' } }, required: ['page', 'places'],
    async plan(context, args) {
      const page = pageNamed(text(args.page)), places = (args.places as unknown[]).map(item => {
        const { widget, x, y, w } = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>, current = widgetOf(page, String(widget));
        if (isLocked(current)) throw new ToolError(`${titleOf(current)} is locked in place.`);
        for (const [name, value, most] of [['x', x, 23], ['y', y, 20000], ['w', w, 24]] as const) if (value !== undefined && (!Number.isInteger(value) || (value as number) < (name === 'w' ? 1 : 0) || (value as number) > most)) throw new ToolError(`"${name}" must be a whole number up to ${most}.`);
        return { id: current.id, x: x as number | undefined, y: y as number | undefined, w: w as number | undefined };
      });
      if (!places.length || places.length > 100) throw new ToolError('Give between 1 and 100 places.');
      return { action: 'dashboard.widget', about: `${say(context, page.name)} · ${places.length}`, touches: everyName(page.name), run: async () => {
        const before = pageNamed(page.id), locked = lockedIds(before.widgets), wanted = new Map(places.map(item => [item.id, item]));
        let widgets = before.widgets.map(widget => {
          const to = wanted.get(widget.id); if (!to) return widget;
          const sizes = getWidgetCatalogEntry(widget.type)?.grid.sizes ?? [widget.w], w = to.w === undefined ? widget.w : [...sizes].sort((a, b) => Math.abs(a - to.w!) - Math.abs(b - to.w!))[0];
          return { ...widget, w, x: Math.min(GRID_COLUMNS - w, to.x ?? widget.x), y: to.y ?? widget.y };
        });
        const first = [...widgets].filter(widget => wanted.has(widget.id)).sort((a, b) => a.y - b.y || a.x - b.x)[0];
        widgets = pushOverlaps(clearOfLocked(widgets, first.id, locked), first.id, locked);
        const { page: saved, undo } = await savePage(context, before, { ...before, widgets });
        return { result: { page: english(saved.name), widgets: saved.widgets.filter(widget => !widget.hidden).map(({ id, type, x, y, w, h }) => ({ id, type, x, y, w, h })) }, undo };
      } };
    },
  },
  {
    name: 'remove_widget', title: 'Remove a widget', actions: ['dashboard.remove'], description: 'Takes a widget off a page. What it shows is not deleted.', properties: { ...PAGE, widget: { type: 'string', description: 'Its id, from show_dashboard.' } }, required: ['page', 'widget'],
    async plan(context, args) {
      const page = pageNamed(text(args.page)), widget = widgetOf(page, text(args.widget));
      if (isLastRequiredWidget(page, widget.id)) throw new ToolError('A page keeps its menu and its buttons.');
      if (isLocked(widget)) throw new ToolError('This widget is locked in place: a person unlocks it in edit mode.');
      return { action: 'dashboard.remove', about: `${say(context, page.name)} · ${sayWidget(context, widget)}`, touches: [...everyName(page.name), text(widget.settings.customTitle), ...everyName(nameKey(widget))], run: async () => { const before = pageNamed(page.id), { undo } = await savePage(context, before, removeWidget(before, widget.id)); return { result: 'Removed.', undo }; } };
    },
  },
  {
    name: 'add_service', title: 'Add a service', actions: ['dashboard.service'], description: 'Adds a service (a name, its address, its logo) to a category of the dashboard, creating the category when it does not exist.',
    properties: { category: { type: 'string', description: 'The category, by title.' }, name: { type: 'string', description: 'The service\'s name.' }, address: { type: 'string', description: 'Its address on the network, http:// or https://.' } }, required: ['category', 'name', 'address'],
    async plan(context, args) {
      const wanted = text(args.category).slice(0, 60), name = text(args.name).slice(0, 60), address = text(args.address);
      let url: URL;
      try { url = new URL(address); } catch { throw new ToolError('The address must begin with http:// or https://.'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new ToolError('The address must begin with http:// or https://, without a password.');
      return { action: 'dashboard.service', about: `${wanted} · ${name}`, touches: [wanted, name], run: async () => {
        const { POST } = await import('@/app/api/config/route');
        const found = (context.config.categories ?? []).find(category => category.title.toLowerCase() === wanted.toLowerCase() && !category.isSecret);
        const category = found ?? await ask<{ id: string; title: string }>(context.user, POST, '/api/config', { method: 'POST', body: { type: 'category', title: wanted, emoji: 'lucide:Folder' } });
        const service = await ask<{ id: string }>(context.user, POST, '/api/config', { method: 'POST', body: { type: 'service', categoryId: category.id, name, localUrl: address } });
        return { result: { service: service.id, category: category.title, categoryId: category.id, ...(found ? {} : { note: 'New category: show it on a page with add_widget, type service-category.' }) }, undo: remember({ kind: 'service-added', id: service.id }) };
      } };
    },
  },
  {
    name: 'create_theme', title: 'Create a theme', actions: ['appearance.theme'], description: 'Makes a theme from one colour, or from all of them. It is only added to the themes: use_theme puts it on. Text that would not be readable is corrected.',
    properties: { name: { type: 'string', description: 'Its name.' }, accent: { type: 'string', description: 'The colour it is built from, #rrggbb.' }, light: { type: 'boolean', description: 'A light theme rather than a dark one.' }, tint: { type: 'integer', description: 'How much the surfaces take the colour, 0 to 100 (40 by default).', minimum: 0, maximum: 100 }, colors: { type: 'object', description: `Colours chosen one by one, over those worked out: ${THEME_COLORS.join(', ')} (#rrggbb).` } }, required: ['name', 'accent'],
    async plan(context, args) {
      const name = text(args.name).slice(0, 60), accent = text(args.accent).toLowerCase(), own = (args.colors ?? {}) as Record<string, unknown>;
      if (!isHex(accent)) throw new ToolError('"accent" must be a colour like #5fd3e6.');
      const wrong = Object.entries(own).find(([key, value]) => !(THEME_COLORS as readonly string[]).includes(key) || !isHex(value));
      if (wrong) throw new ToolError(`"${wrong[0]}" is not a colour of a theme, or not written #rrggbb.`);
      if (themesOf(context).length >= CUSTOM_THEME_LIMIT) throw new ToolError(`There are ${CUSTOM_THEME_LIMIT} themes already: a person has to remove one.`);
      const drawn = { ...themeFromColor(accent, args.light === true, Number(args.tint ?? 40) / 100), ...own } as CustomTheme['colors'], colors = themeProblems(drawn).length ? mendTheme(drawn) : drawn;
      return { action: 'appearance.theme', about: name, run: async () => {
        const before = readCustomThemes((await import('@/lib/config')).readConfig().settings?.customThemes), theme: CustomTheme = { id: newThemeId(), name, base: 'nasdash', colors };
        return { result: { created: name, id: theme.id, colors }, undo: await saveSettings(context, { customThemes: before }, { customThemes: [...before, theme] }) };
      } };
    },
  },
  {
    name: 'use_theme', title: 'Change the theme', actions: ['appearance.apply'], description: 'Puts a theme on the dashboard, for everyone. show_appearance lists them.', properties: { theme: { type: 'string', description: 'Its name or id.' } }, required: ['theme'],
    async plan(context, args) {
      const wanted = text(args.theme).toLowerCase(), own = themesOf(context).find(theme => theme.id === wanted || theme.name.toLowerCase() === wanted), shipped = THEMED_WALLPAPERS.find(id => id === wanted);
      const id = own?.id ?? shipped;
      if (!id) throw new ToolError(`No theme named "${args.theme}": see show_appearance.`);
      return { action: 'appearance.apply', about: own?.name ?? id, run: async () => {
        const { settings } = (await import('@/lib/config')).readConfig(), light = own ? isLightColors(own.colors) : LIGHT_THEMES.includes(id);
        return { result: `The dashboard wears ${own?.name ?? id}.`, undo: await saveSettings(context, { theme: settings.theme ?? 'nasdash', mode: settings.mode ?? 'dark', accentColor: settings.accentColor ?? '' }, { theme: id, mode: light ? 'light' : 'dark', accentColor: '' }) };
      } };
    },
  },
  {
    name: 'make_backup', title: 'Back up NasDash', actions: ['upkeep.backup'], description: 'Makes a backup of NasDash\'s own data now (not of the machines).', properties: {},
    async plan(context) {
      return { action: 'upkeep.backup', run: async () => { const { POST } = await import('@/app/api/backups/route'); await ask(context.user, POST, '/api/backups', { method: 'POST' }); return { result: 'NasDash was backed up.' }; } };
    },
  },
];
