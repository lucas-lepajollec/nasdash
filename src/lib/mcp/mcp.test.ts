import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { messages } from '@/i18n/messages';
import { ADDRESS } from '@/lib/addresses';
import { INTEGRATION_REACH } from '@/lib/reach';
import { MCP_AREAS, MCP_PRIVATE, readLevels, readShows, startLevels, type McpLevels, type McpPrivate } from './areas';

/*
 * The door an AI comes through. Played on the demo, whose data is made up of
 * addresses, people and names of every kind: what a careful access is given
 * must hold none of them.
 */
type Store = typeof import('./store');
type Route = typeof import('@/app/api/mcp/route');
let store: Store, route: Route, settings: typeof import('@/app/api/mcp/settings/route'), TOOLS: typeof import('./tools').TOOLS, READINGS: Record<string, import('./readings').Reading>, sight: typeof import('./sight');
const everything = Object.fromEntries(MCP_AREAS.map(area => [area.id, 'look'])) as McpLevels;
const URL_ = 'http://nasdash.test/api/mcp';

beforeAll(async () => {
  vi.stubEnv('NASDASH_DEMO_MODE', 'true');
  vi.resetModules();
  store = await import('./store'); route = await import('@/app/api/mcp/route'); settings = await import('@/app/api/mcp/settings/route'); sight = await import('./sight');
  ({ TOOLS } = await import('./tools')); ({ READINGS } = await import('./readings'));
}, 60_000);
afterAll(() => { vi.unstubAllEnvs(); });
beforeEach(() => { store.setMcpEnabled(true); for (const access of store.readMcp().accesses) store.removeAccess(access.id); });

const letIn = (levels: McpLevels = everything, shows: McpPrivate[] = []) => store.addAccess({ name: 'Test', levels, shows, by: 'demo' });
const send = (key: string | undefined, body: unknown, headers: Record<string, string> = {}) => route.POST(new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json', host: 'nasdash.test', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers }, body: JSON.stringify(body) }));
const rpc = async (key: string, method: string, params: Record<string, unknown> = {}) => (await send(key, { jsonrpc: '2.0', id: 1, method, params })).json();
const list = async (key: string): Promise<{ name: string; inputSchema: { properties: Record<string, { enum?: string[] }> } }[]> => (await rpc(key, 'tools/list')).result.tools;
const call = async (key: string, name: string, args: Record<string, unknown> = {}) => { const { result, error } = await rpc(key, 'tools/call', { name, arguments: args }); return { text: result?.content?.[0].text as string ?? error?.message, failed: !!result?.isError || !!error }; };
const SAMPLE: Record<string, Record<string, unknown>> = { machine_history: { machine: 'Atlas NAS' }, container_logs: { container: 'jellyfin' }, proxmox_machine: { id: 'lxc.112' } };
/** Every tool this access has, with every reading. */
async function askAll(key: string) {
  const answers: Record<string, string> = {};
  for (const tool of await list(key)) {
    for (const args of tool.name === 'read_service' ? tool.inputSchema.properties.what.enum!.map(what => ({ what })) : [SAMPLE[tool.name] ?? {}]) {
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
    expect(tools.at(-1)!.inputSchema.properties.what.enum).toEqual(['container_updates']);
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
    const elsewhere = ['glances', 'netdata', 'beszel', 'prometheus', 'lhm', 'homeassistant', 'custom', 'docker', 'customapi'];
    const read = new Set(Object.values(READINGS).flatMap(entry => [...entry.types]));
    expect(Object.keys(INTEGRATION_REACH).filter(type => !read.has(type) && !elsewhere.includes(type)), 'add a reading in src/lib/mcp/readings.ts').toEqual([]);
    expect(Object.values(READINGS).flatMap(entry => (entry.area === 'personal' ? [] : entry.types.filter(type => !byArea.has(type)).map(type => `${entry.area}: ${type}`))), 'list it in its area (areas.ts)').toEqual([]);
  });
  it('is named in the settings and the journal', () => {
    const keys = [...MCP_AREAS.flatMap(area => [`mcp.area.${area.id}`, `mcp.area.${area.id}.hint`]), ...MCP_PRIVATE.flatMap(kind => [`mcp.private.${kind}`, `mcp.private.${kind}.hint`]), ...TOOLS.map(tool => `mcp.tool.${tool.name}`)];
    expect(keys.filter(key => !messages.en[key])).toEqual([]);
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
