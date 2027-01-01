import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { messages } from '@/i18n/messages';
import type { DashboardConfig } from '@/lib/types';
import { MCP_ACTIONS, MCP_SIGHTS, profileLevels, startLimits } from './areas';
import { ACCENT_PRESENCES, FONTS, ICON_STYLES } from './choices';
import type { ToolContext } from './context';

/*
 * An AI that sets NasDash up: each part of the settings read, changed, and put
 * back as it was. Played on a real data folder, through NasDash's own routes.
 */
vi.mock('@/lib/auth', async original => ({ ...await original<typeof import('@/lib/auth')>(), checkAdmin: () => null, generateToken: () => 'x' }));
vi.mock('./found', async original => ({ ...await original<typeof import('./found')>(), hostsNamed: (_: unknown, name?: string) => [{ id: 'h1', name: 'nas' }, { id: 'h2', name: 'pi' }].filter(host => !name || host.name === name), containersOf: async (_: unknown, host: string) => (host === 'h1' ? [{ id: 'a', names: ['/jellyfin'], image: 'jellyfin' }, { id: 'n', names: ['/nasdash'], image: 'nasdash' }] : [{ id: 'b', names: ['/pihole'], image: 'pihole' }]) }));
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-setup-'));
let setup: typeof import('./setup'), acts: typeof import('./acts'), undo: typeof import('./undo'), config: typeof import('@/lib/config');
const user = { username: 'admin', role: 'admin' as const, passwordHash: '', sessionVersion: 0 };
const here = (): ToolContext => ({ access: { id: 'x', name: 'Helper', levels: profileLevels('act', true), shows: ['addresses', 'people', 'logs'], rules: {}, limits: startLimits(), paused: false, by: 'admin', createdAt: 0 }, user, config: config.readConfig(), connected: new Set(), address: '' });
const plan = (name: string, args: Record<string, unknown>) => acts.ACTS.find(act => act.name === name)!.plan(here(), args);
const change = (part: string, values: Record<string, unknown>) => plan('change_settings', { part, values });
const settings = () => config.readConfig().settings, categories = () => config.readConfig().categories;
/** Does it, looks, puts it back: what was there before is there again. */
async function andBack(deed: Promise<Awaited<ReturnType<typeof plan>>>, look: () => void, what: () => unknown) {
  const before = JSON.parse(JSON.stringify(what() ?? null)), { run } = await deed, { undo: id } = await run();
  look();
  expect(undo.putBack(id!, user)).toBe(true);
  expect(JSON.parse(JSON.stringify(what() ?? null))).toEqual(before);
}

beforeAll(async () => {
  vi.stubEnv('NASDASH_DATA_DIR', folder);
  vi.stubEnv('NASDASH_DEMO_MODE', '');
  vi.resetModules();
  config = await import('@/lib/config'); setup = await import('./setup'); acts = await import('./acts'); undo = await import('./undo');
  const service = (id: string, name: string) => ({ id, name, logo: '', localUrl: `http://192.0.2.1/${id}` });
  config.writeConfig({ ...config.readConfig(), categories: [{ id: 'media', title: 'Media', emoji: '📁', order: 0, services: [service('jf', 'Jellyfin'), service('sn', 'Sonarr')] }, { id: 'lab', title: 'Lab', emoji: '📁', order: 1, services: [service('pv', 'Proxmox')] }, { id: 'secret', title: 'Hidden', emoji: '📁', order: 2, isSecret: true, services: [service('bank', 'Bank')] }], devices: [{ id: 'nas', name: 'NAS', icon: '🖥️', host: '192.0.2.1' }] } as DashboardConfig);
}, 60_000);
afterAll(() => { vi.unstubAllEnvs(); fs.rmSync(folder, { recursive: true, force: true }); });

