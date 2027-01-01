import crypto from 'node:crypto';
import { actionOf, mayDo, type McpAccess, type McpActionId, type McpChange, type McpRequest } from './areas';
import { readAnswers, tellAnswers, type McpQuestion } from './asks';
import { actedLately, addAccess, logCall, openAccess, type AccessChoice } from './store';
import { reason, ToolError } from './errors';
import { inVisit } from './inside';
import { waitCommand } from './commands';

/**
 * Between an AI and a person: what it wants to change, what it asks, and its
 * first coming in. An action is done at once, waits for an administrator or is
 * refused; a question waits for its answer, which permits nothing by itself.
 * All of it is kept in memory: a restart forgets it, nothing is ever carried
 * out by surprise.
 */
export interface Deed {
  action: McpActionId;
  /** What else it does: the strictest of them all decides. */
  also?: readonly McpActionId[];
  /** What it is about, as an administrator knows it: "jellyfin", "Home · UPS". */
  about?: string;
  /** What will be there and what will not, when one line does not say it. */
  changes?: readonly McpChange[];
  /** Every name it touches, checked against what the access keeps off. */
  touches?: readonly string[];
  /** More for the journal than what it is about. */
  noted?: string;
  /** The same, worked out again from what is there now: time passes before a person agrees. */
  again?: () => Promise<Deed>;
  run: () => Promise<{ result: unknown; undo?: string }>;
}
/** What a person reads of a deed, and agrees to. */
const shape = ({ action, also, about, changes }: Deed) => JSON.stringify([action, also ?? [], about ?? '', changes ?? []]);
const oneLine = (value: string) => value.replace(/[\p{C}\s]+/gu, ' ').trim();
/** Ready to be shown: on one line each, what goes away first, then every address. */
const READ_AT_ONCE = 100;
function shown({ about, changes = [] }: Deed): { detail?: string; changes?: McpChange[] } {
  if (changes.length > READ_AT_ONCE) throw new ToolError(`That is ${changes.length} changes: more than a person can read before agreeing. Send ${READ_AT_ONCE} at most, and the rest after.`);
  const rank = ({ sign, text }: McpChange) => (sign === '-' ? 0 : /:\/\/|\d+\.\d+\.\d+\.\d+/.test(text) ? 1 : 2), sorted = changes.map(change => ({ ...change, text: oneLine(change.text) })).sort((a, b) => rank(a) - rank(b));
  return { ...(about ? { detail: oneLine(about).slice(0, 160) } : {}), ...(sorted.length ? { changes: sorted } : {}) };
}
const LIVES_MS = 10 * 60_000, WAITING = 10, QUESTIONS = 3, MANY = 'Too many requests are waiting for an administrator already.';
/** How long a call is held for an administrator who is there: less than what applications give a tool. */
export const patience = { ms: 40_000 };
type State = 'waiting' | 'running' | 'done' | 'declined' | 'failed';
type Kept = McpRequest & { accessId?: string; deed?: Deed; code?: string; file?: string; state: State; answer?: string; listeners: Set<() => void> };
const memory = globalThis as typeof globalThis & { __nasdashMcpRequests?: Map<string, Kept>; __nasdashMcpCodes?: Map<string, number>; __nasdashMcpAsked?: Map<string, number[]>; __nasdashMcpDeclined?: Map<string, number> };
const kept = (memory.__nasdashMcpRequests ??= new Map());

/*
 * Someone who is asked often enough ends up saying yes. What was declined is
 * not shown again for a while, and an access shows a person no more requests
 * in an hour than it may do things.
 */
