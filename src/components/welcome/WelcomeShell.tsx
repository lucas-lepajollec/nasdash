'use client';

import React, { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { applyThemeClass, applyThemeRules, isLightTheme, knownTheme, themeRule, wallpaperTheme, type CustomTheme } from '@/lib/customThemes';
import { resolveWallpaper } from '@/lib/wallpapers';

/** How the dashboard's surfaces look (Appearance), so the screens before it look the same. */
export interface SetupGlass { opacity: number; blur: number; dim: number }
/** `wallpaper`: the dashboard's own, or null when it has none (the theme's background shows). */
export interface SetupStatus { pending: boolean; wallpaper: string | null; mobileWallpaper?: string; theme?: string; customTheme?: CustomTheme; mode: 'light' | 'dark'; language: string | null; glass?: SetupGlass; font?: 'sans' | 'mono' }
export const DEFAULT_GLASS: SetupGlass = { opacity: 0.6, blur: 24, dim: 0.15 };

/** Whether this installation is new, and its sign-in wallpaper (`/api/setup`, readable before signing in). */
export function useSetupStatus(): SetupStatus | null {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/setup', { cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<SetupStatus> : Promise.reject(new Error(String(response.status))))
      .then(value => { if (!cancelled) setStatus(value); })
      .catch(() => { if (!cancelled) setStatus({ pending: false, wallpaper: null, mode: 'dark', language: null, glass: DEFAULT_GLASS }); });
    return () => { cancelled = true; };
  }, []);
  return status;
}

/** `abcd efgh jkmn` or `ABCDEFGHJKMN` → `ABCD-EFGH-JKMN`; anything else is returned as typed (trimmed). */
export function normalizeSetupCode(value: string): string {
  const compact = value.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-Z0-9]{12}$/.test(compact) ? `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8)}` : value.trim();
}

/** The time as the clock widget draws it: large and light, the date under it. */
function Clock() {
  const { locale } = useI18n();
  const [now, setNow] = useState<Date | null>(null);
  // Read after mounting (the server's time would not match the browser's), then every 30 s.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 30_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  if (!now) return null;
  return (
    <div className="ndw-clock" aria-hidden="true">
      <span className="ndw-clock-time">{now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="ndw-clock-date">{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  );
}

/**
 * The wallpaper with its veil, the name and the time, around NasDash's own surfaces. The glass (opacity, blur,
 * veil) is the dashboard's, from Appearance, so arriving on the dashboard changes nothing but the content.
 */
export function WelcomeShell({ wallpaper, mobileWallpaper, theme: savedTheme, customTheme, mode, glass = DEFAULT_GLASS, font, children }: {
  wallpaper: string | null; mobileWallpaper?: string; theme?: string; customTheme?: CustomTheme; mode: 'light' | 'dark'; glass?: SetupGlass; font?: 'sans' | 'mono'; children: React.ReactNode;
}) {
  const [phone, setPhone] = useState(false);
  const theme = savedTheme && knownTheme(savedTheme, customTheme && [customTheme]);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 768px)');
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const image = resolveWallpaper((phone && mobileWallpaper) || wallpaper, wallpaperTheme(theme, customTheme && [customTheme]), phone, mode === 'light') || null;
  // Before signing in the dashboard's settings are not readable: its theme, light or dark and wallpaper come from
  // /api/setup. They are also kept for the loading screen that follows signing in.
  useEffect(() => {
    const body = document.body;
    const own = customTheme && customTheme.id === theme ? customTheme : undefined;
    if (own) applyThemeRules([own]);
    const light = isLightTheme(theme, mode, own && [own]);
    if (theme) applyThemeClass(theme, light);
    else body.classList.toggle('light', light);
    if (font === 'sans') body.setAttribute('data-font', 'sans');
    else if (font) body.removeAttribute('data-font');
    try {
      if (font) localStorage.setItem('nd-font', font);
      if (theme) localStorage.setItem('nd-theme-preset', theme);
      if (own) localStorage.setItem('nd-theme-css', themeRule(own)); else if (theme) localStorage.removeItem('nd-theme-css');
      if (image) localStorage.setItem('nd-bg-preset', image); else localStorage.removeItem('nd-bg-preset');
    } catch { /* Restricted browser storage. */ }
  }, [theme, customTheme, mode, image, font]);
  const style = {
    '--ndw-opacity': String(glass.opacity),
    '--ndw-blur': `${glass.blur}px`,
    '--nd-wallpaper-dim': String(glass.dim),
  } as React.CSSProperties;
  return (
    <main className={`ndw ${image ? '' : 'is-plain'}`} style={style}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a full-screen image, already sized */}
      {image && <img className="ndw-wallpaper" src={image} alt="" />}
      <div className="ndw-brand">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG */}
        <img src="/logo.svg" alt="" width={18} height={18} />
        NasDash
      </div>
      <Clock />
      {children}
    </main>
  );
}
