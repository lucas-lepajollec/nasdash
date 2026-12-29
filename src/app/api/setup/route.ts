import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { readConfig, writeConfig } from '@/lib/config';
import { isDemoMode } from '@/lib/demoMode';
import { boundedJson } from '@/lib/widgetData/services';
import { signInWallpaper } from '@/lib/wallpapers';
import { readCustomThemes } from '@/lib/customThemes';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

/**
 * GET: what the sign-in and first-start screens need before anyone is signed in — whether this installation is new,
 * and how to dress the screen like the dashboard (its wallpaper or none, theme, light or dark, language, the
 * surfaces' glass). Nothing else.
 */
export async function GET() {
  const settings = readConfig().settings ?? {};
  const customTheme = readCustomThemes(settings.customThemes).find(theme => theme.id === settings.theme);
  const mobile = signInWallpaper(settings.mobileWallpaper, 'mobile');
  return NextResponse.json({
    pending: !isDemoMode() && settings.setupPending === true,
    wallpaper: signInWallpaper(settings.backgroundImage),
    ...(mobile ? { mobileWallpaper: mobile } : {}),
    theme: typeof settings.theme === 'string' && /^[a-z0-9-]{1,40}$/.test(settings.theme) ? settings.theme : 'nasdash',
    ...(customTheme ? { customTheme } : {}),
    mode: settings.mode === 'light' ? 'light' : 'dark',
    language: settings.uiLanguage ?? null,
    font: settings.interfaceFont === 'sans' ? 'sans' : 'mono',
    // The look of the dashboard's surfaces, so signing in looks like what follows.
    glass: {
      opacity: typeof settings.cardOpacity === 'number' && settings.cardOpacity < 1 ? settings.cardOpacity : 0.6,
      blur: typeof settings.surfaceBlur === 'number' && settings.surfaceBlur > 0 ? settings.surfaceBlur : 24,
      dim: typeof settings.wallpaperDim === 'number' ? settings.wallpaperDim : 0.15,
    },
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
    if (!writeConfig(config)) return NextResponse.json({ error: 'Impossible d’enregistrer la configuration.' }, { status: 500, headers });
  }
  return NextResponse.json({ pending: false }, { headers });
}