const HOUR_MS = 3_600_000, DECLINED_MS = 15 * 60_000;
const asked: Map<string, number[]> = (memory.__nasdashMcpAsked ??= new Map()), declined: Map<string, number> = (memory.__nasdashMcpDeclined ??= new Map());
type Asked = Pick<Kept, 'accessId' | 'action' | 'detail' | 'questions' | 'changes'>;
/** An arrangement that did not please may be shown again once changed: a no to that page is not a no to every page. What cuts something off is not. */
const redrawn = (action?: string) => { const known = action ? actionOf(action) : undefined; return !!known && (known.area === 'dashboard' || known.area === 'appearance') && !known.careful && !known.always; };
const same = (request: Asked) => JSON.stringify([request.accessId, request.action, request.detail, request.questions?.map(question => question.ask.toLowerCase()), redrawn(request.action) ? request.changes : undefined]);
function mayShow(access: McpAccess, request: Asked, now = Date.now()) {
  for (const [key, until] of declined) if (until < now) declined.delete(key);
  if (declined.has(same(request))) throw new ToolError('The person said no to this a moment ago. Do not ask again, in these words or others, unless they bring it up.');
  const lately = (asked.get(access.id) ?? []).filter(at => at > now - HOUR_MS);
  if (lately.length >= access.limits.hourly) throw new ToolError(`This access may ask a person ${access.limits.hourly} times an hour, and has. Put several questions, or a whole page, in one request; try later.`);
  asked.set(access.id, [...lately, now]);
}

function expire(now = Date.now()) {
  for (const request of kept.values()) {
    if (request.state === 'waiting' && request.until < now) close(request, 'declined', request.kind === 'deed' ? 'Nobody answered in time: nothing was done.' : 'Nobody answered in time.');
    // Its outcome stays a while for the AI that comes back for it.
    else if (request.state !== 'waiting' && request.until + LIVES_MS < now) kept.delete(request.id);
  }
}
function close(request: Kept, state: 'done' | 'declined' | 'failed', answer: string) {
  request.state = state;
  request.answer = answer;
  // A question answered early is kept as long as an action, not for the rest of its day.
  request.until = Math.min(request.until, Date.now() + LIVES_MS);
  if (state === 'declined' && request.accessId) declined.set(same(request), Date.now() + DECLINED_MS);
  const access = state === 'declined' && request.accessId ? openAccess(request.accessId) : undefined;
  if (access) logCall(access, request.kind === 'deed' ? { tool: request.action!, detail: request.detail, outcome: 'declined', acted: true } : { tool: 'ask_person', detail: request.questions![0].ask, outcome: 'declined' });
  request.listeners.forEach(listener => listener());
  request.listeners.clear();
}
export function waitingRequests(): McpRequest[] {
  expire();
  return [...kept.values()].filter(request => request.state === 'waiting')
    .map(({ id, kind, name, action, detail, changes, questions, machine, at, until }) => ({ id, kind, name, ...(action ? { action } : {}), ...(detail ? { detail } : {}), ...(changes?.length ? { changes } : {}), ...(questions ? { questions } : {}), ...(machine ? { machine } : {}), at, until }));
}
const isWaiting = (request: Kept, access: McpAccess) => request.accessId === access.id && request.state === 'waiting';
function open(request: Omit<Kept, 'id' | 'at' | 'state' | 'listeners'>): Kept {
  const made: Kept = { ...request, id: crypto.randomUUID().slice(0, 8), at: Date.now(), state: 'waiting', listeners: new Set() };
  kept.set(made.id, made);
  return made;
}

async function carryOut(access: McpAccess, deed: Deed, agreed = false): Promise<string> {
  if (actedLately(access) >= access.limits.hourly) throw new ToolError(`This access may do ${access.limits.hourly} things an hour, and has. Try later; an administrator can raise it in NasDash: Settings → AI access.`);
  const detail = [deed.about, deed.noted && `(${deed.noted})`].filter(Boolean).join(' ');
  try {
    const { result, undo } = await inVisit(async () => {
      if (!deed.again || !agreed) return deed.run();
      const now = await deed.again();
      if (shape(now) !== shape(deed)) throw new ToolError('Things changed meanwhile: it would not do what was agreed to any more, so nothing was done. Look again, then ask again.');
      return now.run();
    });
    logCall(access, { tool: deed.action, detail, outcome: 'ok', acted: true, ...(undo ? { undo } : {}) });
    changed.at = Date.now();
    return typeof result === 'string' ? result : JSON.stringify(result);
  } catch (error) {
    logCall(access, { tool: deed.action, detail, outcome: 'failed', acted: true });
    throw error;
  }
}
/** When an AI last changed something: an open dashboard reads itself again. */
const changes = globalThis as typeof globalThis & { __nasdashMcpChanged?: { at: number } };
const changed = (changes.__nasdashMcpChanged ??= { at: 0 });
export const lastChange = () => changed.at;

