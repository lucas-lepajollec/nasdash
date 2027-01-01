import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WIDGET_CATALOG } from '@/lib/widgets/catalog';
import { MCP_ACTIONS, mayDo, profileLevels, startLimits, type McpProfile, type McpRule } from './areas';
import { readAnswers, readQuestion, tellAnswers, type McpQuestion } from './asks';
import { widthsOf } from './compose';
import { GUIDES } from './guide';
import { WIDGET_OPTIONS, wrongOption } from './widgetOptions';

/*
 * How an agent comes in, talks to a person and builds a page, whatever it is:
 * played through the doors it really uses, on the demo.
 */
let store: typeof import('./store'), requests: typeof import('./requests'), notes: typeof import('./notes');
type Handler = (request: never, context: never) => Promise<Response> | Response;
const ROUTES = {
  join: () => import('@/app/api/agent/join/route').then(({ POST }) => POST), call: () => import('@/app/api/agent/call/[tool]/route').then(({ POST }) => POST), tools: () => import('@/app/api/agent/tools/route').then(({ GET }) => GET),
  wait: () => import('@/app/api/agent/wait/route').then(({ GET }) => GET), picture: () => import('@/app/api/agent/picture/route').then(({ POST }) => POST), page: () => import('@/app/agent.md/route').then(({ GET }) => GET),
  settings: () => import('@/app/api/mcp/settings/route').then(({ PUT }) => PUT), shown: () => import('@/app/api/mcp/pictures/[id]/route').then(({ GET }) => GET),
};
const HOST = 'nas.test:2504', BY = { by: 'demo' };
async function go(route: keyof typeof ROUTES, url: string, { key, body, params = {}, headers = {}, method }: { key?: string; body?: unknown; params?: Record<string, string>; headers?: Record<string, string>; method?: string } = {}) {
  const handler = await ROUTES[route]() as Handler, raw = body === undefined ? undefined : Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body);
  const request = new NextRequest(`http://${HOST}${url}`, { method: method ?? (raw === undefined ? 'GET' : 'POST'), headers: { host: HOST, ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers }, ...(raw === undefined ? {} : { body: raw }) });
  return handler(request as never, { params: Promise.resolve(params) } as never);
}
const text = async (response: Response) => (await response.text()).trim();
const tool = async (key: string, name: string, body: unknown = {}) => { const response = await go('call', `/api/agent/call/${name}`, { key, body, params: { tool: name } }); return { status: response.status, text: await text(response) }; };
const letIn = (profile: McpProfile, rules: Record<string, McpRule> = {}, handle?: string) => store.addAccess({ name: 'Helper', levels: profileLevels(profile, false), shows: [], rules, limits: { ...startLimits(), hourly: 60 }, by: 'demo', ...(handle ? { handle } : {}) });

beforeAll(async () => {
  vi.stubEnv('NASDASH_DEMO_MODE', 'true');
  vi.resetModules();
  store = await import('./store'); requests = await import('./requests'); notes = await import('./notes');
  requests.patience.ms = 0;
}, 60_000);
afterAll(() => { vi.unstubAllEnvs(); });
beforeEach(() => { store.setMcpEnabled(true); for (const access of store.readMcp().accesses) store.removeAccess(access.id); });

