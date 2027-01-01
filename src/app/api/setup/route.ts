import { version as productVersion } from '../../../../package.json';
import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { readConfig, writeConfig } from '@/lib/config';
import { isDemoMode } from '@/lib/demoMode';
import { boundedJson } from '@/lib/widgetData/services';
import { publicLook } from '@/lib/dashboardLook';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

/**
 * GET: what the sign-in and first-start screens need before anyone is signed in — whether this installation is new,
 * its language, and how to dress the screen like the dashboard (Appearance). Nothing else.
 */
export async function GET() {
  const settings = readConfig().settings ?? {}, demo = isDemoMode();
  return NextResponse.json({
    pending: !demo && settings.setupPending === true,
    ...(demo ? { demo: true } : {}),
    language: settings.uiLanguage ?? null,
    look: publicLook(settings),
  }, { headers });
}

/** POST { action: 'complete' }: the administrator finished or skipped the first-run guide. */
export async function POST(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  const body = await boundedJson(request).catch(() => null);
  if (!body || body.action !== 'complete') return NextResponse.json({ error: 'widgets.error.invalidRequest' }, { status: 400, headers });
  if (isDemoMode()) return NextResponse.json({ pending: false }, { headers });
  const config = readConfig();
  if (config.settings.setupPending) {
    delete config.settings.setupPending;
    // Nothing is new to someone who starts today.
    config.settings.newsSeen = productVersion;
    if (!writeConfig(config)) return NextResponse.json({ error: 'Impossible d’enregistrer la configuration.' }, { status: 500, headers });
  }
  return NextResponse.json({ pending: false }, { headers });
}
