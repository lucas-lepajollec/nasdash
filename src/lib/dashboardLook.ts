import { applyAccent, applyCardOpacity, applySoftEdges, applyWallpaperDim } from '@/lib/appearance';
import { applyThemeClass, applyThemeRules, draftWallpaperTheme, isLightTheme, knownTheme, readCustomThemes, themeRule, wallpaperTheme, type ThemeDraft } from '@/lib/customThemes';
import type { DashboardConfig } from '@/lib/types';
import { resolveWallpaper, signInWallpaper } from '@/lib/wallpapers';

/**
 * What Appearance decides, applied to the page in one place: by the dashboard, and by what comes before it (signing
 * in, the first-start guide), which gets the same settings from `/api/setup`. A new setting of Appearance goes in
 * `LOOK_KEYS` and in `applyDashboardLook`, and every screen follows it.
 */
export const LOOK_KEYS = [
  'theme', 'mode', 'customThemes', 'accentColor', 'accentPresence', 'interfaceFont', 'globalFont', 'backgroundImage', 'wallpaperDim',
  'borderRadius', 'cardOpacity', 'surfaceBlur', 'softEdges', 'hideOutlines',
  'mobileTheme', 'mobileWallpaper', 'mobileBorderRadius', 'mobileCardOpacity', 'mobileGlobalFont',
] as const satisfies readonly (keyof DashboardConfig['settings'])[];
export type DashboardLook = Pick<DashboardConfig['settings'], (typeof LOOK_KEYS)[number]>;

/** The part anyone may read before signing in: no picture by its own address, no theme that is not worn. */
export function publicLook(settings: Partial<DashboardConfig['settings']>): DashboardLook {
  const look = Object.fromEntries(LOOK_KEYS.flatMap(key => (settings[key] === undefined ? [] : [[key, settings[key]]]))) as DashboardLook;
  const worn = readCustomThemes(settings.customThemes).filter(theme => theme.id === settings.theme || theme.id === settings.mobileTheme);
  const wallpaper = signInWallpaper(settings.backgroundImage), mobile = signInWallpaper(settings.mobileWallpaper, 'mobile');
  delete look.customThemes; delete look.backgroundImage; delete look.mobileWallpaper;
  return { ...look, ...(worn.length ? { customThemes: worn } : {}), ...(wallpaper ? { backgroundImage: wallpaper } : {}), ...(mobile ? { mobileWallpaper: mobile } : {}) };
}

/** Dresses the page, and keeps what the next visit needs for its first paint. Returns the wallpaper to show ('' for none). */
export function applyDashboardLook(look: Partial<DashboardLook>, phone: boolean, draft: ThemeDraft | null = null): string {
  const { body } = document;
  const themes = readCustomThemes(look.customThemes), theme = knownTheme((phone && look.mobileTheme) || look.theme, themes);
  if (!draft) applyThemeRules(themes);
  // Values equal to the historical defaults (written into every configuration by config.example.json) count as "not
  // customised", so the interface's own radius, opacity and font show. Values the user actually chose still win.
  const custom = <T,>(value: T | undefined, legacyDefault: T): T | undefined => (value === legacyDefault ? undefined : value);
  // Phones: their own value when one was chosen, otherwise the general one (a phone value left at that default
  // inherits, it does not reset it).
  const phoneFirst = <T,>(own: T | undefined, general: T | undefined, legacyDefault: T): T | undefined =>
    (phone ? custom(own || own === 0 ? own : undefined, legacyDefault) : undefined) ?? custom(general, legacyDefault);

  // The wallpaper that follows the theme becomes that theme's picture (light or dark for NasDash's own theme).
  const wallpaper = resolveWallpaper((phone && look.mobileWallpaper) || look.backgroundImage || '',
    draft ? draftWallpaperTheme(draft) : wallpaperTheme(theme, themes), phone, draft ? draft.light : (look.mode || 'dark') === 'light');
  const remember = (key: string, value: string | undefined) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* Restricted browser storage. */ } };
  if (!wallpaper) document.documentElement.style.removeProperty('--nd-boot-wallpaper');
  Object.assign(body.style, { backgroundColor: wallpaper ? 'transparent' : '', backgroundImage: '', backgroundSize: '', backgroundAttachment: '', backgroundPosition: '', backgroundRepeat: '' });

  if (!draft) {
    const own = themes.find(item => item.id === theme), light = isLightTheme(theme, look.mode || 'dark', themes);
    applyThemeClass(theme, light);
    // Accent colour chosen in Appearance; otherwise the theme's own accent.
    applyAccent(look.accentColor);
    remember('nd-theme-preset', theme);
    remember('nd-theme-css', own && themeRule(own));
    remember('nd-bg-preset', wallpaper);
    remember('nd-theme', light ? 'light' : 'dark');
  }

  // How far the accent goes (tokens.css).
  body.setAttribute('data-accent', look.accentPresence ?? 'balanced');
  body.toggleAttribute('data-outlines', !!look.hideOutlines);
  if (look.hideOutlines) body.setAttribute('data-outlines', 'off');
  const blur = look.surfaceBlur ?? 0;
  if (blur > 0) { body.style.setProperty('--nd-surface-blur', `${blur}px`); body.setAttribute('data-blur', 'on'); }
  else { body.style.removeProperty('--nd-surface-blur'); body.removeAttribute('data-blur'); }
  applySoftEdges(look.softEdges ?? 0);
  applyWallpaperDim(look.wallpaperDim ?? 0);
  const radius = phoneFirst(look.mobileBorderRadius, look.borderRadius, 12);
  if (radius !== undefined) body.style.setProperty('--nd-card-radius', `${radius}px`);
  else body.style.removeProperty('--nd-card-radius');
  applyCardOpacity(phoneFirst(look.mobileCardOpacity, look.cardOpacity, 0.8));

  // The interface's own font (Outfit or Geist Mono).
  const sans = look.interfaceFont === 'sans';
  if (sans) body.setAttribute('data-font', 'sans');
  else body.removeAttribute('data-font');
  remember('nd-font', sans ? 'sans' : 'mono');

  const font = phoneFirst(look.mobileGlobalFont, look.globalFont, 'Outfit'), id = 'dynamic-google-font';
  let link = document.getElementById(id) as HTMLLinkElement | null;
  if (font) {
    if (!link) { link = Object.assign(document.createElement('link'), { id, rel: 'stylesheet' }); document.head.appendChild(link); }
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font)}:wght@300;400;500;600;700;800&display=swap`;
    body.style.setProperty('--nd-font-ui', `"${font}", sans-serif`);
  } else {
    link?.remove();
    body.style.removeProperty('--nd-font-ui');
  }
  return wallpaper;
}
