/**
 * The names served by the connected reverse proxies, as the service cards and
 * the service form use them (client and server): which proxy serves an
 * address, and which name leads to a local address.
 */

export interface ServedName {
  host: string;
  targets: string[];
  /** The connection's name, as set in Integrations: "Caddy". */
  proxy: string;
  /** The public demo only: a fictional name that does not answer. */
  down?: boolean;
}

/** `host:port` of an address (`http://` when it has no scheme, the scheme's port when it has none), lower case. */
export function addressKey(value: string): string | undefined {
  const text = value.trim();
  if (!text) return undefined;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    return `${url.hostname.toLowerCase()}:${url.port || (url.protocol === 'https:' ? '443' : '80')}`;
  } catch {
    return undefined;
  }
}

const hostname = (value: string) => {
  try { return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`).hostname.toLowerCase(); } catch { return undefined; }
};

/** The proxy serving an address's name (`https://media.home.arpa` → "Caddy"), if one does. */
export function servedBy(url: string, names: readonly ServedName[]): string | undefined {
  const host = hostname(url);
  return host ? names.find(name => name.host === host)?.proxy : undefined;
}

/** The name that leads to a local address (`http://192.168.1.20:8096` → media.home.arpa), if a proxy has one. */
export function nameFor(localUrl: string, names: readonly ServedName[]): ServedName | undefined {
  const key = addressKey(localUrl);
  if (!key) return undefined;
  return names.find(name => name.targets.some(target => addressKey(target) === key));
}

/** Integration types that are reverse proxies (their names give services a proxy address). */
export const PROXY_TYPES: readonly string[] = ['caddy', 'npm', 'traefik'];

/** Whether a reverse proxy is connected: services only offer a proxy address then (or when they already have one). */
export function hasProxy(integrations: readonly { type: string }[] | undefined): boolean {
  return (integrations ?? []).some(instance => PROXY_TYPES.includes(instance.type));
}
