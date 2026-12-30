import crypto from 'node:crypto';
import { actionOf, mayDo, type McpAccess, type McpActionId, type McpRequest } from './areas';
import { actedLately, logCall, openAccess } from './store';
import { ToolError } from './errors';
import { inVisit } from './inside';

/**
 * Between an AI and anything it wants to change: what it may do at once, what
 * waits for an administrator, what is refused. A request is kept in memory: a
 * restart forgets it, it is never carried out by surprise.
 */
export interface Deed {
  action: McpActionId;
  /** What it is about, as an administrator knows it: "jellyfin", "Home · UPS". */
  about?: string;
  /** Every name it touches, checked against what the access keeps off. */
  touches?: readonly string[];
  run: () => Promise<{ result: unknown; undo?: string }>;
}
const LIVES_MS = 10 * 60_000, WAITING = 10;
/** How long a call is held for an administrator who is there: less than what applications give a tool. */
export const patience = { ms: 40_000 };
type Kept = McpRequest & { accessId: string; deed: Deed; state: 'waiting' | 'running' | 'done' | 'declined' | 'failed'; answer?: string; listeners: Set<() => void> };
const memory = globalThis as typeof globalThis & { __nasdashMcpRequests?: Map<string, Kept> };
const kept = (memory.__nasdashMcpRequests ??= new Map());

function expire(now = Date.now()) {
  for (const request of kept.values()) {
    if (request.state === 'waiting' && request.until < now) close(request, 'declined', 'Nobody answered in time: nothing was done.');
    // Its outcome stays a while for the AI that comes back for it.
    else if (request.state !== 'waiting' && request.until + LIVES_MS < now) kept.delete(request.id);
  }
}
function close(request: Kept, state: 'done' | 'declined' | 'failed', answer: string) {
  request.state = state;
  request.answer = answer;
  if (state === 'declined') { const access = openAccess(request.accessId); if (access) logCall(access, { tool: request.action, detail: request.detail, outcome: 'declined', acted: true }); }
  request.listeners.forEach(listener => listener());
  request.listeners.clear();
}
export function waitingRequests(): McpRequest[] {
  expire();
  return [...kept.values()].filter(request => request.state === 'waiting').map(({ id, name, action, detail, at, until }) => ({ id, name, action, ...(detail ? { detail } : {}), at, until }));
}

async function carryOut(access: McpAccess, deed: Deed): Promise<string> {
  if (actedLately(access) >= access.limits.hourly) throw new ToolError(`This access may do ${access.limits.hourly} things an hour, and has. Try later; an administrator can raise it in NasDash: Settings → AI access.`);
  try {
    const { result, undo } = await inVisit(deed.run);
    logCall(access, { tool: deed.action, detail: deed.about, outcome: 'ok', acted: true, ...(undo ? { undo } : {}) });
    changed.at = Date.now();
    return typeof result === 'string' ? result : JSON.stringify(result);
  } catch (error) {
    logCall(access, { tool: deed.action, detail: deed.about, outcome: 'failed', acted: true });
    throw error;
  }
}
/** When an AI last changed something: an open dashboard reads itself again. */
const changes = globalThis as typeof globalThis & { __nasdashMcpChanged?: { at: number } };
const changed = (changes.__nasdashMcpChanged ??= { at: 0 });
export const lastChange = () => changed.at;

/** Does it, asks for it, or says why not. */
export async function perform(access: McpAccess, deed: Deed, waitMs: number): Promise<string> {
  const action = actionOf(deed.action)!, how = mayDo(access, action);
  if (how === 'never') { logCall(access, { tool: deed.action, detail: deed.about, outcome: 'refused', acted: true }); throw new ToolError('This access may not do that. An administrator chooses it in NasDash: Settings → AI access. Do not look for another way.'); }
  const off = access.limits.keepOff.map(name => name.toLowerCase()), touched = (deed.touches ?? [deed.about ?? '']).find(name => off.includes(name.toLowerCase()));
  if (touched) { logCall(access, { tool: deed.action, detail: deed.about, outcome: 'refused', acted: true }); throw new ToolError(`An administrator asked that "${touched}" be left alone.`); }
  if (how === 'act') return carryOut(access, deed);

  expire();
  const same = [...kept.values()].find(request => request.accessId === access.id && request.state === 'waiting' && request.action === deed.action && request.detail === deed.about);
  if (!same && [...kept.values()].filter(request => request.accessId === access.id && request.state === 'waiting').length >= WAITING) throw new ToolError('Too many requests are waiting for an administrator already.');
  const at = Date.now();
  const request: Kept = same ?? { id: crypto.randomUUID().slice(0, 8), accessId: access.id, name: access.name, action: deed.action, ...(deed.about ? { detail: deed.about.slice(0, 160) } : {}), at, until: at + LIVES_MS, deed, state: 'waiting', listeners: new Set() };
  kept.set(request.id, request);
  return outcome(request, waitMs);
}
async function outcome(request: Kept, waitMs: number): Promise<string> {
  if ((request.state === 'waiting' || request.state === 'running') && waitMs > 0) {
    await new Promise<void>(resolve => { const timer = setTimeout(resolve, waitMs); request.listeners.add(() => { clearTimeout(timer); resolve(); }); });
  }
  if (request.state === 'waiting' || request.state === 'running') return `Waiting for an administrator to agree in NasDash (request ${request.id}, for ${Math.max(1, Math.round((request.until - Date.now()) / 60_000))} more minutes). Nothing is done yet: tell the person, then call check_request with this id.`;
  if (request.state === 'done') return request.answer!;
  throw new ToolError(request.answer!);
}
/** What became of a request, for the access that made it only. */
export function checkRequest(access: McpAccess, id: string, waitMs: number): Promise<string> {
  expire();
  const request = kept.get(id);
  if (!request || request.accessId !== access.id) throw new ToolError(`No request ${id}: it was forgotten, or never made.`);
  return outcome(request, waitMs);
}

/** An administrator's answer. False when there is nothing left to answer. */
export async function answerRequest(id: string, agreed: boolean): Promise<boolean> {
  expire();
  const request = kept.get(id);
  if (!request || request.state !== 'waiting') return false;
  if (!agreed) { close(request, 'declined', 'An administrator declined. Nothing was done; do not ask again unless they say so.'); return true; }
  // The access may have been closed, paused or narrowed since it asked.
  const access = openAccess(request.accessId);
  if (!access || mayDo(access, actionOf(request.action)!) === 'never') { close(request, 'failed', 'This access may no longer do that.'); return true; }
  request.state = 'running';
  try { close(request, 'done', await carryOut(access, request.deed)); }
  catch (error) { close(request, 'failed', error instanceof ToolError ? error.message : 'It was agreed to, but failed.'); }
  return true;
}
