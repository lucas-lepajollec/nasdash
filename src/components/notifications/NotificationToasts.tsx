'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { eventDetail, eventTitle, type NotificationEvent } from '@/lib/notifications/rules';
import { AiRequestCards } from '@/components/ai/AiRequests';
import { eventTone, NotificationPanel } from './NotificationPanel';
import { browserNotificationsOn, OPEN_NOTIFICATIONS, useNotifications } from './useNotifications';

const SHOWN = 3, STAYS = 10_000;

/**
 * What happens while the dashboard is open: a card in the corner for a few
 * seconds, and the browser's own notification when its tab is behind another
 * one (if this device asked for them). Also opens the panel when asked from
 * elsewhere (the phone menu, a card).
 */
export function NotificationToasts() {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const { feed } = useNotifications();
  const [cards, setCards] = useState<NotificationEvent[]>([]);
  const [panel, setPanel] = useState(false);
  // Newer than the first answer: what was already there is in the bell.
  const latest = useRef<number | null>(null);

  useEffect(() => {
    if (!feed) return;
    const newest = Math.max(0, ...feed.events.map(event => event.at));
    const since = latest.current;
    latest.current = Math.max(since ?? 0, newest);
    if (since === null || !feed.enabled) return;
    // What an AI asks has its own card, with its answers.
    const fresh = feed.events.filter(event => event.at > since && !event.endedAt && event.rule !== 'ai-request');
    if (!fresh.length) return;
    if (document.visibilityState === 'hidden' && browserNotificationsOn()) {
      for (const event of fresh.slice(0, SHOWN)) {
        try {
          const shown = new Notification(eventTitle(event, t), { body: eventDetail(event, t), tag: event.key, icon: '/icons/icon-192.png' });
          shown.onclick = () => { window.focus(); setPanel(true); shown.close(); };
        } catch { /* Phones only allow them from an installed app. */ }
      }
    }
    setCards(current => [...fresh, ...current.filter(card => !fresh.some(event => event.id === card.id))].slice(0, SHOWN));
  }, [feed, t]);

  // Each card leaves by itself, unless it is being read.
  const [held, setHeld] = useState(false);
  const oldest = cards[cards.length - 1]?.id;
  useEffect(() => {
    if (!oldest || held) return;
    const timer = window.setTimeout(() => setCards(current => current.filter(event => event.id !== oldest)), STAYS);
    return () => window.clearTimeout(timer);
  }, [held, oldest]);

  useEffect(() => {
    const show = () => setPanel(true);
    window.addEventListener(OPEN_NOTIFICATIONS, show);
    return () => window.removeEventListener(OPEN_NOTIFICATIONS, show);
  }, []);

  return (
    <>
      <div className="nd-toasts" role="status" aria-live="polite" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
        <AiRequestCards />
        {/* Seen in the bell meanwhile, on this screen or another: nothing left to announce. */}
        {cards.filter(event => event.at > (feed?.seenAt ?? 0)).map(event => (
          <div key={event.id} className="nd-toast">
            <button type="button" className="nd-toast-open" onClick={() => { setCards([]); setPanel(true); }}>
              <StatusDot state={eventTone(event)} />
              <span className="nd-notif-text"><span className="nd-notif-title">{eventTitle(event, t)}</span>{event.detail && <span className="nd-notif-detail">{hideIn(eventDetail(event, t))}</span>}</span>
            </button>
            <IconButton label={t('Fermer')} onClick={() => setCards(current => current.filter(item => item.id !== event.id))}><X /></IconButton>
          </div>
        ))}
      </div>
      {panel && <NotificationPanel onClose={() => setPanel(false)} />}
    </>
  );
}