describe('the settings an AI is offered', () => {
  it('are those of the settings window, each part named for whoever agrees', async () => {
    const source = (file: string) => fs.readFileSync(path.join(process.cwd(), 'src/components', file), 'utf8'), window = source('modals/settings/tabs/CalmeAppearance.tsx'), emoji = source('shared/Emoji.tsx');
    for (const font of FONTS) expect(window).toContain(`'${font}'`);
    for (const presence of ACCENT_PRESENCES) expect(window).toContain(`'${presence}'`);
    for (const style of ICON_STYLES) expect(emoji).toContain(`'${style}'`);
    for (const [id, part] of Object.entries(setup.PARTS)) {
      expect(messages.en[`mcp.part.${id}`], id).toBeTruthy();
      expect(MCP_ACTIONS.some(action => action.id === part.action) && MCP_SIGHTS.some(sight => sight.id === part.sight), id).toBe(true);
      expect(await setup.readPart(here(), id as never)).toMatchObject({ now: expect.anything(), how: expect.anything() });
    }
    // Said in the language of the dashboard, never a key left as it is.
    const { changes } = await change('appearance', { mode: 'light', accent: '#336699', accentPresence: 'strong', wallpaper: 'valley', wallpaperColors: 'nord', veil: 20, cards: 70, blur: 12, corners: 10, softEdges: 4, outlines: false, font: 'Inter', icons: 'lucide', phoneWallpaper: 'pond', phoneTheme: 'nord', phoneCards: null, phoneCorners: 8 });
    const general = await change('general', { language: 'fr', title: 'Home', menuStyle: 'pill', menuIcons: false, menuPerLine: 3, menuShown: 4, buttonsStyle: 'bar', serviceDots: 'all', serviceLatency: true, clockDesign: 'glow', timeZone: 'Europe/Paris', weatherStyle: 'minimal' });
    for (const { text } of [...changes!, ...general.changes!]) expect(messages.en[text] ?? text, text).not.toMatch(/\b(settings|pages|mcp|widget|wallpaper)\.[a-z]+\.?[a-zA-Z.]*/);
    expect(changes!.map(({ text }) => text)).toEqual(expect.arrayContaining(['Wallpaper: Valley', 'Card opacity: 70 %']));
  });
  it('are changed, and put back', async () => {
    await andBack(change('appearance', { wallpaper: 'valley', cards: 70, accent: '#336699', outlines: false }), () => expect(settings()).toMatchObject({ backgroundImage: '/wallpapers/scenes/valley/', cardOpacity: 0.7, accentColor: '#336699', hideOutlines: true }), settings);
    const pages = (await setup.readPart(here(), 'general')).now as { pages: string[] }, last = pages.pages.at(-1)!;
    await andBack(change('general', { pages: [last], menuStyle: 'pill', menuGroups: [{ name: 'Lab', pages: [last] }] }), () => { expect(settings().pageMenu).toMatchObject({ style: 'pill', groups: [{ name: 'Lab' }] }); expect(settings().tabOrder).toHaveLength(pages.pages.length); }, settings);
    await andBack(change('weather', { add: [{ name: 'Lyon', lat: 45.76, lon: 4.84 }] }), () => expect(settings().activeWeatherLocationId).toBe(settings().weatherLocations?.[0].id), settings);
    await andBack(change('markets', { add: [{ symbol: 'BTC-USD', kind: 'crypto' }] }), () => expect(settings().marketSymbols).toHaveLength(1), settings);
    await andBack(change('machines', { nas: { name: 'Storage', icon: 'lucide:HardDrive' } }), () => expect(config.readConfig().devices?.[0]).toMatchObject({ name: 'Storage', icon: 'lucide:HardDrive', host: '192.0.2.1' }), () => config.readConfig().devices);
    await andBack(change('tasks', { machines: 30, backups: 'daily' }), () => expect(settings().tasks).toMatchObject({ monitoringSeconds: 30, backupSchedule: 'daily' }), settings);
    await andBack(change('docker_buttons', { add: [{ name: 'Evening', action: 'start', containers: ['jellyfin', { container: 'pihole', host: 'pi' }] }] }), () => expect(config.readConfig().dockerActions).toMatchObject([{ name: 'Evening', actionType: 'start', targets: [{ hostId: 'h1', containerName: 'jellyfin' }, { hostId: 'h2', containerName: 'pihole' }] }]), () => config.readConfig().dockerActions ?? []);
    const { readChoices } = await import('@/lib/notifications/store');
    await andBack(change('alerts', { quiet: { enabled: true, from: '23:00' }, rules: { 'machine-disk': { percent: 95 }, 'proxmox-update': { enabled: true } } }), () => expect(readChoices().settings).toMatchObject({ quiet: { enabled: true, from: '23:00', to: '07:00' }, rules: { 'machine-disk': { percent: 95 }, 'proxmox-update': { enabled: true } } }), () => readChoices().settings);
  });
  it('show every address, and take a list piece by piece', async () => {
    const added = await change('bookmarks', { add: [{ title: 'Wiki', url: 'https://wiki.example', folder: 'Docs' }, { title: 'Blog', url: 'https://blog.example', folder: 'docs' }] });
    expect(added.changes?.map(item => item.text)).toEqual(['Docs', 'Wiki · https://wiki.example', 'Blog · https://blog.example']);
    await added.run();
    const [docs, wiki, blog] = settings().bookmarks!;
    expect([docs.kind, wiki.parentId, blog.parentId]).toEqual(['folder', docs.id, docs.id]);
    // The folder goes, its links stay.
    await (await change('bookmarks', { remove: ['Docs'] })).run();
    expect(settings().bookmarks).toMatchObject([{ title: 'Wiki' }, { title: 'Blog' }]);
    expect((await change('feeds', { add: [{ url: 'https://news.example/feed.xml', title: 'News' }] })).changes).toEqual([{ sign: '+', text: 'News · https://news.example/feed.xml' }]);
  });
  it('refuse what means nothing, and what is for a person', async () => {
    const wrong: [string, Record<string, unknown>, string][] = [
      ['appearance', { wallpaper: 'https://evil.example/pixel.png' }, 'name of an added picture'], ['appearance', { customCss: 'body{display:none}' }, 'There is no "customCss"'], ['appearance', { cards: 400 }, '0 to 100'], ['appearance', { __proto__x: 1 }, 'There is no'],
      ['general', { securityMode: 'public' }, 'There is no'], ['general', { pages: ['Nowhere'] }, 'No page named'], ['general', { calendarUrl: 'https://x.example' }, 'There is no'],
      ['feeds', { add: [{ url: 'file:///etc/passwd' }] }, 'http:// or https://'], ['feeds', { add: [{ url: 'https://me:secret@x.example' }] }, 'http:// or https://'], ['bookmarks', { add: [{ title: 'x', url: 'javascript:alert(1)' }] }, 'http://'],
      ['alerts', { rules: { 'ai-request': { enabled: false } } }, 'theirs to choose'], ['alerts', { rules: { 'machine-disk': { percent: 12 } } }, 'percent (70'], ['tasks', { backupsKept: 1 }, 'for a person'],
      ['docker_buttons', { add: [{ name: 'Oops', action: 'stop', containers: ['nasdash'] }] }, 'for a person'], ['docker_buttons', { add: [{ name: 'Oops', action: 'stop', containers: ['nothing'] }] }, 'No container'], ['machines', { nowhere: { name: 'x' } }, 'No machine'],
    ];
    for (const [part, values, said] of wrong) await expect(change(part, values), JSON.stringify(values)).rejects.toThrow(said);
    await (await change('tasks', { backups: 'weekly' })).run();
    await expect(change('tasks', { backups: 'off' })).rejects.toThrow('for a person');
  });
});

