import type { IntegrationInstance } from '@/lib/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { array, object, serviceJson, string, ServiceError } from '@/lib/widgetData/services';
import { basicHeaders } from '../downloads/shared';
import type { KitServer } from '../kitServer';
import { cleanHost, cleanTarget, demoProxy, proxySummary } from '../proxy/shared';

/**
 * Traefik: the HTTP routers of its API (`/api/http/routers`), their `Host`
 * rules and the servers of their services (`/api/http/services`). Its own
 * routers (`@internal`) are left out. Read only.
 */
export const traefikRequest = <T = unknown>(instance: IntegrationInstance, path: string) =>
  serviceJson<T>(instance, path, { headers: instance.settings.auth === 'basic' ? basicHeaders(instance) : {} });

type Found = Omit<ProxyRoute, 'state' | 'certificate'>;
const PAGE = '?per_page=500';

/** The names of a rule: every `Host(…)` (v2 lists several in one, v3 joins them with `||`). */
export function ruleHosts(rule: string): string[] {
  const hosts: string[] = [];
  for (const match of rule.matchAll(/\bHost\(([^)]{0,2000})\)/g)) {
    for (const name of match[1].matchAll(/[`"']([^`"']{1,253})[`"']/g)) {
      const host = cleanHost(name[1]);
      if (host) hosts.push(host);
    }
  }
  return [...new Set(hosts)];
}

export function traefikRoutes(routers: unknown, services: unknown): Found[] {
  if (!Array.isArray(routers) || !Array.isArray(services)) throw new ServiceError('widgets.error.parse');
  const servers = new Map(array(services).map(object).map(service => [
    string(service.name),
    array(object(service.loadBalancer).servers).map(server => cleanTarget(string(object(server).url))).filter((url): url is string => !!url),
  ]));
  return array(routers).map(object).filter(router => string(router.provider) !== 'internal').flatMap(router => {
    const provider = string(router.provider);
    const service = string(router.service);
    // A service named without its provider is the router's own provider's.
    const targets = servers.get(service.includes('@') ? service : `${service}@${provider}`) ?? [];
    const disabled = string(router.status) === 'disabled';
    return ruleHosts(string(router.rule)).map(host => ({ host, targets, kind: 'proxy' as const, ...(disabled ? { disabled: true } : {}) }));
  });
}

/** The routers' names and their servers, unchecked. */
export async function traefikFound(instance: IntegrationInstance): Promise<Found[]> {
  const [routers, services] = await Promise.all([traefikRequest(instance, `/api/http/routers${PAGE}`), traefikRequest(instance, `/api/http/services${PAGE}`)]);
  return traefikRoutes(routers, services);
}

export const traefikKit: KitServer<ProxyDomainsSummary> = {
  // Each reading also checks every name: shared for two minutes.
  ttlMs: 120_000,
  collect: async instance => proxySummary(instance, 'traefik', await traefikFound(instance)),
  test: async instance => { await traefikFound(instance); },
  demo: instance => demoProxy(instance, 'traefik'),
};
