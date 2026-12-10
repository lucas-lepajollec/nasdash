import type { DashboardConfig, IntegrationInstance } from '@/lib/types';
import type { ProxyDomainsSummary } from '@/lib/widgetData/contracts';
import { isDemoMode } from '@/lib/demoMode';
import { TtlCache } from '@/lib/widgetData/cache';
import { serviceIdentity } from '@/lib/widgetData/services';
import { caddyFound } from '../caddy/collect';
import { npmFound } from '../npm/collect';
import { traefikFound } from '../traefik/collect';
import { demoProxy, type Found } from './shared';
import type { ServedName } from '@/lib/proxyNames';

/**
 * The names the connected reverse proxies serve, for the service cards: which
 * proxy serves an address (its name replaces "self-signed" next to OK), and
 * which name leads to a service's local address (its proxy address, filled
 * in the service form). Read from each proxy's configuration, without the
 * widget's checks, and kept two minutes.
 */

export { servedBy, nameFor, addressKey, type ServedName } from '@/lib/proxyNames';

type ProxyType = ProxyDomainsSummary['provider'];
const READERS: Record<ProxyType, (instance: IntegrationInstance) => Promise<Found[]>> = { caddy: caddyFound, npm: npmFound, traefik: traefikFound };
const isProxy = (type: string): type is ProxyType => Object.prototype.hasOwnProperty.call(READERS, type);
const cache = new TtlCache<Found[]>(120_000, 20, 10 * 60_000);

/** Every name served to an application, across the connected proxies (a proxy that cannot be read adds none). */
export async function servedNames(config: Pick<DashboardConfig, 'integrations'>): Promise<ServedName[]> {
  const lists = await Promise.all((config.integrations ?? []).map(async instance => {
    const type = instance.type;
    if (!isProxy(type)) return [];
    try {
      const found = isDemoMode() ? demoProxy(instance, type).routes : await cache.get(serviceIdentity(instance), () => READERS[type](instance));
      return found
        .filter(route => route.kind === 'proxy' && !route.disabled && !route.host.startsWith('*.'))
        .map(route => ({ host: route.host, targets: route.targets, proxy: instance.name || type, ...('state' in route && route.state === 'down' ? { down: true } : {}) }));
    } catch {
      return [];
    }
  }));
  return lists.flat();
}
