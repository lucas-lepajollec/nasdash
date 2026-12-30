'use client';

import React, { useMemo } from 'react';
import { CircleCheck } from 'lucide-react';
import { connectedTo, figuresInUse } from '@/lib/inUse';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { useConfig } from '@/hooks/useConfig';
import { useSystemStats } from '@/hooks/useSystemStats';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { CalmeOrderList, CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { pick, useShowMore, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { Figure, Figures, StatusDot } from '@/components/ui/Parts';
import { CalmeWidget } from '../calme';
import { eventStartDate } from '../calendar/eventDates';
import { useCalendarEvents } from '../calendar/useCalendarEvents';
import { rateText } from '../devices/format';
import { quickStats } from './stats';
import { freeSpace, hottest, OVERVIEW_DISPLAYS, OVERVIEW_MAINS, overviewItems, THROUGH_WIDGET, type OverviewItem, type Problem } from './overview';
import { useOverview } from './useOverview';

/** Problems listed before "Show 3 more", which opens the rest. */
const LISTED = 4;

/** One figure: `total` and `unit` are written smaller after it. */
interface Entry { value: React.ReactNode; total?: number; unit?: string; bad?: boolean; title?: string }

/**
 * The whole dashboard at a glance: one main figure (by default whether all is
 * well), what needs attention when something does, then the chosen figures on
 * a line, in tiles or as a list. Everything comes from what NasDash already
 * knows: a figure whose source is not connected is left out.
 */
export default function CalmeQuickStats({ settings, editMode, isVisible, onUpdateSettings }: {
  settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t, language, locale } = useI18n();
  const { config } = useConfig();
  const main = pick(settings.main, OVERVIEW_MAINS, 'state');
  const display = pick(settings.display, OVERVIEW_DISPLAYS, 'line');
  const attention = settings.attention !== false;
  const items = overviewItems(settings);
  const inUse = useMemo(() => figuresInUse(connectedTo(config)), [config]);
  const wanted = new Set<OverviewItem>([...items.filter(item => item.shown).map(item => item.id), ...(main === 'state' ? [] : [main])]);
  const data = useOverview({ items: wanted, problems: attention || main === 'state' }, isVisible);
  const { events } = useCalendarEvents(isVisible && wanted.has('event'));
  const counts = quickStats(data.categories);

  const entryOf = (id: OverviewItem): Entry | undefined => {
    switch (id) {
      case 'services': {
        const { asked, online } = data.health;
        return asked ? { value: online, total: asked, bad: online < asked } : { value: counts.services };
      }
      case 'machines': {
        if (!data.machines.length) return undefined;
        const online = data.machines.filter(machine => machine.state === 'online').length;
        return { value: data.machines.every(machine => machine.state === 'waiting') ? '–' : online, total: data.machines.length, bad: data.machines.some(machine => machine.state === 'offline') };
      }
      case 'containers': {
        if (!data.hosts.length) return undefined;
        const containers = data.hosts.flatMap(host => host.containers ?? []);
        return { value: containers.length ? containers.filter(container => container.state === 'running').length : '–', total: containers.length || undefined, bad: data.hosts.some(host => host.failed) };
      }
      case 'storage': {
        const free = freeSpace(data.machines);
        if (free === undefined) return undefined;
        const [value, unit] = formatBytes(free, language).split(/\s/);
        return { value, unit };
      }
      case 'updates': return data.updates === undefined ? undefined : { value: data.updates };
      case 'downloads': return data.downloads && { value: data.downloads.active, unit: data.downloads.bps ? rateText(data.downloads.bps, language) : undefined };
      case 'temperature': {
        const hot = hottest(data.machines);
        return hot && { value: Math.round(hot.value), unit: '°C', title: hot.name, bad: hot.value >= 80 };
      }
      case 'guests': return data.guests && { value: data.guests.running, total: data.guests.total };
      case 'monitors': return data.monitors && { value: data.monitors.up, total: data.monitors.total, bad: data.monitors.down };
      case 'power': return data.power && { value: data.power.percent, unit: '%', bad: data.power.battery };
      case 'requests': return data.requests === undefined ? undefined : { value: data.requests };
      case 'blocked': return data.blocked && { value: data.blocked.percent, unit: '%', bad: data.blocked.off };
      case 'latency': return { value: <Latency />, unit: 'ms' };
      case 'event': {
        const now = new Date().setHours(0, 0, 0, 0);
        const next = events.flatMap(event => { const start = eventStartDate(event); return start && start.getTime() >= (event.isAllDay ? now : Date.now()) ? [{ event, start }] : []; }).sort((a, b) => a.start.getTime() - b.start.getTime())[0];
        return next && { value: next.start.toLocaleDateString(locale, { day: 'numeric', month: 'short' }), title: next.event.title, unit: display === 'tiles' ? undefined : next.event.title };
      }
      case 'categories': return { value: counts.categories };
      case 'links': return { value: counts.links };
      case 'ports': return { value: counts.ports };
    }
  };
  const figure = (entry: Entry) => <>{entry.value}{entry.total !== undefined && <small>{['/', entry.total].join('')}</small>}{entry.unit && <small className="ndc-overview-unit">{entry.unit}</small>}</>;
  const label = (id: OverviewItem) => t(`overview.item.${id}`);
  const others = items.filter(item => item.shown && item.id !== main).flatMap(({ id }) => { const entry = entryOf(id); return entry ? [{ id, entry }] : []; });

  const { problems } = data;
  const [listed, more] = useShowMore(problems, LISTED);
  const problemText = (problem: Problem) => problem.kind === 'disk' ? t('overview.problem.disk', { disk: problem.disk || t('devices.calme.disk'), percent: problem.percent })
    : problem.kind === 'temperature' ? t('overview.problem.temperature', { value: problem.value })
      : problem.kind === 'event' ? t(`notifications.short.${problem.rule}`) : t(`overview.problem.${problem.kind}`);
  const mainEntry = main === 'state' ? undefined : entryOf(main);

  return (
    <CalmeWidget title={t('Vue d&apos;ensemble')} editMode={editMode}>
      {editMode && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.quickstats.name') })} settings={settings} onSave={onUpdateSettings}>
          {(draft, change) => {
            const list = overviewItems(draft);
            // What nothing connected here brings waits out of sight, unless it is shown already.
            const offered = list.filter(item => item.shown || inUse.has(item.id));
            const move = (index: number, direction: -1 | 1) => {
              const order: string[] = list.map(item => item.id);
              const from = order.indexOf(offered[index].id), to = order.indexOf(offered[index + direction].id);
              [order[from], order[to]] = [order[to], order[from]];
              change({ itemOrder: order });
            };
            const toggle = (id: OverviewItem, on: boolean) => change({ items: list.filter(item => (item.id === id ? on : item.shown)).map(item => item.id) });
            const missing = (id: OverviewItem) => id in THROUGH_WIDGET && !data.hasWidget(id as keyof typeof THROUGH_WIDGET) ? t('overview.needsWidget')
              : id === 'machines' || id === 'storage' || id === 'temperature' ? (config?.devices?.length ? undefined : t('overview.notConnected'))
                : id === 'containers' && !config?.dockerHosts?.length ? t('overview.notConnected') : undefined;
            return (
              <>
                <CalmeField label={t('overview.main')}>
                  <CustomSelect ariaLabel={t('overview.main')} value={pick(draft.main, OVERVIEW_MAINS, 'state')} onChange={value => change({ main: value === 'state' ? null : value })}
                    options={OVERVIEW_MAINS.map(value => ({ value, label: value === 'state' ? t('overview.main.state') : label(value) }))} />
                </CalmeField>
                <CalmeRow label={t('overview.attention')} info={t('overview.attentionHint')}>
                  <Switch label={t('overview.attention')} checked={draft.attention !== false} onChange={on => change({ attention: on ? null : false })} />
                </CalmeRow>
                <CalmeField label={t('widgets.display')}>
                  <Segmented label={t('widgets.display')} value={pick(draft.display, OVERVIEW_DISPLAYS, 'line')} options={OVERVIEW_DISPLAYS.map(value => ({ value, label: t(`overview.display.${value}`) }))} onChange={value => change({ display: value === 'line' ? null : value })} />
                </CalmeField>
                <CalmeField label={t('overview.items')}>
                  <CalmeOrderList moveUpLabel={t('Monter')} moveDownLabel={t('Descendre')} onMove={move}
                    items={offered.map(item => ({ id: item.id, label: label(item.id), sub: missing(item.id), enabled: item.shown, onToggle: (on: boolean) => toggle(item.id, on) }))} />
                </CalmeField>
              </>
            );
          }}
        </WidgetSettingsButton>
      )}
      <div className="ndc-overview">
        {main !== 'state' ? (
          <div className="ndc-overview-main">
            <span className="ndc-overview-value">{mainEntry ? figure(mainEntry) : '–'}</span>
            <span className="ndc-overview-label">{label(main)}</span>
          </div>
        ) : problems.length > 0 ? (
          <div className="ndc-overview-main">
            <span className="ndc-overview-value">{problems.length}</span>
            <span className="ndc-overview-label">{t('overview.toCheck')}</span>
          </div>
        ) : (
          <div className={`ndc-overview-main is-calm ${data.ready ? '' : 'is-waiting'}`}>
            <CircleCheck size={22} aria-hidden="true" />
            <span className="ndc-overview-calm">{data.ready ? t('overview.allGood') : t('Chargement…')}</span>
          </div>
        )}

        {attention && problems.length > 0 && (
          <ul className="ndc-overview-problems">
            {listed.map(problem => (
              <li key={`${problem.kind}:${problem.id}`}>
                <StatusDot state={problem.kind === 'disk' || problem.kind === 'temperature' || problem.kind === 'container' || (problem.kind === 'event' && !problem.critical) ? 'warn' : 'bad'} />
                {problem.kind === 'service' && !config?.demoMode && !editMode
                  ? <a href={problem.url} target="_blank" rel="noopener noreferrer" title={problem.name}>{problem.name}</a>
                  : <span title={problem.name}>{problem.name}</span>}
                <small title={problemText(problem)}>{problemText(problem)}</small>
              </li>
            ))}
            {more && <li className="is-more">{more}</li>}
          </ul>
        )}

        {others.length > 0 && (display === 'tiles' ? (
          <Figures className="is-tiles ndc-overview-tiles">
            {others.map(({ id, entry }) => <Figure key={id} value={figure(entry)} label={label(id)} title={entry.title} tone={entry.bad ? 'bad' : undefined} />)}
          </Figures>
        ) : (
          <dl className={display === 'list' ? 'ndc-overview-list' : 'ndc-overview-others'}>
            {others.map(({ id, entry }) => <div key={id} title={entry.title}><dt>{label(id)}</dt><dd className={entry.bad ? 'is-bad' : undefined}>{figure(entry)}</dd></div>)}
          </dl>
        ))}
      </div>
    </CalmeWidget>
  );
}

/** Its own component: the measure is only followed while it is shown. */
function Latency() {
  const { history } = useSystemStats();
  const last = history.at(-1)?.latency;
  return <>{last === undefined ? '–' : Math.round(last)}</>;
}
