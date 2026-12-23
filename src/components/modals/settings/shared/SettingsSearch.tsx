'use client';

import React from 'react';
import { SearchField } from '@/components/ui/SearchField';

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
  // In a dialog the field stays in its place, among the other fields.
  return (
    <div className={sticky ? 'ndc-page-search-bar' : undefined}>
      <SearchField className="ndc-page-search" value={value} onChange={onChange} label={label} placeholder={placeholder} />
    </div>
  );
}
