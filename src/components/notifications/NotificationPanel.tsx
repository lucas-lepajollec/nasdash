'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BellOff, CheckCheck, Settings2, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useConfig } from '@/hooks/useConfig';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { eventDetail, eventTitle, lasted, type NotificationEvent } from '@/lib/notifications/rules';
import { AiRequestLine } from '@/components/ai/AiRequests';
import { useAiRequests } from '@/components/ai/useAiRequests';
import { useNotifications } from './useNotifications';

const isOpen = (event: NotificationEvent) => !event.once && !event.endedAt;

/** The bell's list, under it on a computer and rising from the bottom on a phone: what is wrong now, then what is over. */
export function NotificationPanel({ anchor, onClose }: { anchor?: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const { t } = useI18n();
  const { setSettingsModal } = useConfig();
  const { feed, act } = useNotifications();
  const { requests } = useAiRequests();
  const dialogRef = useDialogAccessibility(onClose);
  const [place, setPlace] = useState<React.CSSProperties>({});
  // What was new when the panel opened stays marked while it is read.
  const [seenAt] = useState(() => feed?.seenAt ?? 0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);

  useLayoutEffect(() => {
    const measure = () => {
      const box = anchor?.current?.getBoundingClientRect();
      if (!box || window.innerWidth <= 700) { setPlace({}); return; }
      const width = 380, top = Math.min(box.bottom + 10, window.innerHeight - 260);
      setPlace({ top, left: Math.max(12, Math.min(box.right - width, window.innerWidth - width - 12)), width, maxHeight: Math.min(620, window.innerHeight - top - 16) });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [anchor]);

  const seen = useRef(false);
  useEffect(() => { if (!seen.current && feed?.unread) { seen.current = true; void act({ action: 'seen' }); } }, [act, feed?.unread]);

  const events = feed?.events ?? [], open = events.filter(isOpen), earlier = events.filter(event => !isOpen(event));
  const settings = () => { onClose(); setSettingsModal({ open: true, targetTab: 'notifications' }); };
  const group = (title: string, list: NotificationEvent[]) => list.length > 0 && (
    <section>
      <h3 className="nd-type-label">{title}</h3>
      <ul>{list.map(event => <EventLine key={event.id} event={event} now={Math.max(now, event.at)} fresh={event.at > seenAt} onMute={() => void act({ action: 'mute', key: event.key })} />)}</ul>
    </section>
  );
  return createPortal(
    <div className={`nd-notif-layer ${place.width ? '' : 'is-sheet'}`} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t('notifications.title')} tabIndex={-1} className="nd-notif-panel" style={place}>
        <header>
          <h2>{t('notifications.title')}</h2>
          {earlier.length > 0 && <IconButton label={t('notifications.clear')} size="m" onClick={() => void act({ action: 'clear' })}><CheckCheck /></IconButton>}
          <IconButton label={t('notifications.settings')} size="m" onClick={settings}><Settings2 /></IconButton>
          <IconButton label={t('Fermer')} size="m" onClick={onClose}><X /></IconButton>
        </header>
        <div className="nd-notif-list">
          {requests.length > 0 && <section><h3 className="nd-type-label">{t('mcp.requests')}</h3>{requests.map(request => <AiRequestLine key={request.id} request={request} className="nd-notif-event" />)}</section>}
          {feed?.enabled === false
            ? <WidgetState title={t('notifications.offText')}><Button size="s" onClick={settings}>{t('notifications.settings')}</Button></WidgetState>
            : !events.length ? <WidgetState title={t('notifications.none')} text={t('notifications.noneText')} />
              : <>{group(t('notifications.open'), open)}{group(t('notifications.earlier'), earlier)}</>}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export const eventTone = (event: NotificationEvent) => (event.endedAt ? 'off' as const : event.level === 'critical' ? 'bad' as const : event.level === 'warning' ? 'warn' as const : 'ok' as const);

function EventLine({ event, now, fresh, onMute }: { event: NotificationEvent; now: number; fresh: boolean; onMute: () => void }) {
  const { t, locale } = useI18n();
  const { hideIn } = useHidden();
  const ago = useRelativeTime();
  const detail = [
    hideIn(eventDetail(event, t)),
    event.endedAt ? t('notifications.lasted', { time: lasted(event, now, locale) }) : '',
    event.again ? t('notifications.again', { count: event.again }) : '',
  ].filter(Boolean).join(' · ');
  return (
    <li className={`nd-notif-event ${event.endedAt ? 'is-over' : ''} ${fresh ? 'is-fresh' : ''}`}>
      <StatusDot state={eventTone(event)} title={t(`notifications.level.${event.level}`)} />
      <span className="nd-notif-text">
        <span className="nd-notif-title">{eventTitle(event, t)}</span>
        {detail && <span className="nd-notif-detail">{detail}</span>}
      </span>
      <time dateTime={new Date(event.at).toISOString()} title={new Date(event.at).toLocaleString(locale)}>{ago(event.at, now)}</time>
      <IconButton label={t('notifications.mute', { name: event.name })} className="nd-notif-mute" onClick={onMute}><BellOff /></IconButton>
    </li>
  );
}
