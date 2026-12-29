'use client';

import React, { useRef, useState } from 'react';
import { ListFilter } from 'lucide-react';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import CustomSelect from '@/components/shared/CustomSelect';
import { Button, IconButton } from '@/components/ui/Button';
import { Popover } from '@/components/ui/Popover';
import { SearchField } from '@/components/ui/SearchField';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { WidgetSettings } from '@/lib/pages/types';

/**
 * How a long list is sorted and filtered (Docker's containers, Proxmox's
 * machines). The widget's settings hold what it opens with; the button beside
 * its search changes it for now, until the page is reloaded, and an
 * administrator can make that the default. Both draw the same fields.
 */
export interface ViewField {
  /** The setting it is saved as. */
  id: string;
  label: string;
  /** The first one is what nothing chosen means: saved as nothing. */
  options: { value: string; label: string }[];
}

const valueOf = (field: ViewField, settings: WidgetSettings) => field.options.find(option => option.value === settings[field.id])?.value ?? field.options[0].value;
const patchOf = (field: ViewField, value: string): WidgetSettings => ({ [field.id]: value === field.options[0].value ? null : value });

/** One line per field: in the settings dialog, and in what the button opens. */
export function ViewFields({ fields, settings, onChange }: { fields: readonly ViewField[]; settings: WidgetSettings; onChange: (patch: WidgetSettings) => void }) {
  return fields.map(field => (
    <CalmeRow key={field.id} label={field.label}>
      <div className="nd-view-field"><CustomSelect ariaLabel={field.label} value={valueOf(field, settings)} options={field.options} onChange={value => onChange(patchOf(field, value))} /></div>
    </CalmeRow>
  ));
}

/** The settings as shown now: the widget's own, and what was chosen since. */
export function useListView(settings: WidgetSettings) {
  const [chosen, setChosen] = useState<WidgetSettings>({});
  return { view: { ...settings, ...chosen }, choose: (patch: WidgetSettings) => setChosen(current => ({ ...current, ...patch })), reset: () => setChosen({}) };
}

/** The search of a list and, beside it, its order and filters. */
export function ListTools({ query, onQuery, label, fields, settings, list, onSave }: {
  query: string;
  onQuery: (query: string) => void;
  label: string;
  fields: readonly ViewField[];
  /** The widget's saved settings. */
  settings: WidgetSettings;
  list: ReturnType<typeof useListView>;
  onSave?: (patch: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const { user } = useConfig();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const changed = fields.filter(field => valueOf(field, list.view) !== valueOf(field, settings));
  const title = t('widgets.view.title');
  return (
    <div className="nd-list-tools">
      <SearchField size="s" value={query} onChange={onQuery} label={label} />
      <IconButton ref={opener} size="m" pressed={changed.length > 0 || undefined} label={title} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(current => !current)}><ListFilter /></IconButton>
      {open && (
        <Popover anchor={opener} title={title} onClose={() => setOpen(false)}>
          <ViewFields fields={fields} settings={list.view} onChange={list.choose} />
          {changed.length > 0 && (
            <div className="nd-popover-foot">
              <Button size="s" variant="quiet" onClick={list.reset}>{t('widgets.view.reset')}</Button>
              {onSave && user?.role === 'admin' && (
                <Button size="s" onClick={() => { onSave(Object.assign({}, ...changed.map(field => patchOf(field, valueOf(field, list.view)))) as WidgetSettings); list.reset(); }}>{t('widgets.view.save')}</Button>
              )}
            </div>
          )}
        </Popover>
      )}
    </div>
  );
}

/**
 * A list sorted by what changes all the time keeps its order while the pointer
 * is on it: the line about to be pressed does not slip away.
 */
export function useSteadyOrder<T>(items: readonly T[], keyOf: (item: T) => string) {
  const [held, setHeld] = useState<readonly string[] | null>(null);
  const place = held && new Map(held.map((key, index) => [key, index]));
  const last = items.length + (held?.length ?? 0);
  return {
    items: place ? [...items].sort((a, b) => (place.get(keyOf(a)) ?? last) - (place.get(keyOf(b)) ?? last)) : [...items],
    hold: { onPointerEnter: () => setHeld(items.map(keyOf)), onPointerLeave: () => setHeld(null) },
  };
}

/** Largest first; what has no figure (stopped, not read yet) comes last, in the order it had. */
export const byMost = <T,>(figure: (item: T) => number | undefined) => (a: T, b: T) => (figure(b) ?? -1) - (figure(a) ?? -1);
