import type { IntegrationInstance } from '@/lib/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { array, object, serviceJson, string, ServiceError } from '@/lib/widgetData/services';
import type { KitServer } from '../kitServer';
import { cleanHost, cleanTarget, demoProxy, proxySummary } from '../proxy/shared';

/**
 * Caddy: the names its HTTP servers answer, read from the admin endpoint
 * (`GET /config/apps/http/servers`, the running configuration, whether it came
 * from a Caddyfile or JSON). Read only: NasDash never changes Caddy's
 * configuration; new names are written by the administrator (the widget
 * prepares the Caddyfile blocks to paste).
 */
export const caddyRequest = <T = unknown>(instance: IntegrationInstance, path: string) => serviceJson<T>(instance, path);

type Found = Omit<ProxyRoute, 'state' | 'certificate'>;
const MAX_DEPTH = 8;

/** What a list of handlers does: the upstreams of its reverse proxies, else files or a redirect. */
function handled(handlers: unknown[], depth: number, found: Found[]): { targets: string[]; kind: Found['kind'] } {
  const targets: string[] = [];
  let kind: Found['kind'] | undefined;
  for (const handler of handlers.map(object)) {
    const name = string(handler.handler);
    if (name === 'reverse_proxy') {
      kind = 'proxy';
      // A transport with `tls` speaks HTTPS to the application.
      const secure = object(handler.transport).tls !== undefined;
      for (const upstream of array(handler.upstreams).map(object)) {
        const dial = cleanTarget(upstream.dial);
        if (dial) targets.push(secure ? `https://${dial}` : dial);
      }
    } else if (name === 'subroute') {
      const inner = walk(array(handler.routes), depth + 1, found);
      targets.push(...inner.targets);
      if (inner.kind && (kind === undefined || inner.kind === 'proxy')) kind = inner.kind;
    } else if (name === 'file_server' && kind === undefined) kind = 'files';
    else if (name === 'static_response' && kind === undefined && object(handler.headers).Location !== undefined) kind = 'redirect';
  }
  return { targets, kind: kind ?? 'other' };
}

/**
 * The routes of one server or subroute. A route matching hosts is a name of
 * its own; a route without hosts belongs to the names around it.
 */
function walk(routes: unknown[], depth: number, found: Found[]): { targets: string[]; kind?: Found['kind'] } {
  if (depth > MAX_DEPTH) return { targets: [] };
  const targets: string[] = [];
  let kind: Found['kind'] | undefined;
  for (const route of routes.map(object)) {
    const own = array(route.match).flatMap(match => array(object(match).host)).map(cleanHost).filter((host): host is string => !!host);
    const result = handled(array(route.handle), depth, found);
    if (own.length) {
      for (const host of own) found.push({ host, targets: result.targets, kind: result.kind });
    } else {
      targets.push(...result.targets);
      if (result.kind !== 'other' && (kind === undefined || result.kind === 'proxy')) kind = result.kind;
    }
  }
  return { targets, kind };
}

/** The names in Caddy's `apps.http.servers`. */
export function caddyRoutes(answer: unknown): Found[] {
  // No HTTP app yet: Caddy answers null.
  if (answer === null) return [];
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw new ServiceError('widgets.error.parse');
  const found: Found[] = [];
  for (const server of Object.values(answer as Record<string, unknown>).map(object)) {
    if (!Array.isArray(server.routes) && !Array.isArray(server.listen)) throw new ServiceError('widgets.error.parse');
    walk(array(server.routes), 0, found);
  }
  return found;
}

/** The names of the running configuration, unchecked. */
export const caddyFound = async (instance: IntegrationInstance) => caddyRoutes(await caddyRequest(instance, '/config/apps/http/servers'));

export const caddyKit: KitServer<ProxyDomainsSummary> = {
  // Each reading also checks every name: shared for two minutes.
  ttlMs: 120_000,
  collect: async instance => proxySummary(instance, 'caddy', await caddyFound(instance)),
  test: async instance => { await caddyFound(instance); },
  demo: instance => demoProxy(instance, 'caddy'),
};
