import type { IntegrationInstance } from '@/lib/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { array, number, object, serviceIdentity, serviceJson, string, ServiceError } from '@/lib/widgetData/services';
import type { KitServer } from '../kitServer';
import { cleanHost, cleanTarget, demoProxy, proxySummary } from '../proxy/shared';

/**
 * Nginx Proxy Manager: its proxy hosts (`GET /api/nginx/proxy-hosts`), with a
 * token asked from the account (`POST /api/tokens`) and kept in memory until
 * shortly before it expires. Read only.
 */
const tokens = new Map<string, { token: string; until: number }>();
const TOKEN_MARGIN_MS = 10 * 60_000;

async function token(instance: IntegrationInstance, fresh = false): Promise<string> {
  const key = serviceIdentity(instance);
  const known = tokens.get(key);
  if (!fresh && known && known.until > Date.now()) return known.token;
  const answer = object(await serviceJson(instance, '/api/tokens', { method: 'POST', json: { identity: instance.settings.username ?? '', secret: instance.secrets?.password ?? '' } }));
  const value = string(answer.token);
  if (!value) throw new ServiceError('integrations.error.authentication');
  const expires = Date.parse(string(answer.expires));
  tokens.set(key, { token: value, until: (Number.isFinite(expires) ? expires : Date.now() + 3_600_000) - TOKEN_MARGIN_MS });
  return value;
}

/** A request with the account's token; a token refused once is asked again. */
export async function npmRequest<T = unknown>(instance: IntegrationInstance, path: string): Promise<T> {
  const ask = async (fresh: boolean) => serviceJson<T>(instance, path, { headers: { Authorization: `Bearer ${await token(instance, fresh)}` } });
  try { return await ask(false); }
  catch (error) {
    if (error instanceof ServiceError && error.key === 'integrations.error.authentication') return ask(true);
    throw error;
  }
}

type Found = Omit<ProxyRoute, 'state' | 'certificate'>;

/** One name per domain of each proxy host, sending to its scheme, host and port. */
export function npmRoutes(answer: unknown): Found[] {
  if (!Array.isArray(answer)) throw new ServiceError('widgets.error.parse');
  return array(answer).map(object).flatMap(host => {
    const forward = cleanTarget(string(host.forward_host));
    const port = number(host.forward_port);
    const scheme = string(host.forward_scheme) === 'https' ? 'https://' : '';
    const target = forward ? `${scheme}${forward}${port ? `:${port}` : ''}` : undefined;
    const disabled = host.enabled === false || host.enabled === 0;
    return array(host.domain_names).map(cleanHost).filter((name): name is string => !!name)
      .map(name => ({ host: name, targets: target ? [target] : [], kind: 'proxy' as const, ...(disabled ? { disabled: true } : {}) }));
  });
}

/** The proxy hosts, unchecked. */
export const npmFound = async (instance: IntegrationInstance) => npmRoutes(await npmRequest(instance, '/api/nginx/proxy-hosts'));

export const npmKit: KitServer<ProxyDomainsSummary> = {
  // Each reading also checks every name: shared for two minutes.
  ttlMs: 120_000,
  collect: async instance => proxySummary(instance, 'npm', await npmFound(instance)),
  test: async instance => { await npmFound(instance); },
  demo: instance => demoProxy(instance, 'npm'),
};
