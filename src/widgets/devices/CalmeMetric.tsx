'use client';

import React, { useState } from 'react';
import { SetupGuide } from '@/components/integrations/SetupGuide';
import type { HistoryRange } from '@/integrations/history';
import type { Device } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { useWidgetSize } from '@/components/widgets/WidgetContainer';
import { TimeChart, type ChartSeries } from '@/components/charts/TimeChart';
import { formatBytes } from '@/components/widgets/deviceReadings';
import { CalmeWidget } from '../calme';
import { latestTime, useDevicesData } from './deviceData';
import { timeText } from './format';
import { readLook, type ChartSize, type Display, type LookDefaults, type MetricId, thresholdOf } from './look';
import { MetricView } from './MetricView';
import { metricText, readingsOf, unknownReadings, withFacets, type Reading } from './readings';
import { metricName } from './DeviceWidgetDialog';
import { RangeSwitch, rangeSetting, SERIES_COLORS, stateOf } from './parts';
import { SettingsButton } from './SettingsButton';
import { orderStorageEntries, storageOrder } from '../storage/order';
import { readingOrderId, moveMetricEntry, orderMetricEntries } from './order';
import { SortableMetrics } from './SortableMetrics';
import { Legend } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';

/** Measures that have their own widget, and how each starts. */
export const METRIC_WIDGET_DISPLAY: Partial<Record<MetricId, Display>> = {
  cpu: 'bar', memory: 'bar', gpu: 'bar', temperature: 'value', gpuTemperature: 'value', load: 'value', network: 'chart', disk: 'bar',
};

export function metricDefaults(metric: MetricId): LookDefaults {
  const display = METRIC_WIDGET_DISPLAY[metric] ?? 'value';
  return { offered: [metric], shown: [metric], display, displays: { [metric]: display }, chart: { style: metric === 'network' ? 'area' : 'line', size: 'medium' } };
}

/** Height of the shared chart of a one-measure widget. */
const MULTI_CHART_HEIGHT: Record<ChartSize, number> = { small: 96, medium: 150, large: 220 };

/**
 * One measure for several machines (CPU, RAM, GPU, temperature, load,
 * network, disks for Storage): a figure, a bar or a ring per machine (per
 * disk for Storage, grouped by host or fullest first), or one chart with a line per machine
 * and the danger threshold dashed. Each machine can have its own colour; the
 * extra figures (temperature, load, video memory, sizes…) are widget options.
 */
