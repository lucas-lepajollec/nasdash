'use client';

import React, { useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { IconButton, type IconButtonProps } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { NotificationPanel } from './NotificationPanel';
import { useNotifications } from './useNotifications';

/** The number of what is new; a red dot while something urgent goes on. */
export function NotificationBadge({ inline }: { inline?: boolean }) {
  const { feed } = useNotifications();
  if (!feed?.enabled) return null;
  const urgent = feed.events.some(event => !event.once && !event.endedAt && event.level === 'critical');
  if (!feed.unread && !urgent) return null;
  return <span className={`nd-notif-badge ${feed.unread ? '' : 'is-dot'} ${urgent ? 'is-urgent' : ''} ${inline ? 'is-inline' : ''}`} aria-hidden="true">{feed.unread ? Math.min(99, feed.unread) : ''}</span>;
}

/** The bell of the header (administrators). */
export function NotificationBell({ variant = 'surface', size = 'l' }: Pick<IconButtonProps, 'variant' | 'size'>) {
  const { t } = useI18n();
  const { feed, allowed } = useNotifications();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLSpanElement>(null);
  if (!allowed) return null;
  const label = [t('notifications.title'), feed?.unread ? t('notifications.unread', { count: feed.unread }) : ''].filter(Boolean).join(' · ');
  return (
    <span ref={button} className="nd-notif-bell">
      <IconButton label={label} variant={variant} size={size} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(current => !current)}><Bell /></IconButton>
      <NotificationBadge />
      {open && <NotificationPanel anchor={button} onClose={() => setOpen(false)} />}
    </span>
  );
}
