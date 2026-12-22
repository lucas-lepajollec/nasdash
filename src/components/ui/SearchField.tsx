'use client';

import React from 'react';
import { Search, X } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { IconButton } from './Button';

/**
 * Finds things in a list, everywhere (docs/DESIGN_SYSTEM.md, "Fields"). Escape
 * and the cross empty it. The search of the header is not one: it follows the
 * surface of the widgets.
 */
export function SearchField({ value, onChange, label, placeholder = label, size = 'm', busy, onClear, onKeyDown, className, ...props }:
  Omit<React.ComponentPropsWithRef<'input'>, 'value' | 'onChange' | 'size' | 'type' | 'className'> & {
    value: string;
    onChange: (value: string) => void;
    label: string;
    /** `s` inside a widget, `m` in dialogs and settings. */
    size?: 's' | 'm';
    busy?: boolean;
    /** Instead of emptying it (a field that closes). */
    onClear?: () => void;
    className?: string;
  }) {
  const { t } = useI18n();
  const clear = onClear ?? (() => onChange(''));
  return (
    <div className={['nd-search-field', `nd-search-field--${size}`, className].filter(Boolean).join(' ')}>
      <Search aria-hidden="true" />
      <input {...props} type="search" value={value} aria-label={label} placeholder={placeholder} onChange={event => onChange(event.target.value)}
        onKeyDown={event => {
          onKeyDown?.(event);
          if (event.key !== 'Escape' || (!value && !onClear)) return;
          event.preventDefault();
          event.stopPropagation();
          clear();
        }} />
      {busy ? <span className="nd-spinner" aria-hidden="true" /> : (value || onClear) && <IconButton label={t('Effacer la recherche')} onClick={clear}><X /></IconButton>}
    </div>
  );
}
