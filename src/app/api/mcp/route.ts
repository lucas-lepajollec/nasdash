import { NextResponse } from 'next/server';
import { inVisit } from '@/lib/mcp/inside';
import { answer } from '@/lib/mcp/protocol';
import { accessOf } from '@/lib/mcp/store';
import { boundedJson, ServiceError } from '@/lib/widgetData/services';

/**
 * Where an AI connects (Settings → AI access, docs/MCP.md). Closed until an
 * administrator opens it, and then only to the keys they made. No cookie works
 * here: a browser that is signed in gets nothing by being sent to it.
 */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const problem = (status: number, message: string, more: Record<string, string> = {}) => NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }, { status, headers: { ...headers, ...more } });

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

export async function POST(request: Request) {
  if (foreignPage(request)) return problem(403, 'This address cannot be used from another website.');
  // Wrong keys are counted together: they cannot be guessed (256 bits), only be a nuisance.
  if (tooMany('wrong-keys', WRONG_KEYS, false)) return problem(429, 'Too many wrong keys. Try again in a minute.', { 'Retry-After': '60' });
  const key = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  const who = key ? accessOf(key) : null;
  if (!who) {
    if (key) tooMany('wrong-keys', WRONG_KEYS);
    return problem(401, 'An access key made in NasDash (Settings → AI access) is needed, as "Authorization: Bearer <key>".', { 'WWW-Authenticate': 'Bearer realm="NasDash"' });
  }
  if (tooMany(who.access.id, CALLS)) return problem(429, 'Too many requests with this key. Try again in a minute.', { 'Retry-After': '60' });
  let message: unknown;
  try { message = await boundedJson(request); } catch (error) { return problem(error instanceof ServiceError ? error.status : 400, 'The request is not JSON, or is too long.'); }
  const { status, body } = await inVisit(() => answer(message, request.headers, who));
  return body === undefined ? new NextResponse(null, { status, headers }) : NextResponse.json(body, { status, headers });
}
const onlyPost = () => problem(405, 'Requests are sent here with POST.', { Allow: 'POST' });
export const GET = onlyPost;
export const DELETE = onlyPost;
