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
import { Ticker } from '@/components/widgets/content/Ticker';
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

const DISPLAYS = ['chips', 'list', 'ticker'] as const;
/** The tape was first a switch of the two others (`autoScroll`). */
const displayOf = (settings: WidgetSettings) => settings.autoScroll === true ? 'ticker' as const : pick(settings.display, DISPLAYS, 'chips');
const SORTS = ['port', 'name'] as const;
/** Every port, until a number is chosen. */
const ALL = Number.MAX_SAFE_INTEGER;

/**
 * Calme ports: the ports in use as quiet labels, as a list or on a tape that
 * passes on one line, with the services behind them; hidden until sensitive
 * data is shown.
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
  const display = displayOf(settings);
  const list = display === 'list';
  const names = settings.names !== false;
  const paging = listPagingOf(settings, ALL);
  const ports = servicePorts(categories);
  if (pick(settings.sort, SORTS, 'port') === 'name') ports.sort((a, b) => a.services[0].localeCompare(b.services[0], locale));
  // Lines of the list are always full, whatever number was chosen.
  const columns = Math.max(1, Math.floor(width / (names ? 200 : 90)));
  const perPage = list && paging.perPage < ALL ? Math.ceil(paging.perPage / columns) * columns : paging.perPage;
  const label = ({ port, services }: typeof ports[number]) => <><strong>{showSensitive ? port : '••••'}</strong>{names && <span>{services.join(', ')}</span>}</>;
  return (
    <CalmeWidget title={t('Ports')} editMode={editMode} aside={ports.length ? String(ports.length) : undefined}>
      {editMode && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.servicePorts.name') })} settings={settings} onSave={onUpdateSettings} width={460}>
          {(draft, change) => (
            <>
              <CalmeField label={t('widgets.display')}>
                <Segmented label={t('widgets.display')} value={displayOf(draft)} options={DISPLAYS.map(value => ({ value, label: t(`ports.display.${value}`) }))} onChange={value => change({ display: value === 'chips' ? null : value, autoScroll: null })} />
              </CalmeField>
              <CalmeRow label={t('ports.names')}>
                <Switch label={t('ports.names')} checked={draft.names !== false} onChange={on => change({ names: on ? null : false })} />
              </CalmeRow>
              <CalmeField label={t('ports.sort')}>
                <Segmented label={t('ports.sort')} value={pick(draft.sort, SORTS, 'port')} options={SORTS.map(value => ({ value, label: t(`ports.sort.${value}`) }))} onChange={value => change({ sort: value === 'port' ? null : value })} />
              </CalmeField>
              {displayOf(draft) !== 'ticker' && <ListPagingSettings draft={draft} change={change} fallback={ALL} autoScroll={false} />}
            </>
          )}
        </WidgetSettingsButton>
      )}
      <div ref={box}>
        {ports.length === 0 ? <WidgetState title={t('widgets.servicePorts.none')} /> : (
          display === 'ticker' ? (
            <Ticker className="ndc-ports-tape" items={ports} keyOf={({ port }) => port} label={ports.map(({ port, services }) => showSensitive ? `${port} ${services.join(', ')}` : services.join(', ')).join(' · ')}
              render={item => <span className="ndc-port" title={item.services.join(', ')}>{label(item)}</span>} />
          ) : (
            <PagedList items={ports} perPage={perPage} keyOf={({ port }) => port}
              render={rows => (
                <ul className={`ndc-ports ${list ? 'is-list' : ''}`} style={list ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
                  {rows.map(({ item, key }) => <li key={key} className="ndc-port" title={item.services.join(', ')}>{label(item)}</li>)}
                </ul>
              )} />
          )
        )}
      </div>
    </CalmeWidget>
  );
}
