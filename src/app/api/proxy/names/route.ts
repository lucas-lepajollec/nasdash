import { NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { readConfig } from '@/lib/config';
import { servedNames } from '@/integrations/proxy/served';

/**
 * The names the connected reverse proxies serve and where they lead, for the
 * service form (administrators): a service's local address finds its proxy
 * address there.
 */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const denied = checkAdmin(request);
  if (denied) return NextResponse.json({ error: 'widgets.error.unauthorized' }, { status: 403, headers });
  return NextResponse.json({ names: await servedNames(readConfig()) }, { headers });
}