/** How a whole deed is answered: as the strictest of the things it does. */
function allowed(access: McpAccess, deed: Deed) {
  const ways = [deed.action, ...deed.also ?? []].map(id => mayDo(access, actionOf(id)!));
  return ways.includes('never') ? 'never' : ways.includes('ask') ? 'ask' : 'act';
}

/** Does it, asks for it, or says why not. */
export async function perform(access: McpAccess, deed: Deed, waitMs: number): Promise<string> {
  const how = allowed(access, deed);
  if (how === 'never') { logCall(access, { tool: deed.action, detail: deed.about, outcome: 'refused', acted: true }); throw new ToolError('This access may not do that. An administrator chooses it in NasDash: Settings → AI access. Do not look for another way.'); }
  const off = access.limits.keepOff.map(name => name.toLowerCase()), touched = (deed.touches ?? [deed.about ?? '']).find(name => off.includes(name.toLowerCase()));
  if (touched) { logCall(access, { tool: deed.action, detail: deed.about, outcome: 'refused', acted: true }); throw new ToolError(`An administrator asked that "${touched}" be left alone.`); }
  if (how === 'act') return carryOut(access, deed);

  expire();
  const mine = [...kept.values()].filter(request => request.kind === 'deed' && isWaiting(request, access));
  const wanted = { kind: 'deed' as const, accessId: access.id, name: access.name, action: deed.action, ...shown(deed) };
  const already = mine.find(request => request.action === wanted.action && request.detail === wanted.detail && JSON.stringify(request.changes) === JSON.stringify(wanted.changes));
  if (!already && mine.length >= WAITING) throw new ToolError(MANY);
  if (!already) mayShow(access, wanted);
  return told(await outcome(already ?? open({ ...wanted, until: Date.now() + LIVES_MS, deed }), waitMs));
}

/** Asks a person something. Its answer is information: an action still goes through `perform`. */
export async function askPerson(access: McpAccess, questions: McpQuestion[], minutes: number, waitMs: number, address: string): Promise<string> {
  expire();
  const mine = [...kept.values()].filter(request => request.kind === 'question' && isWaiting(request, access)), already = mine.find(request => JSON.stringify(request.questions) === JSON.stringify(questions));
  if (!already && mine.length >= QUESTIONS) throw new ToolError(`${QUESTIONS} of your questions are waiting already: put several in one with "more", or wait for an answer.`);
  if (!already) mayShow(access, { accessId: access.id, questions });
  return told(await outcome(already ?? open({ kind: 'question', accessId: access.id, name: access.name, questions, until: Date.now() + minutes * 60_000 }), waitMs, address));
}

interface Outcome { state: State; text: string }
async function outcome(request: Kept, waitMs: number, address = ''): Promise<Outcome> {
  const handle = request.accessId && openAccess(request.accessId)?.handle, waiting = address && handle ? waitCommand(address, handle, request.id) : '';
  const pending = () => request.state === 'waiting' || request.state === 'running';
  if (pending() && waitMs > 0) {
    await new Promise<void>(resolve => {
      const done = () => { clearTimeout(timer); request.listeners.delete(done); resolve(); }, timer = setTimeout(done, waitMs);
      request.listeners.add(done);
    });
    expire();
  }
  if (!pending()) return { state: request.state, text: request.answer! };
  const minutes = Math.max(1, Math.round((request.until - Date.now()) / 60_000));
  return { state: request.state, text: request.kind === 'deed'
    ? `Waiting for an administrator to agree in NasDash (request ${request.id}, for ${minutes} more minutes). Nothing is done yet: tell the person, then call check_request with this id.`
    : `No answer yet (request ${request.id}, open for ${minutes} more minutes). Do not ask again. Carry on with what does not depend on it, then call check_request with this id.${waiting ? ` Or wait without spending anything: run this in the background, it prints the answer when it comes: ${waiting}` : ''}` };
}
function told({ state, text }: Outcome): string {
  if (state === 'declined' || state === 'failed') throw new ToolError(text);
  return text;
}
/** What became of a request, for the access that made it only. */
export function requestOf(access: McpAccess, id: string, waitMs: number): Promise<Outcome> | null {
  expire();
  const request = kept.get(id);
  return request && request.accessId === access.id ? outcome(request, waitMs) : null;
}
export async function checkRequest(access: McpAccess, id: string, waitMs: number): Promise<string> {
  const found = requestOf(access, id, waitMs);
  if (!found) throw new ToolError(`No request ${id}: it was forgotten, or never made.`);
  return told(await found);
}

