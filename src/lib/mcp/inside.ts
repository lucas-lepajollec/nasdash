import { NextRequest, NextResponse } from 'next/server';
import { generateToken, type User } from '@/lib/auth';
import { DEMO_SESSION_COOKIE, withDemoSession } from '@/lib/demoSession';
import { isDemoMode } from '@/lib/demoMode';

/** In the demo, what an AI does lasts as long as one visit: its own. */
const DEMO_VISIT = '00000000-0000-4000-8000-000000000a11';
export async function inVisit<T>(work: () => Promise<T>): Promise<T> {
  if (!isDemoMode()) return work();
  let result: { value: T } | undefined;
  await withDemoSession(new Request('http://nasdash.internal', { headers: { cookie: `${DEMO_SESSION_COOKIE}=${DEMO_VISIT}` } }), async () => { result = { value: await work() }; return new NextResponse(null); });
  return result!.value;
}

/**
 * NasDash's own routes, asked from inside: an AI goes through the very checks,
 * caches and refusals a person does, with the account of the administrator who
 * let it in. Nothing leaves the process.
 */
export type RouteHandler = (request: NextRequest, context: { params: Promise<never> }) => Promise<Response> | Response;
export class InsideError extends Error {
  constructor(readonly status: number, readonly key: string) { super(key); }
}

export async function ask<T = unknown>(user: User, handler: RouteHandler, path: string, options: { params?: Record<string, string>; method?: string; body?: unknown } = {}): Promise<T> {
  const token = generateToken({ username: user.username, role: user.role, sessionVersion: user.sessionVersion }, 1 / 1440);
  const request = new NextRequest(new URL(path, 'http://nasdash.internal'), {
    method: options.method ?? 'GET',
    headers: { cookie: `nasdash_session=${token}`, host: 'nasdash.internal', ...(options.body === undefined ? {} : { 'content-type': 'application/json' }) },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
  const response = await handler(request, { params: Promise.resolve((options.params ?? {}) as never) });
  const answer = await response.json().catch(() => null) as (T & { error?: unknown; code?: unknown }) | null;
  if (!response.ok || answer === null) throw new InsideError(response.status, typeof answer?.code === 'string' && response.status !== 409 ? `docker.failure.${answer.code}` : typeof answer?.error === 'string' ? answer.error : 'widgets.error.network');
  return answer;
}
