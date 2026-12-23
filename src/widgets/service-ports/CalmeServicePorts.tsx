'use client';

import React from 'react';
import type { Category } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { ListPagingSettings, listPagingOf, PagedList, pick, useBoxWidth, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { Switch } from '@/components/ui/Checks';
import { Segmented } from '@/components/ui/Choices';
import { WidgetState } from '@/components/ui/WidgetState';
import { CalmeWidget } from '../calme';

/** Ports used by the services' addresses, sorted, each with the names of its services. */
export function servicePorts(categories: Category[]): { port: string; services: string[] }[] {
  const ports = new Map<string, Set<string>>();
  for (const category of categories || []) {
    for (const service of category.services ?? []) {
      for (const url of [service.localUrl, service.tailscaleUrl]) {
        if (!url) continue;
        try {
          const port = new URL(/^https?:\/\//.test(url) ? url : `http://${url}`).port;
          if (port) ports.set(port, (ports.get(port) ?? new Set()).add(service.name));
        } catch { /* not an address */ }
      }
    }
  }
  return [...ports].map(([port, names]) => ({ port, services: [...names] })).sort((a, b) => Number(a.port) - Number(b.port));
}

const DISPLAYS = ['chips', 'list'] as const;
const SORTS = ['port', 'name'] as const;
/** Every port, until a number is chosen. */
const ALL = Number.MAX_SAFE_INTEGER;
/** Column counts a looping list can have (`loopedList` repeats it to a multiple of 12). */
const COLUMNS = [12, 6, 4, 3, 2, 1];

/**
 * Calme ports: the ports in use as quiet labels or a list, with the services
 * behind them, page by page or scrolling by themselves; hidden until
 * sensitive data is shown.
 */
export default function CalmeServicePorts({ categories, showSensitive, editMode, settings, onUpdateSettings }: {
  categories: Category[];
  showSensitive: boolean;
  editMode: boolean;
  settings: WidgetSettings;
  onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t, locale } = useI18n();
  const [box, width] = useBoxWidth<HTMLDivElement>();
  const list = pick(settings.display, DISPLAYS, 'chips') === 'list';
  const names = settings.names !== false;
  const paging = listPagingOf(settings, ALL);
  const autoScroll = paging.autoScroll && !editMode;
  const ports = servicePorts(categories);
  if (pick(settings.sort, SORTS, 'port') === 'name') ports.sort((a, b) => a.services[0].localeCompare(b.services[0], locale));
  // A list, or labels that scroll: equal columns, so that whole lines pass by.
  const grid = list || autoScroll;
  const columns = COLUMNS.find(count => count * (names ? 190 : 78) <= width) ?? 1;
  // Scrolling needs a height: a dozen ports when no number was chosen.
  const asked = autoScroll && paging.perPage === ALL ? 12 : paging.perPage;
  const perPage = grid && asked < ALL ? Math.ceil(asked / columns) * columns : asked;
  return (
    <CalmeWidget title={t('Ports')} editMode={editMode} aside={ports.length ? String(ports.length) : undefined}>
      {editMode && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.servicePorts.name') })} settings={settings} onSave={onUpdateSettings} width={460}>
          {(draft, change) => (
            <>
              <CalmeField label={t('widgets.display')}>
                <Segmented label={t('widgets.display')} value={pick(draft.display, DISPLAYS, 'chips')} options={DISPLAYS.map(value => ({ value, label: t(`ports.display.${value}`) }))} onChange={value => change({ display: value === 'chips' ? null : value })} />
              </CalmeField>
              <CalmeRow label={t('ports.names')}>
                <Switch label={t('ports.names')} checked={draft.names !== false} onChange={on => change({ names: on ? null : false })} />
              </CalmeRow>
              <CalmeField label={t('ports.sort')}>
                <Segmented label={t('ports.sort')} value={pick(draft.sort, SORTS, 'port')} options={SORTS.map(value => ({ value, label: t(`ports.sort.${value}`) }))} onChange={value => change({ sort: value === 'port' ? null : value })} />
              </CalmeField>
              <ListPagingSettings draft={draft} change={change} fallback={ALL} />
            </>
          )}
        </WidgetSettingsButton>
      )}
      <div ref={box}>
        {ports.length === 0 ? <WidgetState title={t('widgets.servicePorts.none')} /> : (
          <PagedList items={ports} perPage={perPage} autoScroll={autoScroll} keyOf={({ port }) => port}
            render={rows => (
              <ul className={`ndc-ports ${grid ? 'is-grid' : ''} ${list ? 'is-list' : ''}`} style={grid ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
                {rows.map(({ item: { port, services }, key }) => (
                  <li key={key} className="ndc-port" title={services.join(', ')}><strong>{showSensitive ? port : '••••'}</strong>{names && <span>{services.join(', ')}</span>}</li>
                ))}
              </ul>
            )} />
        )}
      </div>
    </CalmeWidget>
  );
}