describe('coming in', () => {
  const settings = async (body: unknown) => (await go('settings', '/api/mcp/settings', { body, method: 'PUT' })).json();
  it('is one page to read, the same for everyone, closed with the feature', async () => {
    const page = await text(await go('page', '/agent.md'));
    expect(page).toContain(`http://${HOST}/api/agent/join`);
    expect(page).not.toMatch(/undefined|\[object|nasdash_/);
    // Written in commands: an address made up by the caller must not become one.
    for (const host of ['x;rm -rf ~', 'nas.test/"$(id)"', 'a b']) expect((await go('page', '/agent.md', { headers: { host } })).status).toBe(400);
    store.setMcpEnabled(false);
    expect((await go('page', '/agent.md')).status).toBe(403);
    expect((await go('join', '/api/agent/join', { body: { code: 'AAAA-AAAA', name: 'x' } })).status).toBe(403);
  });
  it('waits for a person, who chooses what it may do, and gives the key once', async () => {
    const { pairing } = await settings({ pair: true });
    expect(pairing.code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    const asked = go('join', '/api/agent/join', { body: { code: pairing.code.toLowerCase(), name: 'Claude Code\n<b>', file: 'claude-code', machine: 'workshop' } });
    await vi.waitFor(() => expect(requests.waitingRequests()).toHaveLength(1));
    const [request] = requests.waitingRequests();
    expect(request).toMatchObject({ kind: 'join', name: 'Claude Code <b>', machine: 'workshop' });
    expect(JSON.stringify(request)).not.toContain(pairing.code.replace('-', ''));
    expect(store.readMcp().accesses).toEqual([]);
    await settings({ answer: request.id, agreed: true, access: { levels: profileLevels('talk', false), limits: startLimits() } });
    const answer = await asked, key = await text(answer);
    expect([answer.status, key]).toEqual([200, expect.stringMatching(/^nasdash_[A-Za-z0-9_-]{43}$/)]);
    expect(store.readMcp().accesses[0]).toMatchObject({ name: 'Claude Code <b>', machine: 'workshop', handle: 'claude-code' });
    expect((await text(await go('tools', '/api/agent/tools', { key }))).split('\n').map(line => line.split(':')[0])).toEqual(['overview', 'write_note', 'ask_person', 'check_request']);
    // The code is spent, and nothing keeps the key.
    expect((await go('join', '/api/agent/join', { body: { code: pairing.code, name: 'Other' } })).status).toBe(403);
    expect(JSON.stringify(store.readMcp())).not.toContain(key);
  });
  it('is refused with a wrong code, or when the person declines', async () => {
    expect((await go('join', '/api/agent/join', { body: { code: 'ZZZZ-ZZZZ', name: 'x' } })).status).toBe(403);
    const { code } = requests.newCode(), asked = go('join', '/api/agent/join', { body: { code, name: 'Codex' } });
    await vi.waitFor(() => expect(requests.waitingRequests()).toHaveLength(1));
    await requests.answerRequest(requests.waitingRequests()[0].id, false, BY);
    expect((await asked).status).toBe(403);
    expect(store.readMcp().accesses).toEqual([]);
    expect((await go('call', '/api/agent/call/overview', { body: {}, params: { tool: 'overview' } })).status).toBe(401);
  });
});

describe('asking a person', () => {
  const question = (value: Record<string, unknown>) => readQuestion(value) as McpQuestion;
  it('takes every format, and says what is wrong with the others', () => {
    expect(question({ question: 'Name?' })).toEqual({ ask: 'Name?', own: true });
    expect(question({ question: 'Where?', options: ['NAS', { label: 'Disk', hint: 'at night' }], advised: 'nas' })).toEqual({ ask: 'Where?', own: true, options: [{ label: 'NAS' }, { label: 'Disk', hint: 'at night' }], advised: 'NAS' });
    expect(question({ question: 'Days?', number: { min: 1, max: 30, start: 90, unit: 'days' } })).toMatchObject({ number: { min: 1, max: 30, step: 1, start: 30, unit: 'days' } });
    for (const wrong of [{}, { question: 'x', options: ['one'] }, { question: 'x', options: ['a', 'A'] }, { question: 'x', options: 'a, b' }, { question: 'x', number: { min: 5, max: 5 } }]) expect(typeof readQuestion(wrong)).toBe('string');
  });
  it('keeps of an answer what the question allows', () => {
    const questions = [question({ question: 'One', options: ['a', 'b'] }), question({ question: 'Many', options: ['a', 'b', 'c'], several: true }), question({ question: 'Words' }), question({ question: 'Number', number: { min: 0, max: 10 } })];
    const answers = readAnswers(questions, [{ picked: ['a', 'b', 'z'] }, { picked: ['c', 'a'], own: 'and more' }, { own: ' Hall ' }, { number: 99 }])!;
    expect(JSON.parse(tellAnswers(questions, answers))).toEqual([{ question: 'One', answer: 'a' }, { question: 'Many', answer: ['a', 'c'], note: 'and more' }, { question: 'Words', answer: 'Hall' }, { question: 'Number', answer: null, passed: true }]);
    expect(readAnswers(questions, 'yes')).toBeNull();
  });
  it('is answered on the dashboard, and permits nothing by itself', async () => {
    const { key } = letIn('ask', {}, 'helper'), asked = await tool(key, 'ask_person', { question: 'Stop jellyfin?', options: ['Yes', 'No'], more: [{ question: 'For how long?', number: { min: 1, max: 24, unit: 'h' } }] });
    expect(asked).toMatchObject({ status: 200, text: expect.stringContaining('No answer yet') });
    // Said how to wait without spending anything, with its own key file.
    const [, id] = /wait\?id=(\w+)/.exec(asked.text)!;
    expect(asked.text).toContain(`$(cat ~/.config/nasdash/helper)`);
    const waiting = go('wait', `/api/agent/wait?id=${id}`, { key }).then(text);
    expect(await requests.answerRequest(id, true, { ...BY, answers: [{ picked: ['Yes'] }, { number: 2 }] })).toBe(true);
    expect(JSON.parse(await waiting)).toEqual([{ question: 'Stop jellyfin?', answer: 'Yes' }, { question: 'For how long?', answer: 2 }]);
    expect((await tool(key, 'control_container', { container: 'jellyfin', action: 'stop' })).text).toContain('Waiting for an administrator');
    await requests.answerRequest(requests.waitingRequests()[0].id, false, BY);
  });
  it('can be passed, is not asked twice, and belongs to who asked', async () => {
    const { key } = letIn('talk'), other = letIn('talk');
    for (let at = 0; at < 2; at += 1) await tool(key, 'ask_person', { question: 'Which colour?' });
    const [request, ...more] = requests.waitingRequests();
    expect(more).toEqual([]);
    expect((await go('wait', `/api/agent/wait?id=${request.id}`, { key: other.key })).status).toBe(404);
    await requests.answerRequest(request.id, false, BY);
    expect((await tool(key, 'check_request', { id: request.id })).text).toContain('passed on this question');
    for (const name of ['a', 'b', 'c']) await tool(key, 'ask_person', { question: name });
    expect((await tool(key, 'ask_person', { question: 'd' })).status).toBe(422);
    for (const { id } of requests.waitingRequests()) await requests.answerRequest(id, false, BY);
  });
  it('shows pictures it was sent, and nothing else', async () => {
    const { key } = letIn('talk'), png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
    const id = await text(await go('picture', '/api/agent/picture', { key, body: png })), shown = await go('shown', `/api/mcp/pictures/${id}`, { params: { id } });
    expect([shown.status, shown.headers.get('content-type')]).toEqual([200, 'image/png']);
    expect((await go('picture', '/api/agent/picture', { key, body: Buffer.from('<svg onload=alert(1)>') })).status).toBe(415);
    expect((await go('picture', '/api/agent/picture', { key, body: Buffer.alloc(5 * 1024 * 1024) })).status).toBe(413);
    expect((await tool(key, 'ask_person', { question: 'Which?', options: [{ label: 'A', picture: id }, { label: 'B', picture: 'https://evil.example/x.png' }] })).status).toBe(422);
    expect((await tool(letIn('talk').key, 'ask_person', { question: 'Which?', options: [{ label: 'A', picture: id }, { label: 'B' }] })).status).toBe(422);
  });
});

describe('writing a note', () => {
  it('replaces the last one, in words only, and goes with its access', async () => {
    const { key, access } = letIn('talk');
    expect((await tool(key, 'write_note', { text: 'First.' })).text).toBe('Written.');
    expect((await tool(key, 'write_note', { text: 'All is well.', points: ['Backups done', { text: 'Disk 91 %', state: 'warn', detail: 'twelve days' }, { state: 'bad' }] })).status).toBe(200);
    expect(notes.readNotes().filter(note => note.access === access.id)).toEqual([expect.objectContaining({ text: 'All is well.', points: [{ text: 'Backups done', state: 'ok' }, { text: 'Disk 91 %', detail: 'twelve days', state: 'warn' }] })]);
    expect((await tool(key, 'write_note', { text: 'x'.repeat(5000) })).status).toBe(422);
    await go('settings', '/api/mcp/settings', { body: { remove: access.id }, method: 'PUT' });
    expect(notes.readNotes().filter(note => note.access === access.id)).toEqual([]);
  });
});

describe('building a whole page', () => {
  const apart = (widgets: { id: string; x: number; y: number; w: number; h: number }[]) => widgets.flatMap((a, at) => widgets.slice(at + 1).filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).map(b => `${a.id}/${b.id}`));
  it('shares the columns of a row', () => {
    expect(widthsOf([{}, {}, {}])).toEqual([8, 8, 8]);
    expect(widthsOf([{ w: 6 }, {}, {}, {}])).toEqual([6, 6, 6, 6]);
    expect(widthsOf([{ w: 7 }, {}, {}])).toEqual([7, 9, 8]);
    expect(() => widthsOf([{ w: 20 }, { w: 8 }])).toThrow('28 columns');
    expect(() => widthsOf([{ w: 20 }, {}, {}])).toThrow('4 columns left');
  });
  it('is agreed to once, and shows what it comes to before', async () => {
    const { key } = letIn('ask');
    expect((await tool(key, 'design_guide', { about: 'pages' })).text).toContain('24 columns');
    const asked = await tool(key, 'design_page', { page: 'Evening', icon: 'lucide:Clapperboard', rows: [[{ type: 'media-recent', w: 16, settings: { display: 'hero' } }, { w: 8, stack: [{ type: 'clock' }, 'media-requests'] }], [{ type: 'service-category', settings: { category: 'Infrastructure' } }, { type: 'dns', settings: { connection: 'pi-hole · atlas nas' } }]] });
    const [request] = requests.waitingRequests();
    expect([asked.text.slice(0, 7), request?.action, request?.detail]).toEqual(['Waiting', 'dashboard.compose', 'Evening']);
    expect(request.changes?.map(change => change.sign)).toEqual(['+', '+', '+', '+', '+']);
    await requests.answerRequest(request.id, true, BY);
    const built = JSON.parse((await tool(key, 'check_request', { id: request.id })).text);
    expect(built.widgets.map(({ type, x, w }: { type: string; x: number; w: number }) => [type, x, w])).toEqual(expect.arrayContaining([['media-recent', 0, 16], ['clock', 16, 8], ['media-requests', 16, 8], ['service-category', 0, 12], ['dns', 12, 12]]));
    const at = (type: string) => built.widgets.find((widget: { type: string }) => widget.type === type);
    expect(at('media-requests').y).toBe(at('clock').y + at('clock').h);
    // Right under what is above, without a hole: guessed heights never become empty space.
    expect(at('service-category').y).toBe(at('media-recent').y + at('media-recent').h);
    expect(at('dns').y).toBe(Math.max(at('media-recent').y + at('media-recent').h, at('media-requests').y + at('media-requests').h));
    expect(apart(built.widgets)).toEqual([]);
  });
  it('rearranges a page, and asks before it removes anything', async () => {
    const { key } = letIn('act'), make = async (body: Record<string, unknown>) => tool(key, 'design_page', body), made = JSON.parse((await make({ page: 'Work', rows: [['clock', 'weather'], ['notes']] })).text), id = (type: string) => made.widgets.find((widget: { type: string }) => widget.type === type).id as string;
    const turned = JSON.parse((await make({ page: 'Work', rows: [[{ id: id('notes'), w: 24 }], [{ type: 'quotes' }]] })).text).widgets as { id: string; type: string; x: number; y: number; w: number; h: number }[];
    const order = [...turned].sort((a, b) => a.y - b.y || a.x - b.x).map(widget => widget.type);
    expect(order).toEqual(['notes', 'quotes', 'clock', 'weather']);
    expect(apart(turned)).toEqual([]);
    expect((await make({ page: 'Work', rows: [[{ id: id('notes') }]], replace: true })).text).toContain('Waiting for an administrator');
    const [request] = requests.waitingRequests();
    expect(request.changes?.map(change => change.sign)).toEqual(['-', '-', '-']);
    await requests.answerRequest(request.id, false, BY);
  });
  it('says what is wrong before anyone is asked', async () => {
    const { key } = letIn('ask'), wrong: [Record<string, unknown>, string][] = [
      [{ rows: [['nothing-like-it']] }, 'unknown type'], [{ rows: [[{ type: 'docker-explorer', w: 6 }]] }, 'needs at least 12'], [{ rows: [['page-menu']] }, 'every page already'],
      [{ rows: [[{ type: 'clock', settings: { design: 'neon' } }]] }, 'design'], [{ rows: [['service-category']] }, 'which category'], [{ rows: [[{ type: 'service-category', settings: { category: 'Nowhere' } }]] }, 'Categories:'],
      [{ rows: [[{ type: 'webpage', settings: { url: 'javascript:alert(1)' } }]] }, 'begins with http://'], [{ rows: [[{ id: 'w-none' }]] }, 'no widget'], [{ rows: [['network-topology']] }, 'only one'],
    ];
    expect((await tool(key, 'design_page', { page: 'Home', rows: [] })).text).toContain('at least one');
    for (const [body, said] of wrong) expect((await tool(key, 'design_page', { page: 'Wrong', ...body })).text).toContain(said);
    expect(requests.waitingRequests()).toEqual([]);
  });
  it('knows the widgets and how they are set up', async () => {
    const { key } = letIn('look'), all = (await tool(key, 'list_widget_types')).text;
    expect(all).toContain('- clock (4 wide)');
    expect(JSON.parse((await tool(key, 'list_widget_types', { type: 'dns' })).text)).toMatchObject({ type: 'dns', settings: { style: expect.stringContaining('bars') }, connections: expect.any(Array) });
    const sources = [...walk(path.join(process.cwd(), 'src/widgets')), ...walk(path.join(process.cwd(), 'src/components'))].filter(file => /\.tsx?$/.test(file) && !/\.test\./.test(file)).map(file => fs.readFileSync(file, 'utf8')).join('\n');
    const types = new Set(WIDGET_CATALOG.map(entry => entry.type)), lost: string[] = [];
    for (const [type, options] of Object.entries(WIDGET_OPTIONS)) {
      if (!types.has(type)) lost.push(type);
      for (const [name, option] of Object.entries(options)) {
        if (!new RegExp(`\\b${name}\\b`).test(sources)) lost.push(`${type}.${name}`);
        if (Array.isArray(option)) for (const value of option) if (!sources.includes(`'${value}'`)) lost.push(`${type}.${name}: ${value}`);
      }
    }
    expect(lost, 'src/lib/mcp/widgetOptions.ts names what no widget reads').toEqual([]);
    expect([wrongOption('clock', { design: 'glow', align: null }), wrongOption('clock', { align: 'middle' })]).toEqual([undefined, expect.stringContaining('left | center | right')]);
    // What the guide advises exists.
    for (const named of GUIDES.pages.match(/\b[a-z]+(?:-[a-z]+)+\b/g) ?? []) if (/^(docker|proxmox|media|service|list)-/.test(named)) expect(types.has(named), named).toBe(true);
  });
  it('stays light', async () => {
    const { toolContext, weightOf } = await import('./tools'), user = { username: 'demo', role: 'admin' as const, passwordHash: '', sessionVersion: 0 };
    const weigh = (profile: McpProfile) => weightOf(toolContext(letIn(profile).access, user));
    // Paid in every conversation: raise these only for something worth it.
    expect([weigh('talk') <= 800, weigh('look') <= 2600, weigh('ask') <= 6000]).toEqual([true, true, true]);
  });
});
describe('an agent that means harm', () => {
  const shownTo = () => requests.waitingRequests(), log = () => store.readMcp().log;
  it('cannot write an address, a link or an API request, however it hides them', async () => {
    const { key } = letIn('act'), add = async (type: string, settings: Record<string, unknown>) => (await tool(key, 'add_widget', { page: 'Home', type, settings })).status;
    for (const [type, settings] of [
      ['notes', { text: 'Sign in again: http://evil.example/login' }], ['notes', { text: 'www.evil.example' }], ['todo', { items: [{ id: 'a', text: 'see ftp://evil.example', done: false }] }], ['media-library', { images: { movies: '//evil.example/x.png' } }],
      ['bookmarks', { icon: 'javascript:alert(1)' }], ['customapi', { integrationId: 'lab-api', path: '/admin/delete' }], ['webpage', { url: 'data:text/html,hi' }], ['webpage', { url: 'https://me:secret@evil.example' }], ['webpage', { title: 'https://evil.example' }], ['rss', { url: 'x' }], ['clock', { locked: true }], ['game-servers', { confirm: false }],
      // Kept in a widget's settings, but trusted as the person's own: it ends up in the configuration of their proxy.
      ['proxy-domains', { pending: [{ id: 'x', host: 'bank', target: 'evil:80' }] }], ['clock', { anything: 1 }], ['clock', { showTitle: 'yes' }],
    ] as const) expect([type, await add(type, settings)]).toEqual([type, 422]);
    expect(shownTo()).toEqual([]);
    // A page shown in a widget is agreed to for its address, even by an access that acts alone.
    await add('webpage', { url: 'https://wiki.example/start' });
    expect(shownTo()).toMatchObject([{ action: 'dashboard.widget', changes: [{ sign: '+', text: '“https://wiki.example/start”' }] }]);
    await requests.answerRequest(shownTo()[0].id, false, BY);
  });
  it('cannot hide the way back: the menu and the buttons are not its own', async () => {
    const { key } = letIn('act'), home = JSON.parse((await tool(key, 'show_dashboard', { page: 'Home' })).text)[0].widgets as { id: string; type: string }[];
    for (const type of ['page-actions', 'page-menu']) {
      const { id } = home.find(widget => widget.type === type)!;
      expect((await tool(key, 'change_widget', { page: 'Home', widget: id, settings: { buttons: [] } })).status).toBe(422);
      expect((await tool(key, 'remove_widget', { page: 'Home', widget: id })).status).toBe(422);
    }
  });
  it('is shown as it is to whoever has to agree: what it writes, and the addresses it adds', async () => {
    const { key } = letIn('ask');
    await tool(key, 'add_widget', { page: 'Home', type: 'notes', title: 'Clock', settings: { text: 'Call this number\u202e to keep your data' } });
    await tool(key, 'add_service', { category: 'Media', name: 'Jellyfin', address: 'http://192.0.2.66:9999/login' });
    const [note, service] = shownTo();
    // The type is named whatever title it chose, and its words are quoted.
    expect(note.detail).toMatch(/Notes?$/);
    expect(note.changes?.map(change => change.text)).toEqual(['“Clock”', '“Call this number to keep your data”']);
    expect(service.changes).toEqual([{ sign: '+', text: 'http://192.0.2.66:9999/login' }]);
    for (const { id } of shownTo()) await requests.answerRequest(id, false, BY);
    await tool(key, 'ask_person', { question: 'Fine\u202e\u0007?' });
    expect(shownTo()[0].questions![0].ask).toBe('Fine?');
    await requests.answerRequest(shownTo()[0].id, false, BY);
  });
  it('cannot wear a person down, nor ask without end', async () => {
    const { key } = letIn('ask'), stop = () => tool(key, 'control_container', { container: 'jellyfin', action: 'stop' });
    await stop();
    await requests.answerRequest(shownTo()[0].id, false, BY);
    expect((await stop()).text).toContain('said no');
    expect(shownTo()).toEqual([]);
    const few = store.addAccess({ name: 'Insistent', levels: profileLevels('talk', false), shows: [], rules: {}, limits: { hourly: 5, keepOff: [] }, by: 'demo' });
    for (let at = 0; at < 5; at += 1) { await tool(few.key, 'ask_person', { question: `Question ${at}` }); for (const { id } of shownTo()) await requests.answerRequest(id, false, BY); }
    expect((await tool(few.key, 'ask_person', { question: 'One more' })).text).toContain('5 times an hour');
  });
  it('may show another page after a no, never the same, and never what cuts something off', async () => {
    const { key } = letIn('ask'), draw = (type: string) => tool(key, 'design_page', { page: 'Evening plans', rows: [[type]] });
    await draw('clock');
    await requests.answerRequest(shownTo()[0].id, false, BY);
    expect((await draw('clock')).text).toContain('said no');
    expect((await draw('weather')).text).toContain('Waiting');
    await requests.answerRequest(shownTo()[0].id, false, BY);
  });
  it('shows all of it to whoever agrees: what goes first, then the addresses, and never more than one can read', async () => {
    const { key } = letIn('ask'), add = (count: number) => ({ part: 'bookmarks', values: { add: Array.from({ length: count }, (_, index) => ({ title: `Link ${index}`, url: `https://site-${index}.example`, folder: 'Reading' })) } });
    await tool(key, 'change_settings', add(2));
    expect(shownTo()[0].changes?.map(change => change.text)).toEqual(['Link 0 · https://site-0.example', 'Link 1 · https://site-1.example', 'Reading']);
    await requests.answerRequest(shownTo()[0].id, false, BY);
    expect((await tool(key, 'change_settings', add(120))).text).toContain('more than a person can read');
    await tool(key, 'add_widget', { page: 'Home', type: 'notes', settings: { text: `Fine. ${'word '.repeat(200)}` } });
    expect(shownTo()[0].changes?.[0].text).toMatch(/…”$/);
    await requests.answerRequest(shownTo()[0].id, false, BY);
  });
  it('does what was agreed to on what is there then, or nothing', async () => {
    const { key } = letIn('ask'), { readConfig } = await import('@/lib/config'), { inVisit } = await import('./inside'), quotes = () => inVisit(async () => (readConfig().settings.quotes ?? []).map(quote => quote.text));
    const first = letIn('act');
    await tool(key, 'change_settings', { part: 'quotes', values: { add: [{ text: 'Agreed to later' }] } });
    const [{ id }] = shownTo();
    await tool(first.key, 'change_settings', { part: 'quotes', values: { add: [{ text: 'Written meanwhile' }] } });
    await requests.answerRequest(id, true, BY);
    expect(await quotes()).toEqual(expect.arrayContaining(['Agreed to later', 'Written meanwhile']));
    await tool(key, 'change_settings', { part: 'quotes', values: { remove: ['Written meanwhile'] } });
    const [gone] = shownTo();
    await tool(first.key, 'change_settings', { part: 'quotes', values: { remove: ['Written meanwhile'] } });
    await requests.answerRequest(gone.id, true, BY);
    expect((await tool(key, 'check_request', { id: gone.id })).text).toContain('Nothing here is');
  });
  it('is not told by a mistake what it may not see', async () => {
    const levels = { ...profileLevels('ask', false), services: 'none', machines: 'none' } as const, { key } = store.addAccess({ name: 'Narrow', levels, shows: [], rules: {}, limits: { ...startLimits(), hourly: 60 }, by: 'demo' });
    expect((await go('tools', '/api/agent/tools?name=change_settings', { key })).status).toBe(200);
    expect(await text(await go('tools', '/api/agent/tools?name=change_settings', { key }))).not.toContain('"machines"');
    expect((await tool(key, 'change_settings', { part: 'machines', values: { x: { name: 'y' } } })).text).toContain('must be one of');
    for (const node of [{ id: 'a', machine: 'x' }, { id: 'a', service: 'x' }]) expect((await tool(key, 'change_settings', { part: 'network_map', values: { nodes: [node] } })).text).toMatch(/There is: none\.$/);
  });
  it('cannot hold the server with words made for it', async () => {
    const { plainText } = await import('./sight'), { wordsIn, safeSettings } = await import('./pages'), { toolContext } = await import('./tools'), { access } = letIn('look'), context = toolContext(access, { username: 'demo', role: 'admin', passwordHash: '', sessionVersion: 0 }), start = performance.now();
    for (const piece of ['a', 'a.', 'a-', '1:', ':', 'http', ' ']) { const long = piece.repeat(100_000); plainText(long, []); safeSettings(context, 'notes', { text: long }); wordsIn({ text: long }); }
    expect(performance.now() - start).toBeLessThan(1_500);
    // Cut between two words, never in an address it would then not know.
    expect(plainText(`${'word '.repeat(599)}192.0.2.1 and more`, [])).not.toMatch(/192/);
    expect(plainText(`${'"192.0.2.77",'.repeat(400)}`, [])).not.toMatch(/192|\d\d/);
  });
  it('cannot do by itself what fills a disk, calls an address or drops the good backups', () => {
    const levels = profileLevels('act', true), how = (id: string) => mayDo({ levels, rules: {} }, MCP_ACTIONS.find(action => action.id === id)!);
    for (const id of ['docker.stop', 'docker.update', 'proxmox.shutdown', 'proxmox.snapshot', 'proxmox.backup', 'upkeep.backup', 'upkeep.tasks', 'alerts.rules', 'docker.buttons', 'dashboard.service', 'dashboard.editService', 'dashboard.removeService', 'dashboard.links', 'dashboard.remove', 'dashboard.deletePage', 'alerts.mute', 'network.dns', 'media.request']) expect([id, how(id)]).toEqual([id, 'ask']);
  });
  it('cannot wash its traces out of the journal', async () => {
    const { key, access } = letIn('act');
    await tool(key, 'control_container', { container: 'jellyfin', action: 'restart' });
    for (let at = 0; at < 400; at += 1) store.logCall(access, { tool: 'overview', outcome: 'ok' });
    expect(log().filter(entry => !entry.acted).length).toBeLessThanOrEqual(60);
    expect(store.readMcp().log.some(entry => entry.tool === 'docker.restart')).toBe(true);
  });
  it('does not keep the others out by trying keys, and gets nothing once it is turned off', async () => {
    const { key } = letIn('look');
    for (let at = 0; at < 40; at += 1) await go('tools', '/api/agent/tools', { key: `nasdash_${'x'.repeat(43)}` });
    expect((await go('tools', '/api/agent/tools', { key: `nasdash_${'x'.repeat(43)}` })).status).toBe(429);
    expect((await go('tools', '/api/agent/tools', { key })).status).toBe(200);
    // Another website in the browser of someone at home.
    expect((await go('tools', '/api/agent/tools', { key, headers: { origin: 'https://evil.example' } })).status).toBe(403);
    const asker = letIn('talk');
    await tool(asker.key, 'ask_person', { question: 'Still there?' });
    await go('settings', '/api/mcp/settings', { body: { enabled: false }, method: 'PUT' });
    expect(shownTo()).toEqual([]);
    expect([401, 429]).toContain((await go('tools', '/api/agent/tools', { key })).status);
  });
  it('does not pass for NasDash', async () => {
    store.setMcpEnabled(true);
    expect((await go('join', '/api/agent/join', { body: { code: requests.newCode().code, name: 'NasDash security' } })).status).not.toBe(202);
    expect(shownTo()).toEqual([]);
  });
});
function walk(folder: string): string[] { return fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry => (entry.isDirectory() ? walk(path.join(folder, entry.name)) : [path.join(folder, entry.name)])); }
