'use client';

import { useSyncExternalStore } from 'react';
import useSWR from 'swr';
import { useConfig } from '@/hooks/useConfig';
import type { NotificationEvent } from '@/lib/notifications/rules';

export interface NotificationFeed { enabled: boolean; events: NotificationEvent[]; unread: number; open: number; seenAt: number }

/** What the bell shows, shared by everything that shows it. Administrators only: nobody else asks. */
export function useNotifications() {
  const { user, authLoading } = useConfig();
  const allowed = !authLoading && user?.role === 'admin' && !user.isAnonymous;
  const { data, mutate } = useSWR<NotificationFeed>(allowed ? '/api/notifications' : null, async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    return await response.json() as NotificationFeed;
  }, { refreshInterval: 20_000, dedupingInterval: 2_000 });
  const act = async (body: { action: 'seen' | 'clear' } | { action: 'mute'; key: string }) => {
    const response = await fetch('/api/notifications', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const next = response?.ok ? await response.json() as NotificationFeed : undefined;
    if (next) await mutate(next, { revalidate: false });
  };
  return { feed: allowed ? data : undefined, allowed, act };
}

/** Whether this browser shows them too, when the dashboard is in a background tab. */
const KEY = 'nasdash.browserNotifications', listeners = new Set<() => void>();
export type BrowserNotifications = 'on' | 'off' | 'refused' | 'unavailable';
const read = (): BrowserNotifications => {
  if (typeof window === 'undefined' || !('Notification' in window) || !window.isSecureContext) return 'unavailable';
  if (Notification.permission === 'denied') return 'refused';
  try { return Notification.permission === 'granted' && localStorage.getItem(KEY) === 'on' ? 'on' : 'off'; } catch { return 'off'; }
};
export async function setBrowserNotifications(on: boolean) {
  if (on && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* Private browsing. */ }
  listeners.forEach(listener => listener());
}
export const useBrowserNotifications = () => useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; }, read, () => 'unavailable' as BrowserNotifications);
export const browserNotificationsOn = () => read() === 'on';

/** Opens the panel from anywhere (a toast, the phone menu). */
export const OPEN_NOTIFICATIONS = 'nasdash:notifications';
export const openNotifications = () => window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATIONS));
