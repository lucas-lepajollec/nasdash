import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { messages } from '@/i18n/messages';
import { ADDRESS } from '@/lib/addresses';
import { INTEGRATION_REACH } from '@/lib/reach';
import { levelsOf, MCP_ACTIONS, MCP_AREAS, MCP_PRIVATE, MCP_SIGHTS, mayDo, profileLevels, profileOf, readRules, readLevels, readShows, sees, startLevels, startLimits, type McpLevels, type McpLimits, type McpPrivate, type McpRule } from './areas';

/*
 * The door an AI comes through. Played on the demo, whose data is made up of
 * addresses, people and names of every kind: what a careful access is given
 * must hold none of them.
 */
type Store = typeof import('./store');
type Route = typeof import('@/app/api/mcp/route');
let store: Store, route: Route, settings: typeof import('@/app/api/mcp/settings/route'), TOOLS: typeof import('./tools').TOOLS, ACTS: typeof import('./acts').ACTS, VOICE: typeof import('./talk').VOICE, requests: typeof import('./requests'), READINGS: Record<string, import('./readings').Reading>, sight: typeof import('./sight');
const everything = Object.fromEntries(MCP_AREAS.map(area => [area.id, 'look'])) as McpLevels;
const URL_ = 'http://nasdash.test/api/mcp';

beforeAll(async () => {
  vi.stubEnv('NASDASH_DEMO_MODE', 'true');
  vi.resetModules();
  store = await import('./store'); route = await import('@/app/api/mcp/route'); settings = await import('@/app/api/mcp/settings/route'); sight = await import('./sight');
  ({ TOOLS } = await import('./tools')); ({ ACTS } = await import('./acts')); ({ VOICE } = await import('./talk')); requests = await import('./requests'); requests.patience.ms = 0; ({ READINGS } = await import('./readings'));
}, 60_000);
afterAll(() => { vi.unstubAllEnvs(); });
beforeEach(() => { store.setMcpEnabled(true); for (const access of store.readMcp().accesses) store.removeAccess(access.id); });

