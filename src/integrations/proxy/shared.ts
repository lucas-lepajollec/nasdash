import http from 'node:http';
import https from 'node:https';
import type { TLSSocket } from 'node:tls';
import type { IntegrationInstance } from '@/lib/types';
import type { ProxyCertificate, ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';

/**
 * What Caddy, Nginx Proxy Manager and Traefik share: their names merged into
 * one list, NasDash's own check of each name, and the fictional demo.
 *
 * The check is one request to `https://<name>/` (then `http://` when the name
 * has no HTTPS), the way a browser opens it: it proves the name resolves, the
 * proxy answers and its application is up (a 502, 503 or 504 means the proxy
 * cannot reach it), and reads the certificate presented. It sends nothing but
 * the request line, reads nothing but the status, and accepts any certificate:
 * a local authority (Caddy's `tls internal`) is reported as such, not as an error.
 */

/** Names listed (the rest is only counted) and names checked at once. */
export const MAX_ROUTES = 80;
const CONCURRENCY = 6;
const TIMEOUT_MS = 4000;
/** A host name a proxy serves: letters, digits, hyphens and dots, with an optional leading wildcard. */
const HOST = /^(\*\.)?[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?)*$/;

export const cleanHost = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const host = value.trim().toLowerCase().replace(/\.$/, '');
  return host.length <= 253 && HOST.test(host) ? host : undefined;
};
export const cleanTarget = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const target = value.trim();
  return target && target.length <= 200 && !/\s/.test(target) ? target : undefined;
};

/** A name as the proxy's configuration gives it, before NasDash checks it. */
export type Found = Omit<ProxyRoute, 'state' | 'certificate'>;

/** The names of one proxy, one entry per name (a name served twice keeps all its targets), sorted. */
export function mergeRoutes(found: Found[]): Found[] {
  const byHost = new Map<string, Found>();
  for (const route of found) {
    const known = byHost.get(route.host);
    if (!known) { byHost.set(route.host, { ...route, targets: [...new Set(route.targets)] }); continue; }
    known.targets = [...new Set([...known.targets, ...route.targets])];
    if (known.kind !== 'proxy' && route.kind === 'proxy') known.kind = 'proxy';
    if (known.disabled && !route.disabled) delete known.disabled;
  }
  return [...byHost.values()].sort((a, b) => a.host.localeCompare(b.host));
}

type Probe = Pick<ProxyRoute, 'state' | 'certificate'>;

function issuerOf(issuer: Record<string, string | string[] | undefined> | undefined): string | undefined {
  const value = issuer?.O ?? issuer?.CN;
  const text = Array.isArray(value) ? value[0] : value;
  return text ? text.slice(0, 120) : undefined;
}

