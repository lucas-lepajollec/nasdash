'use client';

import React, { useState } from 'react';
import { SetupGuide } from '@/components/integrations/SetupGuide';
import type { HistoryRange } from '@/integrations/history';
import type { Device } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { useWidgetSize } from '@/components/widgets/WidgetContainer';
import { TimeChart, type ChartSeries } from '@/components/charts/TimeChart';
import { UsageBar } from '@/components/charts/Gauges';
import { toReadings } from '@/components/widgets/deviceReadings';
import { CalmeWidget } from '../calme';
import { latestTime, useDeviceData, type DeviceSnapshot } from './deviceData';
import { percentText, timeText } from './format';
import { readLook, type Display, type LookDefaults, type MetricId, type WidgetLook } from './look';
import { MetricView, type Window } from './MetricView';
import { readingsOf, unknownReadings, type Reading } from './readings';
import { DeviceHeader, KIND_COLOR, RangeSwitch, rangeSetting, stateOf } from './parts';
import { SettingsButton } from './SettingsButton';
import { deviceGroupOrder, readingOrderId, moveMetricEntry, orderMetricEntries, type DeviceGroup } from './order';
import { SortableMetrics } from './SortableMetrics';
import { displayName } from './DeviceWidgetDialog';
import { Legend } from '@/components/ui/Parts';

/** GPUs of the machine left out of the widget (by metric key): an iGPU beside a GPU can be hidden. */
export const hiddenGpus = (settings: WidgetSettings): string[] => (Array.isArray(settings.hiddenGpus) ? settings.hiddenGpus.filter((key): key is string => typeof key === 'string') : []);

/** The layout follows the width: small below 260 px, medium below 440 px, large above. */
const SMALL_BELOW_PX = 260;
const MEDIUM_BELOW_PX = 440;

export const DEVICE_DEFAULTS: LookDefaults = {
  offered: ['cpu', 'memory', 'gpu', 'temperature', 'gpuTemperature', 'load', 'network', 'disk', 'history'],
  shown: ['cpu', 'memory', 'gpu', 'temperature', 'gpuTemperature', 'load', 'network', 'disk', 'history'],
  display: 'ring',
  perMetricDisplay: true,
  displays: { cpu: 'ring', memory: 'ring', gpu: 'ring', temperature: 'value', gpuTemperature: 'value', load: 'value', network: 'value', disk: 'bar', history: 'chart' },
};

/**
 * One machine: its measures, each in its display (figure, bar, ring or
 * chart), with sortable display groups and sortable readings inside each group.
 * The default keeps rings and figures together and full-width bars/charts below.
 * The size of rings and charts
 * follows the width of the widget. Settings (machine, measures, displays,
 * colours, danger thresholds) are in its dialog.
 */
