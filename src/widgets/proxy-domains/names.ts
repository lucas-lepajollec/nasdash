import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';

/**
 * Names waiting to be added to the reverse proxy, and the configuration that
 * adds them. NasDash never writes the proxy's configuration: an administrator
 * lists names in the widget (kept in its settings, `settings.pending`), copies
 * the prepared blocks into Caddy, Traefik or Nginx Proxy Manager, and each
 * name leaves the list once the proxy serves it.
 */

// A type, not an interface: it is saved as is in the widget's JSON settings.
export type PendingName = {
  id: string;
  /** The whole name: `media.home.arpa`. */
  host: string;
  /** Where the proxy should send it: `http://192.168.1.20:8096`. */
  target: string;
  /** The category service it was chosen from, for its logo and name. */
  service?: string;
};

export const PENDING_MAX = 60;
/** The domain reserved for home networks (RFC 8375), when nothing else says which. */
export const DEFAULT_DOMAIN = 'home.arpa';
/** An example label, shown in an empty name field. */
export const EXAMPLE_LABEL = 'media';
/** One label of a name: what an administrator types before the domain. */
export const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** The saved list, cleaned: unknown entries are dropped, values are bounded. */
export function pendingNames(value: unknown): PendingName[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    const { id, host, target, service } = item as Record<string, unknown>;
    if (typeof id !== 'string' || typeof host !== 'string' || typeof target !== 'string') return [];
    const url = targetUrl(target);
    if (!DOMAIN.test(host) || !url) return [];
    return [{ id: id.slice(0, 40), host, target: url, ...(typeof service === 'string' && service ? { service: service.slice(0, 80) } : {}) }];
  }).slice(0, PENDING_MAX);
}

export const newPendingId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A domain typed in the settings, cleaned (`.home.arpa` → `home.arpa`), or undefined. */
export function cleanDomain(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const domain = value.trim().toLowerCase().replace(/^\*?\.+/, '').replace(/\.$/, '');
  return domain.length <= 200 && (DOMAIN.test(domain) || LABEL.test(domain)) ? domain : undefined;
}

/** The domain most names share (`home.arpa` for `media.home.arpa`, `git.home.arpa`…): the default for new names. */
export function usualDomain(routes: readonly Pick<ProxyRoute, 'host'>[]): string | undefined {
  const counts = new Map<string, number>();
  for (const { host } of routes) {
    const dot = host.indexOf('.');
    if (dot <= 0 || host.startsWith('*.')) continue;
    const domain = host.slice(dot + 1);
    if (domain.includes('.') || ['lan', 'local', 'internal', 'home', 'test'].includes(domain)) counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
}

/** A label from a service name: `Audiobookshelf` → `audiobookshelf`, `Home Assistant` → `home-assistant`. */
export function labelOf(name: string): string {
  return name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63).replace(/-+$/, '');
}

/** An address the proxy can send to (`http://…` or `https://…` with a host), normalized without its path; else undefined. */
export function targetUrl(value: string): string | undefined {
  const text = value.trim();
  if (!text || text.length > 300) return undefined;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname || url.username || url.password) return undefined;
    return `${url.protocol}//${url.host}`;
  } catch { return undefined; }
}

/** `host:port` of an address, with the scheme's port when it has none. */
export function hostPort(target: string): string {
  const url = new URL(target);
  return `${url.hostname}:${url.port || (url.protocol === 'https:' ? '443' : '80')}`;
}

/** Names of a local network get certificates from the proxy's own authority (Caddy's `tls internal`). */
export function isLocalDomain(host: string): boolean {
  return /\.(home\.arpa|lan|local|internal|home|test|localhost)$/.test(host) || !host.includes('.');
}

/** What a name already is: served by the proxy, or listed as waiting. */
export function nameTaken(host: string, routes: readonly Pick<ProxyRoute, 'host'>[], pending: readonly PendingName[]): 'served' | 'pending' | undefined {
  if (routes.some(route => route.host === host)) return 'served';
  if (pending.some(name => name.host === host)) return 'pending';
  return undefined;
}

/** Caddyfile site blocks, one per name, in the style of a hand-written Caddyfile (tabs). */
export function caddyBlocks(names: readonly PendingName[], internal: (host: string) => boolean = isLocalDomain): string {
  return names.map(name => {
    const secure = name.target.startsWith('https:');
    const lines = [`${name.host} {`];
    if (internal(name.host)) lines.push('\ttls internal');
    if (secure) {
      // An application on HTTPS usually has its own self-signed certificate.
      lines.push(`\treverse_proxy ${name.target} {`, '\t\ttransport http {', '\t\t\ttls_insecure_skip_verify', '\t\t}', '\t}');
    } else lines.push(`\treverse_proxy ${hostPort(name.target)}`);
    lines.push('}');
    return lines.join('\n');
  }).join('\n\n');
}

/** A router and a service per name, for Traefik's file provider (dynamic configuration). */
export function traefikYaml(names: readonly PendingName[]): string {
  const key = (host: string) => host.split('.')[0].replace(/[^a-z0-9-]/g, '-') || 'name';
  const keys = new Map<string, string>();
  for (const name of names) {
    let candidate = key(name.host);
    for (let index = 2; [...keys.values()].includes(candidate); index++) candidate = `${key(name.host)}-${index}`;
    keys.set(name.id, candidate);
  }
  const routers = names.flatMap(name => [`    ${keys.get(name.id)}:`, `      rule: "Host(\`${name.host}\`)"`, `      service: ${keys.get(name.id)}`, '      tls: {}']);
  const services = names.flatMap(name => [`    ${keys.get(name.id)}:`, '      loadBalancer:', '        servers:', `          - url: "${name.target}"`]);
  return ['http:', '  routers:', ...routers, '  services:', ...services].join('\n');
}

/** What to type in Nginx Proxy Manager's "Add Proxy Host" form, per name. */
export function npmFields(names: readonly PendingName[]): { host: string; scheme: string; forwardHost: string; port: string }[] {
  return names.map(name => {
    const url = new URL(name.target);
    return { host: name.host, scheme: url.protocol.replace(':', ''), forwardHost: url.hostname, port: url.port || (url.protocol === 'https:' ? '443' : '80') };
  });
}

/** The whole text to copy for a proxy (Nginx Proxy Manager has a form, not a file: one line per name). */
export function configText(provider: ProxyDomainsSummary['provider'], names: readonly PendingName[]): string {
  if (provider === 'caddy') return caddyBlocks(names);
  if (provider === 'traefik') return traefikYaml(names);
  return npmFields(names).map(field => `${field.host}  →  ${field.scheme}://${field.forwardHost}:${field.port}`).join('\n');
}

/** The machine part of a target, for grouping by machine: `192.168.1.20`, `jellyfin`. */
export function targetMachine(target: string): string {
  const url = targetUrl(target);
  return url ? new URL(url).hostname : target.split(':')[0];
}