/** One request to a name over one scheme: its state, and the certificate when it is HTTPS. */
type Answer = Probe & { code?: string; toHttps?: boolean };
function request(host: string, secure: boolean): Promise<Answer> {
  return new Promise(resolve => {
    let settled = false;
    const done = (probe: Answer) => { if (!settled) { settled = true; resolve(probe); } };
    const client = secure ? https : http;
    // The check reads untrusted certificates on purpose (self-signed, internal CA) to show who signed them;
    // `trusted` reports the real verdict, and the request carries no credentials and reads no content.
    const req = client.request({ host, port: secure ? 443 : 80, path: '/', method: 'GET', headers: { 'User-Agent': 'NasDash', Connection: 'close' }, ...(secure ? { servername: host, rejectUnauthorized: false } : {}) }, response => {
      let certificate: ProxyCertificate | undefined;
      if (secure) {
        const socket = response.socket as TLSSocket;
        const peer = socket.getPeerCertificate?.();
        if (peer && Object.keys(peer).length) {
          const notAfter = Date.parse(peer.valid_to), notBefore = Date.parse(peer.valid_from);
          certificate = {
            issuer: issuerOf(peer.issuer as unknown as Record<string, string>),
            ...(Number.isFinite(notAfter) ? { notAfter } : {}),
            ...(Number.isFinite(notBefore) ? { notBefore } : {}),
            trusted: socket.authorized === true,
          };
        }
      }
      const status = response.statusCode ?? 0;
      const toHttps = status >= 300 && status < 400 && /^https:/i.test(String(response.headers.location ?? ''));
      response.resume();
      req.destroy();
      done({ state: status === 502 || status === 503 || status === 504 ? 'down' : 'up', ...(certificate ? { certificate } : {}), ...(toHttps ? { toHttps } : {}) });
    });
    req.setTimeout(TIMEOUT_MS, () => { req.destroy(); done({ state: 'down', code: 'TIMEOUT' }); });
    req.on('error', (error: NodeJS.ErrnoException) => done({ state: error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN' ? 'unresolved' : 'down', code: error.code }));
    req.end();
  });
}

/** The check of one name: HTTPS first, plain HTTP when the name has no HTTPS at all. */
export async function probeHost(host: string): Promise<Probe> {
  const secure = await request(host, true);
  const answer = { state: secure.state, ...(secure.certificate ? { certificate: secure.certificate } : {}) };
  // Only a name refusing HTTPS outright is asked over HTTP; one sending back to HTTPS is as broken as its HTTPS.
  if (secure.state !== 'down' || !secure.code || secure.code === 'TIMEOUT') return answer;
  const plain = await request(host, false);
  return plain.state === 'up' && !plain.toHttps ? { state: 'up' } : answer;
}

/** Checks the listed names, a few at a time; wildcards and disabled names are not checked. */
export async function probeRoutes(routes: Found[], probe: (host: string) => Promise<Probe> = probeHost): Promise<ProxyRoute[]> {
  const result: ProxyRoute[] = routes.map(route => ({ ...route, state: 'unknown' }));
  let next = 0;
  const worker = async () => {
    while (next < result.length) {
      const route = result[next++];
      if (route.host.startsWith('*.') || route.disabled) continue;
      Object.assign(route, await probe(route.host));
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, result.length) }, worker));
  return result;
}

export async function proxySummary(instance: IntegrationInstance, provider: ProxyDomainsSummary['provider'], found: Found[], now = Date.now(), probe?: (host: string) => Promise<Probe>): Promise<ProxyDomainsSummary> {
  const merged = mergeRoutes(found);
  return { provider, name: instance.name, routes: await probeRoutes(merged.slice(0, MAX_ROUTES), probe), total: merged.length, fetchedAt: now };
}

const HOUR = 3_600_000, DAY = 24 * HOUR;

/**
 * The public demo: a small home lab behind its proxy, with invented names and
 * documentation addresses only. One application is down; with Let's Encrypt
 * (Nginx Proxy Manager, Traefik) one certificate ends soon.
 */
export function demoProxy(instance: IntegrationInstance, provider: ProxyDomainsSummary['provider'], now = Date.now()): ProxyDomainsSummary {
  const local = provider === 'caddy';
  const issuer = local ? 'Caddy Local Authority' : "Let's Encrypt";
  const certificate = (left: number, trusted = !local): ProxyCertificate => ({ issuer, notAfter: now + left, notBefore: now - (local ? 12 * HOUR - left : 90 * DAY - left), trusted });
  const domain = local ? 'home.arpa' : 'lab.example.com';
  const route = (name: string, target: string, left: number, extra: Partial<ProxyRoute> = {}): ProxyRoute => ({
    host: `${name}.${domain}`, targets: [target], kind: 'proxy', state: 'up', certificate: certificate(left), ...extra,
  });
  const routes: ProxyRoute[] = [
    // Names of the demo's own services (their logos show in the Domains widget).
    route('cloud', '192.0.2.20:8080', 11 * HOUR + (local ? 0 : 60 * DAY)),
    route('photos', '192.0.2.20:2283', 10 * HOUR + (local ? 0 : 52 * DAY)),
    route('media', '192.0.2.20:8096', 9 * HOUR + (local ? 0 : 41 * DAY)),
    route('music', '192.0.2.20:4533', 11 * HOUR + (local ? 0 : 75 * DAY)),
    route('docs', '192.0.2.30:8000', 8 * HOUR + (local ? 0 : 6 * DAY)),
    route('books', '192.0.2.20:5000', 10 * HOUR + (local ? 0 : 33 * DAY)),
    route('vault', '192.0.2.20:8222', local ? -2 * HOUR : -1 * DAY, { state: 'down' }),
    route('home', '192.0.2.40:8123', 7 * HOUR + (local ? 0 : 19 * DAY)),
    route('grafana', '192.0.2.30:3000', 11 * HOUR + (local ? 0 : 64 * DAY)),
    ...(local ? [{ host: `ca.${domain}`, targets: [], kind: 'files' as const, state: 'up' as const }] : []),
  ].sort((a, b) => a.host.localeCompare(b.host));
  return { provider, name: instance.name, routes, total: routes.length, fetchedAt: now };
}
