'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';

/** Lower case, without accents: "Mémoire" matches "memoire". */
export const searchable = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Whether any of the texts holds every word of the query (an empty query matches everything). */
export function matches(query: string, ...texts: (string | undefined)[]): boolean {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = searchable(texts.filter(Boolean).join(' '));
  return words.every(word => haystack.includes(word));
}

/**
 * The search field of a settings page: the dashboard's own search field (icon,
 * clear button, Escape to clear), kept at the top of the page while it scrolls.
 */
export function SettingsSearch({ value, onChange, label, placeholder, sticky = true }: { value: string; onChange: (value: string) => void; label: string; placeholder: string; sticky?: boolean }) {
  const { t } = useI18n();
  // In a dialog the field stays in its place, among the other fields.
  return (
    <div className={sticky ? 'ndc-page-search-bar' : undefined}>
      <div className="nd-search ndc-page-search" role="search">
        <Search size={13} className="nd-search-icon" aria-hidden="true" />
        <input
          type="search"
          aria-label={label}
          value={value}
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape' && value) { event.stopPropagation(); onChange(''); } }}
          placeholder={placeholder}
        />
        {value && (
          <IconButton label={t('Effacer la recherche')} className="nd-field-end" onClick={() => onChange('')}><X /></IconButton>
        )}
      </div>
    </div>
  );
}
