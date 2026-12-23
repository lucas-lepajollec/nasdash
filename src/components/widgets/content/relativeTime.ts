'use client';

import { useMemo } from 'react';
import { useI18n } from '@/i18n/I18nProvider';

/** "3 min", "2 h", "5 d": the age of a date, short, in the interface language. */
export function useRelativeTime() {
  const { locale } = useI18n();
  const format = useMemo(() => new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' }), [locale]);
  return (time: number | undefined, now = Date.now()) => {
    if (!time) return '';
    const seconds = Math.round((time - now) / 1000);
    const abs = Math.abs(seconds);
    if (abs < 60) return format.format(Math.round(seconds), 'second');
    if (abs < 3600) return format.format(Math.round(seconds / 60), 'minute');
    if (abs < 86_400) return format.format(Math.round(seconds / 3600), 'hour');
    if (abs < 86_400 * 30) return format.format(Math.round(seconds / 86_400), 'day');
    if (abs < 86_400 * 365) return format.format(Math.round(seconds / (86_400 * 30)), 'month');
    return format.format(Math.round(seconds / (86_400 * 365)), 'year');
  };
}