describe('the network map', () => {
  const nodes = [{ id: 'box', name: 'Box', kind: 'infra' }, { id: 'nas', machine: 'NAS' }, { id: 'jelly', service: 'Jellyfin', group: 'media' }];
  it('is drawn from what is on the dashboard, and put back', async () => {
    const drawn = await change('network_map', { groups: [{ id: 'media', name: 'Media', kind: 'service' }], nodes, links: [{ from: 'box', to: 'nas', both: true }, { from: 'nas', to: 'media' }], replace: true });
    expect([drawn.action, drawn.also]).toEqual(['dashboard.map', undefined]);
    await andBack(Promise.resolve(drawn), () => expect(settings().networkTopology).toMatchObject({ nodes: [{ id: 'box', type: 'infra' }, { id: 'nas', name: 'NAS', type: 'device', linkedDeviceId: 'nas', ip: '192.0.2.1' }, { id: 'jelly', name: 'Jellyfin', type: 'stdsvc', linkedServiceId: 'jf', groupId: 'media' }], connections: [{ fromId: 'box', toId: 'nas', type: 'bidirectional' }, { fromId: 'nas', toId: 'media' }] }), () => settings().networkTopology?.nodes ?? []);
  });
  it('is completed without being sent again, and asks for each address', async () => {
    await (await change('network_map', { nodes, groups: [{ id: 'media', name: 'Media', kind: 'service' }], links: [{ from: 'nas', to: 'jelly' }], replace: true })).run();
    const more = await change('network_map', { nodes: [{ id: 'dns', name: 'Pi-hole', kind: 'network', ip: '192.0.2.53', port: 80 }], links: [{ from: 'box', to: 'dns' }] });
    expect([more.also, more.changes?.map(item => item.text)]).toEqual([['dashboard.links'], ['Pi-hole · 192.0.2.53:80', '1 ↔']]);
    await more.run();
    await (await change('network_map', { remove: ['media', 'box'] })).run();
    expect([settings().networkTopology?.nodes.map(node => node.id), settings().networkTopology?.connections.length, settings().networkTopology?.nodes.find(node => node.id === 'jelly')?.groupId]).toEqual([['nas', 'jelly', 'dns'], 1, undefined]);
    for (const [values, said] of [[{ links: [{ from: 'nas', to: 'moon' }] }, 'does not'], [{ nodes: [{ id: 'x', service: 'Bank' }] }, 'No service named'], [{ nodes: [{ id: 'x', name: 'X', kind: 'cloud' }] }, '"kind" is'], [{ nodes: [{ id: 'x', name: 'X', kind: 'infra', ip: 'http://evil.example' }] }, 'address or a host name alone']] as const) await expect(change('network_map', values as never)).rejects.toThrow(said);
  });
});

