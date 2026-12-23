import { NextResponse } from 'next/server';
import { readConfig } from '@/lib/config';
import { checkReadAccess, READ_ACCESS } from '@/lib/access';
import { RequestValidationError, readJsonObject, readStringArray } from '@/lib/requestValidation';
import { isDemoMode } from '@/lib/demoMode';
import { collectConfiguredPingTargets, resolveConfiguredPingTarget } from '@/lib/pingTargets';
import { PingRound } from '@/lib/pingRound';
import { recordTaskRun, taskSettings } from '@/lib/tasks';
import { pingUrl, type PingResult } from '@/lib/ping';
import { servedBy, servedNames, type ServedName } from '@/integrations/proxy/served';

export const dynamic = 'force-dynamic';
const MAX_PING_BODY_BYTES = 128 * 1024;
const round = new PingRound();

type PingStatus = Omit<PingResult, 'status'> & { status: string };

const hostOf = (url: string) => { try { return new URL(url).hostname; } catch { return ''; } };

/** An address that answers through a connected reverse proxy names it: "Caddy" rather than "self-signed". */
function withProxy(results: Record<string, PingStatus>, names: readonly ServedName[]): Record<string, PingStatus> {
  if (!names.length) return results;
  for (const [url, result] of Object.entries(results)) {
    const proxy = result.status === 'online' ? servedBy(url, names) : undefined;
    if (proxy) result.proxy = proxy;
  }
  return results;
}

async function pingOne(url: string, allowedTargets: Set<string>) {
  const configuredUrl = resolveConfiguredPingTarget(url, allowedTargets);
  if (!configuredUrl) {
    return { url, status: 'offline', statusText: 'Accès interdit', latency: 0 };
  }

  return { url, ...(await pingUrl(configuredUrl)) };
}

export async function POST(request: Request) {
  const config = readConfig();
  const access = checkReadAccess(
    request,
    config.settings?.securityMode || 'public',
    READ_ACCESS.ping
  );
  if (access.error) return access.error;

  try {
    const body = await readJsonObject(request, MAX_PING_BODY_BYTES);
    const urls = readStringArray(body, 'urls', { maxItems: 50, maxItemLength: 2048 }) || [];

    if (isDemoMode()) {
      const resultMap: Record<string, PingStatus> = {};
      // The demo proxy's broken name does not answer either: the card falls back to its local address.
      const names = await servedNames(config);
      const downHosts = new Set(names.filter(name => name.down).map(name => name.host));
      urls.forEach(url => {
        const isOffline = url.includes('offline') || downHosts.has(hostOf(url));
        const hash = Array.from(url).reduce((value, char) => ((value * 31) + char.charCodeAt(0)) >>> 0, 7);
        const latency = isOffline ? 0 : 4 + (hash % 12);
        resultMap[url] = {
          status: isOffline ? 'offline' : 'online',
          statusText: isOffline ? 'Timeout' : 'OK',
          latency
        };
      });
      return NextResponse.json(withProxy(resultMap, names));
    }

    if (urls.length === 0) {
      return NextResponse.json({});
    }

    const allowedTargets = collectConfiguredPingTargets(config);
    const started = Date.now();

    // Ping all hosts concurrently on the server
    const pingPromises = urls.map(url => pingOne(url, allowedTargets));
    // The proxies' names are read meanwhile (kept two minutes; a proxy that does not answer adds none).
    const [results, names] = await Promise.all([Promise.all(pingPromises), servedNames(config)]);

    // Format as a map: { [url]: { status, statusText, latency } }
    const resultMap = results.reduce((acc, r) => {
      const { url: key, ...result } = r;
      acc[key] = result;
      return acc;
    }, {} as Record<string, PingStatus>);
    const { online, total } = round.add(results, taskSettings(config).pingSeconds * 1500);
    recordTaskRun('service-pings', { ok: true, partial: online < total, note: `${online}/${total}`, durationMs: Date.now() - started });

    return NextResponse.json(withProxy(resultMap, names));
  } catch (err: unknown) {
    if (err instanceof RequestValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Batch ping failed:", err);
    return NextResponse.json({ error: 'Une erreur est survenue.' }, { status: 500 });
  }
}