export default function CalmeDevice({ devices, settings, editMode, isVisible, showSensitive, onUpdateSettings }: {
  devices: Device[];
  settings: WidgetSettings;
  editMode: boolean;
  isVisible: boolean;
  showSensitive: boolean;
  onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const { width } = useWidgetSize();
  const device = devices.find(candidate => candidate.id === settings.deviceId) ?? devices[0];
  const [range, setRange] = useState<HistoryRange>(rangeSetting(settings.range));
  const entry = useDeviceData(device?.id, range, isVisible);
  const size = width < SMALL_BELOW_PX ? 'small' : width < MEDIUM_BELOW_PX ? 'medium' : 'large';
  const look = readLook(settings, DEVICE_DEFAULTS);

  const settingsButton = editMode && (
    <SettingsButton
      options={{ title: t('devices.look.settingsOf', { name: t('widget.device.name') }), devices, deviceMode: 'single', deviceKey: 'deviceId', defaults: DEVICE_DEFAULTS, range: true }}
      settings={settings}
      onSave={next => { onUpdateSettings(next); setRange(rangeSetting(next.range)); }}
    />
  );

  if (!device) {
    return <CalmeWidget title={t('devices.calme.device')} editMode={editMode}>{settingsButton}<SetupGuide kind="devices" /></CalmeWidget>;
  }

  const state = stateOf(entry);
  return (
    <CalmeWidget title={t('devices.calme.device')} editMode={editMode}>
      {settingsButton}
      <div className={`ndc-dev ndc-dev--${size} ${state === 'offline' ? 'is-offline' : ''}`}>
        <DeviceHeader device={device} snapshot={entry.data} state={state} showSensitive={showSensitive} compact={size !== 'large'} />
        {state === 'offline' && entry.data?.error && <div className="ndc-dev-error">{t(entry.data.error, entry.data.errorParameters)}</div>}
        {(entry.data || state === 'offline') && <DeviceBody snapshot={entry.data ?? NOTHING_KNOWN} offline={state === 'offline'} look={look} size={size} range={range} onRange={setRange} deviceId={device.id} settings={settings} editMode={editMode} onUpdateSettings={onUpdateSettings} />}
      </div>
    </CalmeWidget>
  );
}

/** A machine that is off and never answered. */
const NOTHING_KNOWN: DeviceSnapshot = { online: false, updatedAt: 0, metrics: [], vitals: {}, series: {} };

function DeviceBody({ snapshot, offline, look, size, range, onRange, deviceId, settings, editMode, onUpdateSettings }: {
  snapshot: DeviceSnapshot; offline: boolean; look: WidgetLook; size: 'small' | 'medium' | 'large'; range: HistoryRange; onRange: (range: HistoryRange) => void;
  deviceId: string; settings: WidgetSettings; editMode: boolean; onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t, language, locale } = useI18n();
  // Devices without an integration: their hand-written stats as bars.
  if (!snapshot.metrics.length && snapshot.stats?.length) {
    return (
      <div className="ndc-dev-group ndc-dev-group--bar">
        {toReadings(snapshot.stats, language).map(reading => (
          <div key={reading.id} className="ndc-m ndc-m--bar">
            <span className="ndc-m-head"><span className="ndc-m-label">{reading.name}</span><span className="ndc-m-value">{reading.percent !== undefined ? percentText(reading.percent, language) : reading.capacity}</span></span>
            {reading.percent !== undefined && <UsageBar percent={reading.percent} color={offline ? 'var(--nd-text-dimmed)' : KIND_COLOR.cpu} />}
          </div>
        ))}
      </div>
    );
  }

  const end = latestTime(snapshot);
  const window: Window = { start: end - (range === '1h' ? 3_600_000 : 86_400_000), end, withSeconds: range === '1h' };
  const shown = (Object.keys(look.metrics) as MetricId[]).filter(id => id !== 'history' && look.metrics[id].shown && DEVICE_DEFAULTS.offered.includes(id));
  const readingId = (reading: Reading) => readingOrderId(deviceId, reading);
  const hidden = hiddenGpus(settings);
  const byDisplay = (display: Display) => {
    const readings = shown.filter(id => look.metrics[id].display === display).flatMap(id => offline && !snapshot.metrics.length ? unknownReadings(id, t) : readingsOf(snapshot, id, t, language))
      .filter(reading => !((reading.metric === 'gpu' || reading.metric === 'gpuTemperature') && reading.source && hidden.includes(reading.source.key)));
    return display === 'chart' ? readings : orderMetricEntries(readings, settings.metricOrder, readingId);
  };
  const rings = byDisplay('ring');
  const values = byDisplay('value');
  const bars = byDisplay('bar');
  const charts = byDisplay('chart');
  const showHistory = look.metrics.history.shown && size !== 'small';
  const cell = (reading: Reading, display: Display) => <MetricView key={reading.key} reading={reading} look={look} display={display} window={window} size={size} offline={offline} />;
  const group = (readings: Reading[], display: Display) => (
    <SortableMetrics
      className={`ndc-dev-group ndc-dev-group--${display}`}
      enabled={editMode}
      items={readings.map(reading => ({ id: readingId(reading), label: reading.label, content: cell(reading, display) }))}
      onMove={(active, over) => {
        const metricOrder = moveMetricEntry(settings.metricOrder, readings.map(readingId), active, over);
        if (metricOrder) onUpdateSettings({ ...settings, metricOrder });
      }}
    />
  );

  const historySeries: ChartSeries[] = showHistory ? (['cpu', 'memory'] as const).flatMap(id => readingsOf(snapshot, id, t, language).map(reading => ({
    id, label: reading.label, color: offline ? 'var(--nd-text-dimmed)' : look.metrics[id].color, points: reading.points, area: id === 'cpu',
  }))) : [];
  const needsRange = charts.length > 0 || historySeries.length > 0;

  const chartGroup = (
    <div className="ndc-dev-charts">
      {needsRange && (
        <Legend items={historySeries}><span className="ndc-legend-note"><RangeSwitch value={range} onChange={onRange} /></span></Legend>
      )}
      {historySeries.length > 0 && (
        <TimeChart
          series={historySeries}
          start={window.start}
          end={window.end}
          height={size === 'large' ? 132 : 96}
          max={100}
          formatValue={value => percentText(value, language)}
          formatTime={time => timeText(time, locale, window.withSeconds)}
          startLabel={range === '1h' ? t('devices.calme.hourAgo') : t('devices.calme.dayAgo')}
          endLabel={t('devices.calme.now')}
          ariaLabel={t('devices.calme.chartLabel')}
        />
      )}
      {charts.length > 0 && <div className="ndc-dev-group ndc-dev-group--chart">{charts.map(reading => cell(reading, 'chart'))}</div>}
    </div>
  );
  const available: Record<DeviceGroup, React.ReactNode> = {
    ring: rings.length ? group(rings, 'ring') : null,
    value: values.length ? group(values, 'value') : null,
    bar: bars.length ? group(bars, 'bar') : null,
    chart: needsRange ? chartGroup : null,
  };
  const order = deviceGroupOrder(settings.deviceGroupOrder);
  const items = order.filter(id => available[id]).map(id => ({
    id, label: displayName(id, t), content: <div data-device-section={id}>{available[id]}</div>,
  }));
  const customGroups = Array.isArray(settings.deviceGroupOrder) && settings.deviceGroupOrder.some(id => order.includes(id as DeviceGroup));
  return (
    <SortableMetrics
      kind="group"
      className={`ndc-dev-sections ${!customGroups && rings.length && values.length ? 'has-top-pair' : ''}`}
      enabled={editMode}
      items={items}
      onMove={(active, over) => {
        const deviceGroupOrder = moveMetricEntry(order, items.map(item => item.id), active, over);
        if (deviceGroupOrder) onUpdateSettings({ ...settings, deviceGroupOrder });
      }}
    />
  );
}
