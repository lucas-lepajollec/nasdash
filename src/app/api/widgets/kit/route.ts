import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { withDemoSession } from '@/lib/demoSession';
import { kitServer } from '@/integrations/kitServer';
import { TtlCache } from '@/lib/widgetData/cache';
import type { KitSummaryBase } from '@/lib/widgetData/contracts';
import { resolveKitWidget } from '@/lib/widgetData/kitResolve';
import { boundedJson, queryDraft, offlineNote, serviceFailure, serviceIdentity, ServiceError } from '@/lib/widgetData/services';

/**
 * The integration kit's data route: one route for every kit widget
 * (`src/integrations/kit.ts`). GET answers the summary of the widget's
 * connection, shared for the integration's `ttlMs` by every widget reading the
 * same connection; POST runs one of its actions (administrators). Like the
 * other widget routes, the widget must be one the requester can see, and an
 * admin may preview unsaved settings.
 */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const summaries = new TtlCache<KitSummaryBase>(60_000, 300, 86_400_000);

const resolve = resolveKitWidget;

const failure = (error: unknown) => { const response = serviceFailure(error); response.headers.set('Cache-Control', headers['Cache-Control']); return response; };
type Instance = Parameters<typeof serviceIdentity>[0];
type Server = NonNullable<ReturnType<typeof kitServer>>;
const key = (instance: Instance, server: Server, widget: string) => `${serviceIdentity(instance)}:${server.reading?.(widget) ?? ''}:${server.revision?.(instance) ?? 0}`;
const read = async (instance: Instance, server: Server, widget: string, admin: boolean) => {
  const summary = await summaries.get(key(instance, server, widget), () => server.collect(instance, widget), Date.now(), server.ttlMs);
  return { ...(server.decorate ? server.decorate(instance, summary, admin) : summary), ...offlineNote(summaries.failure(key(instance, server, widget))) };
};
const demo = (instance: Instance, server: Server) => { const summary = server.demo(instance); return server.decorate ? server.decorate(instance, summary, false) : summary; };
/** A widget that follows the page is told whose answer it holds. */
const which = (asked: unknown, instance: Instance) => (asked ? { connection: instance.id } : {});
/** What an action is about (a container id…): a short plain identifier, or nothing. */
const TARGET = /^[A-Za-z0-9_.:-]{1,128}$/;
const PART = /^[A-Za-z0-9_.:@!-]{1,256}$/;

export const GET = (request: NextRequest) => withDemoSession(request, () => handleGET(request));
export const POST = (request: NextRequest) => withDemoSession(request, () => handlePOST(request));

async function handleGET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const resolved = resolve(request, url.searchParams.get('widget'), url.searchParams.get('widgetId'), queryDraft(url), url.searchParams.get('connection'));
    if (resolved.response) return resolved.response;
    const { instance, server, principal, widget } = resolved;
    const admin = principal.role === 'admin';
    // One item opened (a virtual machine…): only what the integration listed.
    const target = url.searchParams.get('detail');
    if (target !== null) {
      if (!server.detail || !TARGET.test(target)) throw new ServiceError('widgets.error.invalidRequest', 400);
      const part = url.searchParams.get('part') ?? undefined;
      if (part !== undefined && !PART.test(part)) throw new ServiceError('widgets.error.invalidRequest', 400);
      const options = { admin: admin || isDemoMode(), part };
      return NextResponse.json(isDemoMode() ? server.demoDetail?.(instance, target, options) ?? {} : await server.detail(instance, target, options), { headers });
    }
    const summary = isDemoMode() ? demo(instance, server) : await read(instance, server, widget, admin);
    const canControl = !!server.actions && (admin || isDemoMode());
    return NextResponse.json({ ...summary, canControl, ...which(url.searchParams.get('connection'), instance) }, { headers });
  } catch (error) { return failure(error); }
}

async function handlePOST(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return NextResponse.json({ error: 'widgets.error.unauthorized' }, { status: 403, headers });
  try {
    const body = await boundedJson(request);
    const resolved = resolve(request, body.widget, body.widgetId, body.draft, body.connection);
    if (resolved.response) return resolved.response;
    const { instance, server, widget, principal } = resolved;
    const action = typeof body.action === 'string' && server.actions && Object.prototype.hasOwnProperty.call(server.actions, body.action) ? server.actions[body.action] : undefined;
    if (!action) throw new ServiceError('widgets.error.invalidRequest', 400);
    if (body.target !== undefined && (typeof body.target !== 'string' || !TARGET.test(body.target))) throw new ServiceError('widgets.error.invalidRequest', 400);
    const target = body.target as string | undefined;
    if (isDemoMode()) {
      action.demo?.(instance, target);
      return NextResponse.json({ ...demo(instance, server), canControl: true, ...which(body.connection, instance) }, { headers });
    }
    // Who asked for what, in NasDash's own logs.
    console.info(`[${instance.type}] ${principal.username} asked: ${body.action}${target ? ` ${target}` : ''} (${instance.name}).`);
    try { await action.run(instance, target); }
    finally { summaries.delete(key(instance, server, widget)); }
    return NextResponse.json({ ...await read(instance, server, widget, true), canControl: true, ...which(body.connection, instance) }, { headers });
  } catch (error) { return failure(error); }
}
