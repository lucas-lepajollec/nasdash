import { NextResponse } from 'next/server';
import type { User } from '@/lib/auth';
import type { McpAccess } from './areas';
import { accessOf } from './store';

/**
 * The one door AIs come through, by MCP (`/api/mcp`) or by plain requests
 * (`/api/agent/…`): a key made in NasDash, counted calls, and no page of
 * another website. No cookie works here: a browser that is signed in gets
 * nothing by being sent to it.
 */
export const PRIVATE = { 'Cache-Control': 'private, no-store' };

const MINUTE = 60_000, CALLS = 120, WRONG_KEYS = 30;
const memory = globalThis as typeof globalThis & { __nasdashMcpCalls?: Map<string, { count: number; until: number }> };
const calls = (memory.__nasdashMcpCalls ??= new Map());
/** Counts one more; true past the limit of the minute. */
function tooMany(who: string, limit: number, add = true): boolean {
  const now = Date.now(), current = calls.get(who);
  if (!current || current.until < now) { if (add) calls.set(who, { count: 1, until: now + MINUTE }); return false; }
  if (add) current.count += 1;
  return current.count > limit;
}

/** The address of a page that is not NasDash's own (DNS rebinding): refused. Applications send none. */
function foreignPage(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return false;
  try { return new URL(origin).host.toLowerCase() !== (request.headers.get('host') ?? new URL(request.url).host).toLowerCase(); } catch { return true; }
}

export interface Refusal { status: number; message: string; headers?: Record<string, string> }
const SLOW: Refusal['headers'] = { 'Retry-After': '60' };
/** What everybody is checked for, key or not. Wrong keys and wrong codes are counted together: they cannot be guessed, only be a nuisance. */
export function refuseVisitor(request: Request): Refusal | null {
  if (foreignPage(request)) return { status: 403, message: 'This address cannot be used from another website.' };
  if (tooMany('wrong-keys', WRONG_KEYS, false)) return { status: 429, message: 'Too many wrong keys. Try again in a minute.', headers: SLOW };
  return null;
}
export const countWrong = () => { tooMany('wrong-keys', WRONG_KEYS); };

export function enter(request: Request): { who: { access: McpAccess; user: User } } | { refused: Refusal } {
  const key = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  const who = key && !foreignPage(request) ? accessOf(key) : null;
  if (!who) {
    // Someone trying keys must not keep out those who have a good one: only what fails is held back.
    const refused = refuseVisitor(request);
    if (refused) return { refused };
    if (key) countWrong();
    return { refused: { status: 401, message: 'An access key made in NasDash (Settings → AI access) is needed, as "Authorization: Bearer <key>".', headers: { 'WWW-Authenticate': 'Bearer realm="NasDash"' } } };
  }
  if (tooMany(who.access.id, CALLS)) return { refused: { status: 429, message: 'Too many requests with this key. Try again in a minute.', headers: SLOW } };
  return { who };
}

/** For a person's agent, or the command it runs: words, not JSON. */
export const words = (text: string, status = 200, more: Record<string, string> = {}) => new NextResponse(`${text}\n`, { status, headers: { ...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...more } });
export const refusal = ({ status, message, headers }: Refusal) => words(message, status, headers);

/** NasDash's address as the caller wrote it: what it is told to call back must be reachable from where it is. */
export function addressOf(request: Request): string {
  const url = new URL(request.url), host = request.headers.get('host') ?? url.host;
  const scheme = request.headers.get('x-forwarded-proto')?.split(',')[0].trim() ?? url.protocol.slice(0, -1);
  // It is written in commands: nothing but a host and a port.
  return /^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$|^\[[0-9a-fA-F:]{2,45}\](:\d{1,5})?$/.test(host) ? `${scheme === 'https' ? 'https' : 'http'}://${host}` : '';
}