export default function CalmeMetric({ metric: requestedMetric, devices, settings, editMode, isVisible, onUpdateSettings, title: customTitle }: {
  metric: MetricId;
  devices: Device[];
  settings: WidgetSettings;
  editMode: boolean;
  isVisible: boolean;
  onUpdateSettings: (settings: WidgetSettings) => void;
  title?: string;
}) {
  const { t, language, locale } = useI18n();
  const metric = requestedMetric === 'temperature' && settings.temperaturePart === 'gpu' ? 'gpuTemperature' : requestedMetric;
  const { width } = useWidgetSize();
  const defaults = metricDefaults(metric);
  const look = readLook(settings, defaults);
  const display = look.metrics[metric].display;
  const [range, setRange] = useState<HistoryRange>(rangeSetting(settings.range));
  const chosen = Array.isArray(settings.deviceIds) ? (settings.deviceIds as string[]) : null;
  const shown = chosen ? devices.filter(device => chosen.includes(device.id)) : devices;
  const data = useDevicesData(shown.map(device => device.id), display === 'chart' ? range : '1h', isVisible);
  const title = customTitle ?? (metric === 'disk' ? t('devices.calme.storage') : metricName(metric, t));
  const size = width < 300 ? 'small' : width < 520 ? 'medium' : 'large';

  const isOff = (device: Device) => stateOf(data[device.id] ?? {}) === 'offline';
  // Off: the last values, or an empty measure when it never answered.
  const readings = shown.flatMap((device, deviceIndex) => (isOff(device) && !data[device.id]?.data?.metrics.length ? unknownReadings(metric, t) : readingsOf(data[device.id]?.data, metric, t, language)).map(reading => ({ device, deviceIndex, reading })));
  const volumeOrder = storageOrder(settings.storageOrder);
  const baseEntries = metric === 'disk' ? orderStorageEntries(readings, volumeOrder, locale) : readings;
  const entryId = (entry: typeof readings[number]) => readingOrderId(entry.device.id, entry.reading);
  const manual = metric !== 'disk' || volumeOrder === 'manual';
  // Charts retain their automatic series order; saved reading order is for cards.
  const entries = manual && display !== 'chart' ? orderMetricEntries(baseEntries, settings.metricOrder, entryId) : baseEntries;
  // A machine's name, and the disk or GPU only when the machine has several
  // (its machine then follows, unless the widget shows a single machine).
  const partsOf = (deviceId: string) => (data[deviceId]?.data?.metrics ?? []).filter(item => item.kind === (metric === 'disk' ? 'disk' : 'gpu')).length;
  const severalParts = metric === 'disk' || metric === 'gpu' || metric === 'gpuTemperature';
  const labelled = (entry: typeof entries[number]): Reading => {
    const named = severalParts && partsOf(entry.device.id) > 1;
    return withFacets({
      ...entry.reading,
      label: named ? (metric === 'gpuTemperature' ? entry.reading.partLabel ?? entry.reading.label : entry.reading.label) : entry.device.name,
      owner: named && shown.length > 1 ? entry.device.name : undefined,
      partLabel: named ? undefined : entry.reading.partLabel,
    }, data[entry.device.id]?.data, look.facets, look.valueParts, t, language, display);
  };
  // A machine's colour: its own, else the measure's (a chart gives each machine a distinct one).
  const colorFor = (entry: typeof entries[number], index: number) => look.deviceColors[entry.device.id]
    ?? (display === 'chart' ? SERIES_COLORS[(metric === 'disk' ? entry.deviceIndex : index) % SERIES_COLORS.length] : look.metrics[metric].color);

  const totalFree = metric === 'disk' ? shown.filter(device => !isOff(device)).reduce((sum, device) => sum + (data[device.id]?.data?.metrics ?? []).filter(item => item.kind === 'disk').reduce((inner, disk) => {
    const used = disk.usedBytes ?? (disk.totalBytes ? (disk.totalBytes * disk.percent) / 100 : 0);
    return inner + (disk.totalBytes ? disk.totalBytes - used : 0);
  }, 0), 0) : 0;

  const end = Math.max(0, ...shown.map(device => latestTime(data[device.id]?.data)));
  const span = range === '1h' ? 3_600_000 : 86_400_000;
  const threshold = thresholdOf(look, metric);
  const series: ChartSeries[] = entries.map((entry, index) => ({
    id: [entry.device.id, entry.reading.key].join('|'),
    label: [labelled(entry).label, labelled(entry).owner].filter(Boolean).join(' · '),
    color: isOff(entry.device) ? 'var(--nd-text-dimmed)' : colorFor(entry, index),
    points: entry.reading.points,
    area: look.chart.style === 'area' && index === 0,
  })).filter(item => item.points.length > 0);
  const percentScale = metric !== 'network' && metric !== 'load';

  return (
    <CalmeWidget
      title={title}
      editMode={editMode}
      aside={totalFree > 0 && <span className="ndc-title-note">{t('devices.calme.free', { size: formatBytes(totalFree, language) })}</span>}
    >
      {editMode && (
        <SettingsButton
          options={{ title: t('devices.look.settingsOf', { name: title }), devices, deviceMode: 'multi', deviceKey: 'deviceIds', defaults, single: true, range: true, deviceColors: true, temperatureSource: requestedMetric === 'temperature' }}
          settings={settings}
          onSave={next => { onUpdateSettings(next); setRange(rangeSetting(next.range)); }}
        />
      )}
      {display === 'chart' && shown.some(isOff) && <div className="ndc-dev-error" role="status">{shown.filter(isOff).map(device => device.name).join(', ')} · {t('devices.calme.offline')}</div>}
      {entries.length === 0 ? (
        devices.length === 0 ? <SetupGuide kind="devices" /> : <WidgetState title={shown.length === 0 ? t('devices.calme.noDevice') : metric === 'disk' ? t('devices.calme.noDisk') : t('devices.calme.noData')} />
      ) : display === 'chart' ? (
        <div className="ndc-dev-chart ndc-dev-chart--multi">
          <Legend items={series}><span className="ndc-legend-note"><RangeSwitch value={range} onChange={setRange} /></span></Legend>
          <TimeChart
            series={series}
            start={end - span}
            end={end}
            height={MULTI_CHART_HEIGHT[look.chart.size]}
            max={percentScale ? ((metric === 'temperature' || metric === 'gpuTemperature') ? Math.max(100, (threshold ?? 0) + 10) : 100) : undefined}
            threshold={threshold !== null && percentScale ? { value: threshold, color: look.dangerColor } : undefined}
            formatValue={value => metricText(metric, value, language)}
            formatTime={time => timeText(time, locale, range === '1h')}
            startLabel={range === '1h' ? t('devices.calme.hourAgo') : t('devices.calme.dayAgo')}
            endLabel={t('devices.calme.now')}
            showScale
            labelledTooltip
            variant={look.chart.style}
            ariaLabel={title}
          />
        </div>
      ) : (
        <SortableMetrics
          className={`ndc-metric-list ndc-metric-list--${display}`}
          enabled={editMode && manual}
          onMove={(active, over) => {
            const metricOrder = moveMetricEntry(settings.metricOrder, entries.map(entryId), active, over);
            if (metricOrder) onUpdateSettings({ ...settings, metricOrder });
          }}
          items={entries.map((entry, index) => ({
            id: entryId(entry), label: [labelled(entry).label, labelled(entry).owner].filter(Boolean).join(' · '),
            content: <MetricView
              reading={labelled(entry)}
              look={look}
              display={display}
              window={{ start: end - span, end, withSeconds: true }}
              size={size}
              color={colorFor(entry, index)}
              offline={isOff(entry.device)}
            />,
          }))}
        />
      )}
    </CalmeWidget>
  );
}