/** The feature was turned off: nothing waits any more, and no code is good. */
export function forgetRequests() {
  codes.clear();
  for (const request of kept.values()) if (request.state === 'waiting') close(request, 'failed', 'AI access was turned off in NasDash.');
}

/* ---------- Coming in ---------- */

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', CODES = 5;
const codes = (memory.__nasdashMcpCodes ??= new Map());
const plain = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** A code an administrator gives to one agent: good once, for ten minutes, and it only lets it ask. */
export function newCode(now = Date.now()): { code: string; until: number } {
  for (const [code, until] of codes) if (until < now) codes.delete(code);
  while (codes.size >= CODES) codes.delete(codes.keys().next().value!);
  const made = Array.from({ length: 8 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''), until = now + LIVES_MS;
  codes.set(made, until);
  return { code: `${made.slice(0, 4)}-${made.slice(4)}`, until };
}
/**
 * An agent shows its code: an administrator sees who it says it is, and decides
 * what it may do. Its key is given once, in the answer to this very call, or to
 * the next one with the same code. Nothing when the code is not good.
 */
export async function join(given: string, { name, machine, file }: { name: string; machine: string; /** What it calls its key file over there. */ file: string }, waitMs: number): Promise<Outcome | null> {
  expire();
  const code = plain(given), now = Date.now();
  let request = [...kept.values()].find(item => item.kind === 'join' && item.code === code);
  if (!request) {
    if ((codes.get(code) ?? 0) < now) return null;
    codes.delete(code);
    request = open({ kind: 'join', name, file, ...(machine ? { machine } : {}), code, until: now + LIVES_MS });
  }
  const answer = await outcome(request, waitMs);
  // Said once, then forgotten.
  if (answer.state !== 'waiting' && answer.state !== 'running') kept.delete(request.id);
  return answer;
}

/** What an administrator sent with their answer: their words, or what the newcomer may do. */
export interface Given { answers?: unknown; access?: Partial<AccessChoice>; by: string }
/** An administrator's answer. False when there is nothing left to answer, or when it does not answer. */
export async function answerRequest(id: string, agreed: boolean, given: Given): Promise<boolean> {
  expire();
  const request = kept.get(id);
  if (!request || request.state !== 'waiting') return false;
  if (request.kind === 'join') {
    if (!agreed) { close(request, 'declined', 'An administrator declined. Do not try again unless they say so.'); return true; }
    const { levels, shows = [], rules = {}, limits, name } = given.access ?? {};
    if (!levels || !limits) return false;
    close(request, 'done', addAccess({ name: name || request.name, ...(request.machine ? { machine: request.machine } : {}), ...(request.file ? { handle: request.file } : {}), levels, shows, rules, limits, by: given.by }).key);
    return true;
  }
  if (request.kind === 'question') {
    if (!agreed) { close(request, 'declined', 'The person passed on this question. Decide by yourself or carry on without it; do not ask it again.'); return true; }
    const answers = readAnswers(request.questions!, given.answers);
    if (!answers) return false;
    const access = openAccess(request.accessId!);
    if (access) logCall(access, { tool: 'ask_person', detail: request.questions![0].ask, outcome: 'ok' });
    close(request, 'done', tellAnswers(request.questions!, answers));
    return true;
  }
  if (!agreed) { close(request, 'declined', 'An administrator declined. Nothing was done; do not ask again unless they say so.'); return true; }
  // The access may have been closed, paused or narrowed since it asked.
  const access = openAccess(request.accessId!);
  if (!access || allowed(access, request.deed!) === 'never') { close(request, 'failed', 'This access may no longer do that.'); return true; }
  request.state = 'running';
  try { close(request, 'done', await carryOut(access, request.deed!, true)); }
  catch (error) { close(request, 'failed', `It was agreed to, but failed: ${reason(error)}`); }
  return true;
}
