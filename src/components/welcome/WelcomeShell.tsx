'use client';

import React, { useEffect, useState } from 'react';
import { readRequestedLanguage, useI18n } from '@/i18n/I18nProvider';
import { UI_LANGUAGES } from '@/i18n/messages';
import { applyDashboardLook, type DashboardLook } from '@/lib/dashboardLook';
import { demoSettings } from '@/lib/demoTransport';

/** `look`: what Appearance decides, as the dashboard wears it. `demo`: the public showcase. */
export interface SetupStatus { pending: boolean; demo?: boolean; language: string | null; look: Partial<DashboardLook> }

/** Whether this installation is new, and how it is dressed (`/api/setup`, readable before signing in). */
export function useSetupStatus(): SetupStatus | null {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/setup', { cache: 'no-store' })
      .then(response => response.ok ? response.json() as Promise<SetupStatus> : Promise.reject(new Error(String(response.status))))
      .then(value => {
        if (cancelled) return;
        // The demo lives in this tab: what the visitor changed is worn here too, and the first start can be played again.
        const own = value.demo ? demoSettings() : undefined;
        setStatus(value.demo ? { ...value, look: own ?? value.look, language: own?.uiLanguage ?? value.language, pending: window.location.pathname === '/setup' || new URLSearchParams(window.location.search).has('setup') } : value);
      })
      .catch(() => { if (!cancelled) setStatus({ pending: false, language: null, look: {} }); });
    return () => { cancelled = true; };
  }, []);
  return status;
}

/** Before the dashboard's settings can be read: the installation's language, or the browser's while it has none. */
export function useWelcomeLanguage(status: SetupStatus | null) {
  const { setLanguage } = useI18n();
  useEffect(() => {
    if (!status || readRequestedLanguage()) return;
    const known = (value: string | null | undefined) => UI_LANGUAGES.find(item => item.id === value)?.id;
    const own = navigator.languages.map(value => known(value.slice(0, 2).toLowerCase())).find(Boolean);
    setLanguage((status.pending ? own : known(status.language)) ?? 'en');
  }, [status, setLanguage]);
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
  // Its place is kept while it is read, so that the window under it does not move.
  if (!now) return <div className="ndw-clock" aria-hidden="true"><span className="ndw-clock-time">{'\u00a0'}</span><span className="ndw-clock-date">{'\u00a0'}</span></div>;
  return (
    <div className="ndw-clock" aria-hidden="true">
      <span className="ndw-clock-time">{now.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="ndw-clock-date">{now.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </div>
  );
}

/**
 * The dashboard's wallpaper under its own veil, and over it one of NasDash's windows, drawn as every other: what
 * comes before the dashboard is already the dashboard. Signing in also shows the time, as the clock widget does.
 */
export function WelcomeShell({ look, clock, children }: { look: Partial<DashboardLook>; clock?: boolean; children: React.ReactNode }) {
  const [phone, setPhone] = useState(false);
  const [image, setImage] = useState('');
  useEffect(() => {
    const query = window.matchMedia('(max-width: 768px)');
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  // Also kept for the loading screen that follows signing in.
  useEffect(() => { setImage(applyDashboardLook(look, phone)); }, [look, phone]);
  return (
    <main className={`ndw ${image ? '' : 'is-plain'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a full-screen image, already sized */}
      {image && <img className="ndw-wallpaper" src={image} alt="" />}
      {clock && <Clock />}
      {children}
    </main>
  );
}

/** The logo beside the title of a window, before the dashboard is there to say where one is. */
export function WelcomeTitle({ children }: { children: React.ReactNode }) {
  return (
    <span className="ndw-title">
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG */}
      <img src="/logo.svg" alt="" width={20} height={20} />
      {children}
    </span>
  );
}
