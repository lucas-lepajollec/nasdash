'use client';

import React, { useEffect } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { inSameLanguage } from '@/i18n/I18nProvider';
import { FirstRunGuide } from '@/components/welcome/FirstRunGuide';
import { useSetupStatus, useWelcomeLanguage } from '@/components/welcome/WelcomeShell';
import { DEFAULT_WALLPAPER } from '@/lib/wallpapers';
import '../welcome.css';

/**
 * The first-run guide of a new installation, for its administrator. Anyone else, or an installation already set
 * up, is sent where they belong: sign-in or the dashboard.
 */
export default function SetupPage() {
  const status = useSetupStatus();
  useWelcomeLanguage(status);
  const { user, authLoading } = useConfig();
  const ready = status !== null && !authLoading;
  // The demo plays the guide as often as one likes.
  const allowed = ready && (status.pending || status.demo) && user?.role === 'admin' && !user.isAnonymous;

  useEffect(() => {
    if (!ready || allowed) return;
    window.location.replace(inSameLanguage(status.pending || status.demo ? '/login' : '/'));
  }, [ready, allowed, status]);

  if (!allowed || !status) return <div style={{ minHeight: '100dvh', background: '#0d1016' }} />;
  return <FirstRunGuide wallpaper={status.look.backgroundImage ?? DEFAULT_WALLPAPER} demo={status.demo === true} />;
}