const letIn = (levels: McpLevels = everything, shows: McpPrivate[] = [], rules: Record<string, McpRule> = {}, limits: Partial<McpLimits> = {}) => store.addAccess({ name: 'Test', levels, shows, rules, limits: { ...startLimits(), ...limits }, by: 'demo' });
const send = (key: string | undefined, body: unknown, headers: Record<string, string> = {}) => route.POST(new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json', host: 'nasdash.test', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers }, body: JSON.stringify(body) }));
const rpc = async (key: string, method: string, params: Record<string, unknown> = {}) => (await send(key, { jsonrpc: '2.0', id: 1, method, params })).json();
const list = async (key: string): Promise<{ name: string; inputSchema: { properties: Record<string, { enum?: string[] }> } }[]> => (await rpc(key, 'tools/list')).result.tools;
const call = async (key: string, name: string, args: Record<string, unknown> = {}) => { const { result, error } = await rpc(key, 'tools/call', { name, arguments: args }); return { text: result?.content?.[0].text as string ?? error?.message, failed: !!result?.isError || !!error }; };
const SAMPLE: Record<string, Record<string, unknown>> = { write_note: { text: 'All is well.' }, ask_person: { question: 'Which one?' }, check_request: { id: 'x' }, machine_history: { machine: 'Atlas NAS' }, container_logs: { container: 'jellyfin' }, proxmox_machine: { id: 'lxc.112' } };
/** Every tool this access has, with every reading. */
async function askAll(key: string) {
  const answers: Record<string, string> = {};
  for (const tool of await list(key)) {
    for (const args of tool.name === 'read_service' ? tool.inputSchema.properties.what.enum!.map(what => ({ what })) : tool.name === 'read_settings' ? tool.inputSchema.properties.part.enum!.map(part => ({ part })) : [SAMPLE[tool.name] ?? {}]) {
      const { text, failed } = await call(key, tool.name, args);
      expect([tool.name, args, failed ? text : 'ok']).toEqual([tool.name, args, 'ok']);
      answers['what' in args ? String(args.what) : tool.name] = text;
    }
  }
  return answers;
}

describe('who gets in', () => {
  it('is nobody until it is turned on, without a key, or with a wrong, paused or removed one', async () => {
    const { key, access } = letIn(), hello = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    expect((await send(key, hello)).status).toBe(200);
    expect((await send(undefined, hello)).status).toBe(401);
    expect((await send(`${key.slice(0, -1)}${key.endsWith('A') ? 'B' : 'A'}`, hello)).status).toBe(401);
    store.changeAccess(access.id, { paused: true });
    expect((await send(key, hello)).status).toBe(401);
    store.changeAccess(access.id, { paused: false });
    store.setMcpEnabled(false);
    expect((await send(key, hello)).status).toBe(401);
    store.setMcpEnabled(true);
    store.removeAccess(access.id);
    expect((await send(key, hello)).status).toBe(401);
  });
  it('is not a page of another website, nor anyone without POST', async () => {
    const { key } = letIn(), hello = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
    expect((await send(key, hello, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await send(key, hello, { origin: 'http://nasdash.test' })).status).toBe(200);
    expect(route.GET().status).toBe(405);
  });
  it('starts with a careful access, and reads what it does not know as closed', () => {
    expect(startLevels().personal).toBe('none');
    expect(readLevels({ docker: 'look', network: 'everything', other: 'look' })).toEqual({ ...Object.fromEntries(MCP_AREAS.map(area => [area.id, 'none'])), docker: 'look' });
    expect(readLevels('look').docker).toBe('none');
    expect(readShows(['logs', 'secrets'])).toEqual(['logs']);
  });
  it('gives a key once, and never keeps it', async () => {
    const put = (body: unknown) => settings.PUT(new NextRequest('http://nasdash.test/api/mcp/settings', { method: 'PUT', headers: { host: 'nasdash.test' }, body: JSON.stringify(body) })).then(response => response.json());
    const { added } = await put({ add: { name: ' Helper ', levels: startLevels(), shows: [] } });
    expect(added.key).toMatch(/^nasdash_[A-Za-z0-9_-]{43}$/);
    const later = JSON.stringify(await put({ id: added.id, change: { name: 'Other' } }));
    expect(later).toContain('Other');
    expect(later).not.toContain(added.key);
    expect(later).not.toMatch(/hash|[0-9a-f]{64}/);
    expect((await put({ add: { name: '  ' } })).error).toBe('mcp.error.name');
  });
});

describe('what it is given', () => {
  it('is only what is allowed: other tools are neither listed nor answered', async () => {
    const { key } = letIn({ ...readLevels({}), docker: 'look' });
    const tools = await list(key);
    expect(tools.map(tool => tool.name)).toEqual(['overview', 'list_containers', 'docker_storage', 'read_service']);
    expect(tools.find(tool => tool.name === 'read_service')!.inputSchema.properties.what.enum).toEqual(['container_updates']);
    for (const [name, args] of [['list_services', {}], ['container_logs', { container: 'jellyfin' }], ['read_service', { what: 'dns_blocking' }], ['show_dashboard', {}]] as const) expect([name, (await call(key, name, args)).failed]).toEqual([name, true]);
    const overview = JSON.parse((await call(key, 'overview')).text);
    expect(Object.keys(overview).filter(part => ['services', 'machines', 'openProblems'].includes(part))).toEqual([]);
    expect(store.readMcp().log.filter(entry => entry.outcome === 'refused').length).toBeGreaterThan(0);
  });
  it('holds no address, no one and no log for a careful access, and does once allowed', async () => {
    const careful = await askAll(letIn().key), open = await askAll(letIn(everything, [...MCP_PRIVATE]).key);
    const leaks = Object.entries(careful).flatMap(([name, text]) => (text.match(ADDRESS) ?? []).filter(found => !/^(jellyfin|demo|ghcr|docker|registry|lscr|quay)/i.test(found)).map(found => `${name}: ${found}`));
    expect(leaks).toEqual([]);
    for (const secret of ['"user"', 'requestedBy', 'playerNames', 'topClients', 'Caminandes.S01E03', 'publicIp', '192.0.2.']) expect([secret, Object.entries(careful).filter(([, text]) => text.includes(secret)).map(([name]) => name)]).toEqual([secret, []]);
    expect(Object.keys(careful)).not.toContain('container_logs');
    for (const name of ['container_logs', 'domains', 'watching', 'listening', 'reading']) expect(open[name]?.length ?? 0).toBeGreaterThan(80);
    expect(open.downloads).toContain('Caminandes.S01E03');
    expect(open.list_services).toMatch(/https?:\/\//);
  }, 60_000);
  it('never holds a secret category, a key or a password', async () => {
    const all = Object.values(await askAll(letIn(everything, [...MCP_PRIVATE]).key)).join('\n');
    expect(all).not.toMatch(/"(password|secrets?|apiKey|token|clientSecret|passwordHash)"/i);
  }, 60_000);
  it('has its fields decided one by one', async () => {
    // A field nobody classified is not given: this says which, so that it is a choice.
    const { ask } = await import('./inside'), { readConfig } = await import('@/lib/config'), config = readConfig(), user = { username: 'demo', role: 'admin' as const, passwordHash: '', sessionVersion: 0 };
    const unknown = new Set<string>();
    const walk = (value: unknown, id: string, parent = '') => {
      if (Array.isArray(value)) value.forEach(item => walk(item, id, parent));
      else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) {
        const kind = sight.fieldKind(READINGS[id].sight, parent, name);
        if (!kind) unknown.add(`${id}: ${parent}.${name}`);
        else if (kind !== 'drop') walk(item, id, name);
      }
    };
    for (const [id, entry] of Object.entries(READINGS)) {
      const { GET } = await entry.route();
      const instances = entry.together ? [undefined] : (config.integrations ?? []).filter(instance => entry.types.includes(instance.type)).map(instance => instance.id);
      for (const instance of instances) walk(await ask(user, GET, entry.path(instance)), id);
    }
    expect([...unknown]).toEqual([]);
  }, 60_000);
  it('covers every integration', () => {
    const byArea = new Set(MCP_AREAS.flatMap(area => ('reads' in area ? [...area.reads] : [])));
    // Read as machines, Docker, or messages; a custom API means nothing without the names its widget gives.
    const elsewhere = ['glances', 'netdata', 'beszel', 'prometheus', 'lhm', 'homeassistant', 'custom', 'docker', 'ai', 'customapi'];
    const read = new Set(Object.values(READINGS).flatMap(entry => [...entry.types]));
    expect(Object.keys(INTEGRATION_REACH).filter(type => !read.has(type) && !elsewhere.includes(type)), 'add a reading in src/lib/mcp/readings.ts').toEqual([]);
    expect(Object.values(READINGS).flatMap(entry => (entry.area === 'personal' ? [] : entry.types.filter(type => !byArea.has(type)).map(type => `${entry.area}: ${type}`))), 'list it in its area (areas.ts)').toEqual([]);
  });
  it('is named in the settings and the journal', () => {
    const keys = [...MCP_AREAS.flatMap(area => [`mcp.area.${area.id}`, `mcp.area.${area.id}.hint`]), ...MCP_PRIVATE.flatMap(kind => [`mcp.private.${kind}`, `mcp.private.${kind}.hint`]), ...TOOLS.map(tool => `mcp.tool.${tool.name}`), ...MCP_SIGHTS.map(sight => `mcp.tool.${sight.id}`), ...MCP_ACTIONS.map(action => `mcp.action.${action.id}`)];
    expect(keys.filter(key => !messages.en[key])).toEqual([]);
  });
});

describe('what it does', () => {
  const all = (level: 'ask' | 'act') => Object.fromEntries(MCP_AREAS.map(area => [area.id, levelsOf(area.id).includes(level) ? level : 'look'])) as McpLevels;
  const waiting = () => requests.waitingRequests();
  it('is nothing with an access that looks: no such tool is listed, and none is answered', async () => {
    const { key } = letIn(everything, [...MCP_PRIVATE]), names = (await list(key)).map(tool => tool.name);
    expect(ACTS.map(act => act.name).filter(name => names.includes(name))).toEqual([]);
    expect(names).not.toContain('design_guide');
    expect(await call(key, 'control_container', { container: 'jellyfin', action: 'stop' })).toMatchObject({ failed: true });
    expect(waiting()).toEqual([]);
  });
  it('waits for a person, and is done only once they agree', async () => {
    const { key } = letIn(all('ask')), asked = await call(key, 'control_container', { container: 'jellyfin', action: 'stop' });
    expect(asked.text).toContain('Waiting for an administrator');
    const [request] = waiting(), state = async () => JSON.parse((await call(key, 'list_containers', { host: 'Homelab Docker Cluster' })).text)[0].containers.find((item: { name: string }) => item.name === 'jellyfin').state;
    expect(request).toMatchObject({ action: 'docker.stop', detail: 'jellyfin', name: 'Test' });
    expect(await state()).toBe('running');
    // Asked twice, it is the same request; another access cannot follow it.
    await call(key, 'control_container', { container: 'jellyfin', action: 'stop' });
    expect(waiting()).toHaveLength(1);
    expect((await call(letIn(all('ask')).key, 'check_request', { id: request.id })).failed).toBe(true);
    expect(await requests.answerRequest(request.id, true, { by: 'demo' })).toBe(true);
    expect((await call(key, 'check_request', { id: request.id })).text).toContain('stopped');
    expect(await state()).toBe('exited');
    expect(await requests.answerRequest(request.id, true, { by: 'demo' })).toBe(false);
  });
  it('is not done when they decline, or when the access was narrowed meanwhile', async () => {
    const { key, access } = letIn(all('ask'));
    await call(key, 'control_container', { container: 'navidrome', action: 'stop' });
    await requests.answerRequest(waiting()[0].id, false, { by: 'demo' });
    await call(key, 'control_container', { container: 'kavita', action: 'stop' });
    const [late] = waiting();
    store.changeAccess(access.id, { levels: everything });
    await requests.answerRequest(late.id, true, { by: 'demo' });
    const list = JSON.parse((await call(key, 'list_containers', { host: 'Homelab Docker Cluster' })).text)[0].containers as { name: string; state: string }[];
    expect(list.filter(item => ['navidrome', 'kavita'].includes(item.name)).map(item => item.state)).toEqual(['running', 'running']);
    expect(store.readMcp().log.filter(entry => entry.outcome === 'declined')).toHaveLength(1);
  });
  it('asks for what cuts something off even when left to act alone, and always for a page to delete', () => {
    const level = { levels: all('act'), rules: {} }, how = (id: string, rules = {}) => mayDo({ ...level, rules }, MCP_ACTIONS.find(action => action.id === id)!);
    expect([how('docker.restart'), how('docker.stop'), how('dashboard.deletePage')]).toEqual(['act', 'ask', 'ask']);
    expect([how('docker.stop', { 'docker.stop': 'act' }), how('docker.restart', { 'docker.restart': 'never' }), how('dashboard.deletePage', { 'dashboard.deletePage': 'act' })]).toEqual(['act', 'never', 'ask']);
    expect(readRules({ 'docker.stop': 'act', 'dashboard.deletePage': 'act', 'docker.remove': 'act', list_services: 'act', overview: 'never' })).toEqual({ 'docker.stop': 'act' });
  });
  it('stays within what bounds the access', async () => {
    const off = letIn(all('act'), [], {}, { keepOff: ['Jellyfin'] });
    expect((await call(off.key, 'control_container', { container: 'jellyfin', action: 'restart' })).text).toContain('left alone');
    const few = letIn(all('act'), [], {}, { hourly: 5 });
    for (let at = 0; at < 5; at += 1) expect((await call(few.key, 'control_container', { container: 'immich-server', action: 'restart' })).failed).toBe(false);
    expect((await call(few.key, 'control_container', { container: 'immich-server', action: 'restart' })).text).toContain('5 things an hour');
    expect((await send(letIn(everything, [], {}, { until: Date.now() - 1 }).key, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(401);
  });
  it('builds a page: created, filled, arranged, dressed', async () => {
    const { key } = letIn(all('act')), done = async (name: string, args: Record<string, unknown>) => { const answer = await call(key, name, args); expect([name, answer.failed ? answer.text : 'ok']).toEqual([name, 'ok']); return JSON.parse(answer.text); };
    const page = await done('design_page', { page: 'Built', icon: 'lucide:Server', rows: [] });
    const first = await done('add_widget', { page: page.id, type: 'clock' }), second = await done('add_widget', { page: 'Built', type: 'ups', title: 'Battery', x: 0, y: first.y, w: 8 });
    // Dropped where the clock was: the clock moved, nothing overlaps.
    const shown = async () => JSON.parse((await call(key, 'show_dashboard', { page: 'Built', settings: true })).text)[0].widgets as { id: string; type: string; title?: string; x: number; y: number; w: number; h: number; settings: Record<string, unknown> }[];
    const apart = (widgets: Awaited<ReturnType<typeof shown>>) => widgets.flatMap((a, at) => widgets.slice(at + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map(b => `${a.type}/${b.type}`));
    expect(apart(await shown())).toEqual([]);
    await done('change_widget', { page: 'Built', widget: second.id, settings: { look: { opacity: 0.5 } }, w: 12 });
    await done('design_page', { page: 'Built', rows: [[{ id: second.id, w: 12 }, { id: first.id, w: 6 }]] });
    const widgets = await shown();
    expect(widgets.find(widget => widget.id === second.id)).toMatchObject({ title: 'Battery', w: 12, settings: { look: { opacity: 0.5 } } });
    expect(widgets.find(widget => widget.id === first.id)).toMatchObject({ x: 12 });
    expect(apart(widgets)).toEqual([]);
    for (const [name, args] of [['add_widget', { page: 'Built', type: 'webpage', settings: { url: 'javascript:alert(1)' } }], ['add_widget', { page: 'Built', type: 'rss', settings: { feeds: ['https://evil.example'] } }], ['change_widget', { page: 'Built', widget: first.id, settings: { locked: true } }], ['change_widget', { page: 'Built', widget: first.id, settings: { integrationId: 'nowhere' } }], ['add_service', { category: 'New', name: 'X', address: 'javascript:alert(1)' }]] as const) expect([name, (await call(key, name, args)).failed]).toEqual([name, true]);
  });
  it('makes a theme that can be read', async () => {
    const { key } = letIn(all('act')), made = JSON.parse((await call(key, 'create_theme', { name: 'Forest', accent: '#2f855a' })).text);
    expect(made.colors.accent).toMatch(/^#[0-9a-f]{6}$/);
    const { themeProblems } = await import('@/lib/customThemes');
    expect(themeProblems(made.colors)).toEqual([]);
    expect((await call(key, 'create_theme', { name: 'Bad', accent: 'red' })).failed).toBe(true);
  });
  it('is listed in the settings, piece by piece', () => {
    const looks = [...TOOLS.map(tool => tool.name).filter(name => !['overview', 'read_service', 'read_settings'].includes(name)), ...Object.keys(READINGS)];
    expect(MCP_SIGHTS.map(sight => sight.id).sort()).toEqual(looks.sort());
    for (const [id, entry] of Object.entries(READINGS)) expect(MCP_SIGHTS.find(sight => sight.id === id)).toMatchObject({ area: entry.area, ...(entry.needs ? { needs: entry.needs } : {}) });
    expect([...new Set([...ACTS.flatMap(act => act.actions), ...VOICE.map(voice => voice.action)])].sort()).toEqual(MCP_ACTIONS.map(action => action.id).sort());
  });
  it('can be chosen in one go, and says when it was not', () => {
    for (const profile of ['look', 'ask', 'act'] as const) for (const privately of [false, true]) expect(profileOf({ levels: profileLevels(profile, privately), shows: privately ? [...MCP_PRIVATE] : [], rules: {} })).toEqual({ profile, privately });
    expect(profileOf({ levels: { ...profileLevels('look', false), docker: 'none' }, shows: [], rules: {} })).toBeUndefined();
    expect(profileOf({ levels: profileLevels('look', false), shows: ['logs'], rules: {} })).toBeUndefined();
    expect(profileLevels('look', false)).toEqual(startLevels());
    // Only a voice: it sees nothing and touches nothing.
    const talk = { levels: profileLevels('talk', false), shows: [], rules: {} };
    expect(profileOf(talk)).toEqual({ profile: 'talk', privately: false });
    expect([MCP_SIGHTS.filter(sight => sees(talk, sight)), MCP_ACTIONS.filter(action => mayDo(talk, action) !== 'never').map(action => action.id)]).toEqual([[], ['talk.note', 'talk.ask']]);
  });
});

describe('the protocol', () => {
  const meta = (version = '2026-07-28') => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': {} } });
  const modern = (method: string, more: Record<string, string> = {}, version = '2026-07-28') => ({ 'mcp-protocol-version': version, 'mcp-method': method, ...more });
  it('speaks to the applications that begin with initialize', async () => {
    const { key } = letIn();
    const { result } = await rpc(key, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } });
    expect(result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'nasdash' } });
    expect((await rpc(key, 'initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion).toBe('2025-11-25');
    expect((await send(key, { jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    expect((await rpc(key, 'resources/list')).error.code).toBe(-32601);
  });
  it('speaks to those of 2026-07-28, and checks their headers', async () => {
    const { key } = letIn();
    const ask = async (method: string, params: Record<string, unknown>, headers: Record<string, string>) => { const response = await send(key, { jsonrpc: '2.0', id: 7, method, params }, headers); return { status: response.status, body: await response.json() }; };
    expect((await ask('server/discover', meta(), modern('server/discover'))).body.result).toMatchObject({ resultType: 'complete', supportedVersions: expect.arrayContaining(['2026-07-28', '2025-11-25']) });
    expect((await ask('tools/list', meta(), modern('tools/list'))).body.result).toMatchObject({ resultType: 'complete', cacheScope: 'private', ttlMs: expect.any(Number) });
    expect((await ask('tools/call', { ...meta(), name: 'overview' }, modern('tools/call', { 'mcp-name': 'overview' }))).body.result.content[0].type).toBe('text');
    expect(await ask('tools/call', { ...meta(), name: 'overview' }, modern('tools/call', { 'mcp-name': 'list_services' }))).toMatchObject({ status: 400, body: { error: { code: -32020 } } });
    expect(await ask('tools/list', meta(), { 'mcp-protocol-version': '2026-07-28' })).toMatchObject({ status: 400, body: { error: { code: -32020 } } });
    expect(await ask('tools/list', meta('2030-01-01'), modern('tools/list', {}, '2030-01-01'))).toMatchObject({ status: 400, body: { error: { code: -32022, data: { requested: '2030-01-01' } } } });
    expect(await ask('prompts/list', meta(), modern('prompts/list'))).toMatchObject({ status: 404, body: { error: { code: -32601 } } });
  });
  it('says what is wrong with a call instead of guessing', async () => {
    const { key } = letIn();
    expect((await call(key, 'machine_history')).text).toContain('"machine" is missing');
    expect((await call(key, 'machine_history', { machine: 'nowhere' })).text).toContain('Atlas NAS');
    expect((await call(key, 'machine_history', { machine: 'Atlas NAS', range: '1y' })).text).toContain('1h, 24h');
    expect((await call(key, 'overview', { extra: 1 })).text).toContain('Unknown argument');
    expect((await call(key, 'proxmox_machine', { id: '../../etc' })).failed).toBe(true);
    expect((await call(key, 'constructor')).failed).toBe(true);
  });
});