describe('a hidden category', () => {
  it('is hidden on the map too, and an AI that draws it again does not wipe it out', async () => {
    const { config: now } = here(), topology = { nodes: [{ id: 'n1', name: 'Money', type: 'stdsvc' as const, icon: '', linkedServiceId: 'bank' }, { id: 'n2', name: 'bank', type: 'stdsvc' as const, icon: '' }, { id: 'n3', name: 'Box', type: 'infra' as const, icon: '', ip: 'box', ports: [80] }], groups: [{ id: 'g', name: 'Hidden', type: 'stdsvc' as const }], connections: [{ id: 'c', fromId: 'n3', toId: 'n1' }] };
    config.writeConfig({ ...now, settings: { ...now.settings, networkTopology: topology } });
    const read = async (shows: ToolContext['access']['shows']) => { const context = here(); context.access.shows = shows; return (await setup.readPart(context, 'network_map')).now; };
    expect(await read([])).toEqual({ groups: [], nodes: [{ id: 'n3', name: 'Box', kind: 'infra', icon: '' }], links: [] });
    expect(JSON.stringify(await read(['addresses']))).toContain('"ip":"box"');
    for (const values of [{ nodes: [{ id: 'n1', name: 'x', kind: 'service' }] }, { remove: ['g'] }]) await expect(change('network_map', values)).rejects.toThrow();
    const drawn = await change('network_map', { nodes: [{ id: 'nas', machine: 'NAS' }], replace: true });
    expect(drawn.changes).toEqual([{ sign: '-', text: 'Box' }, { sign: '+', text: 'NAS' }]);
    await drawn.run();
    expect(settings().networkTopology?.nodes.map(node => node.id)).toEqual(['n1', 'n2', 'nas']);
  });
});

describe('the services', () => {
  const names = () => categories().map(category => [category.title, category.services.map(service => service.name)]);
  it('are renamed, moved and ordered, and put back', async () => {
    await andBack(plan('change_service', { service: 'Sonarr', name: 'Series', category: 'Lab', position: 1, address: 'https://sonarr.example' }), () => { expect(names()).toEqual([['Media', ['Jellyfin']], ['Lab', ['Series', 'Proxmox']], ['Hidden', ['Bank']]]); expect(categories()[1].services[0].localUrl).toBe('https://sonarr.example'); }, categories);
    await andBack(plan('change_category', { category: 'Lab', title: 'Workshop', icon: 'lucide:Wrench', layout: 'compact', position: 1 }), () => expect([names()[0][0], categories()[0].layout]).toEqual(['Workshop', 'compact']), categories);
    await andBack(plan('change_category', { category: 'Media', order: ['Sonarr'] }), () => expect(names()[0][1]).toEqual(['Sonarr', 'Jellyfin']), categories);
  });
  it('are removed only after a person is asked, hidden ones never named', async () => {
    const gone = await plan('remove_service', { category: 'Media' });
    expect([MCP_ACTIONS.find(action => action.id === gone.action), gone.changes]).toMatchObject([{ always: true }, [{ sign: '-', text: 'Jellyfin' }, { sign: '-', text: 'Sonarr' }]]);
    await andBack(Promise.resolve(gone), () => expect(names().map(([title]) => title)).toEqual(['Lab', 'Hidden']), categories);
    for (const name of ['Bank', 'bank']) await expect(plan('remove_service', { service: name })).rejects.toThrow('No service named');
    await expect(plan('change_category', { category: 'Hidden', title: 'x' })).rejects.toThrow(/Categories: Media, Lab\.$/);
    await expect(plan('change_service', { service: 'Jellyfin', address: 'javascript:alert(1)' })).rejects.toThrow('http://');
  });
});

describe('a page on phones', () => {
  it('has its own order, and keeps its menu', async () => {
    const { readPagesDocument } = await import('@/lib/pages/store'), { HEADER_WIDGET_TYPES } = await import('@/lib/pages/header'), page = () => readPagesDocument().pages[0], own = page().widgets.filter(widget => !HEADER_WIDGET_TYPES.has(widget.type)), menu = page().widgets.find(widget => HEADER_WIDGET_TYPES.has(widget.type))!;
    await andBack(plan('change_page', { page: page().id, phone_order: [own[1].id, own[0].id], phone_hidden: [own[2].id] }), () => expect(page().mobile).toEqual({ order: [own[1].id, own[0].id], hidden: [own[2].id] }), () => page().mobile);
    await expect(plan('change_page', { page: page().id, phone_hidden: [menu.id] })).rejects.toThrow('stay on phones');
    await andBack(plan('change_widget', { page: page().id, widget: own[0].id, lock: true, hidden: true }), () => expect(page().widgets.find(widget => widget.id === own[0].id)).toMatchObject({ hidden: true, settings: { locked: true } }), () => page().widgets);
  });
});
