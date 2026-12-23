import type { Service } from './types';

/**
 * Where a service opens. Through the reverse proxy first, when asked: while
 * its address does not answer, the local address is used instead (`proxyDown`).
 */
export function serviceAddress(service: Service, pings: Record<string, { status: string } | undefined>): { url?: string; viaProxy: boolean; proxyDown: boolean } {
  const proxyUrl = service.proxyUrl || undefined;
  const proxyDown = Boolean(service.proxyFirst && proxyUrl && service.localUrl && pings[proxyUrl]?.status === 'offline');
  const viaProxy = Boolean(proxyUrl && ((service.proxyFirst && !proxyDown) || !service.localUrl));
  return { url: (viaProxy ? proxyUrl : service.localUrl) || undefined, viaProxy, proxyDown };
}
