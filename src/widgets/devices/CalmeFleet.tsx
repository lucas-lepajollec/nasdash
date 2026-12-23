'use client';

import React from 'react';
import { SetupGuide } from '@/components/integrations/SetupGuide';
import { GripVertical, Plus } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import type { Device } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { useConfig } from '@/hooks/useConfig';
import { useWidgetSize } from '@/components/widgets/WidgetContainer';
import { WidgetHeaderActions } from '@/components/widgets/WidgetHeaderActions';
import { moveById, SortableItem, SortableList } from '@/components/widgets/content/Sortable';
import { CalmeWidget } from '../calme';
import { latestTime, useDevicesData, type DeviceSnapshot } from './deviceData';
import { uptimeText } from './format';
import { isDanger, readLook, type LookDefaults, type MetricId, type WidgetLook } from './look';
import { MetricView } from './MetricView';
import { gpuKind, readingsOf, unknownReadings, type Reading } from './readings';
import { stateOf, useOfflineText, type DeviceState } from './parts';
import { SettingsButton } from './SettingsButton';
import { WidgetState } from '@/components/ui/WidgetState';

export const FLEET_DEFAULTS: LookDefaults = {
  offered: ['cpu', 'memory', 'gpu', 'temperature', 'gpuTemperature', 'load', 'network', 'disk'],
  shown: ['cpu', 'memory', 'temperature'],
  display: 'bar',
  perMetricDisplay: true,
  displays: { cpu: 'bar', memory: 'bar', gpu: 'bar', temperature: 'value', gpuTemperature: 'value', load: 'value', network: 'value', disk: 'bar' },
};

/** Width a measure needs in a row, by display. */
const CELL_PX = { value: 56, bar: 72, ring: 76, chart: 84 } as const;
const NAME_PX = 120;

/**
 * Every machine on one line: state, name, then its measures in their
 * displays (bars, figures, small rings or trends). When the measures do not
 * fit beside the name, they wrap under it. A machine past one of its danger
 * thresholds gets the danger colour on its dot. Offline machines are dimmed.
 * Replaces the historical Devices widget under Calme and keeps its choice of
 * devices (`selectedDeviceIds`).
 */
export default function CalmeFleet({ devices, settings, editMode, isVisible, onUpdateSettings }: {
  devices: Device[];
  settings: WidgetSettings;
  editMode: boolean;
  isVisible: boolean;
  onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const { config, setDeviceModal, reorderDevices } = useConfig();
  const { width } = useWidgetSize();
  const selected = Array.isArray(settings.selectedDeviceIds) ? (settings.selectedDeviceIds as string[]) : null;
  const shown = selected ? devices.filter(device => selected.includes(device.id)) : devices;
  const data = useDevicesData(shown.map(device => device.id), '1h', isVisible);
  const online = shown.filter(device => stateOf(data[device.id] ?? {}) === 'online').length;
  // A GPU is shown by default as soon as one of the machines reports one.
  const anyGpu = shown.some(device => (data[device.id]?.data?.metrics ?? []).some(metric => metric.kind === 'gpu'));
  const anyGpuTemperature = shown.some(device => (data[device.id]?.data?.metrics ?? []).some(metric => metric.kind === 'gpu' && Number.isFinite(metric.temperatureC)));
  const defaults: LookDefaults = { ...FLEET_DEFAULTS, shown: [...FLEET_DEFAULTS.shown, ...(anyGpu ? ['gpu' as const] : []), ...(anyGpuTemperature ? ['gpuTemperature' as const] : [])] };
  const look = readLook(settings, defaults);
  const metrics = FLEET_DEFAULTS.offered.filter(id => look.metrics[id].shown);
  const needed = NAME_PX + metrics.reduce((sum, id) => sum + CELL_PX[look.metrics[id].display] + 12, 0) + 32;
  const stacked = width < needed;

  return (
    <CalmeWidget
      title={t('devices.calme.fleet')}
      editMode={editMode}
      flush
      aside={shown.length > 0 && <span className="ndc-title-note">{t('devices.calme.onlineCount', { online, total: shown.length })}</span>}
    >
      {editMode && (
        <WidgetHeaderActions>
          <IconButton label={t('devices.calme.add')} onClick={() => setDeviceModal({ open: true })}><Plus /></IconButton>
        </WidgetHeaderActions>
      )}
      {editMode && (
        <SettingsButton
          options={{ title: t('devices.look.settingsOf', { name: t('devices.calme.fleet') }), devices, deviceMode: 'multi', deviceKey: 'selectedDeviceIds', defaults }}
          settings={settings}
          onSave={onUpdateSettings}
        />
      )}
      {shown.length === 0 ? (
        devices.length === 0 ? <SetupGuide kind="devices" /> : <WidgetState title={t('devices.calme.noDevice')} />
      ) : (
        // Edit mode: machines are put in order by drag and drop (the order of the
        // machines everywhere), and a click opens one to edit it.
        <SortableList
          ids={shown.map(device => device.id)}
          enabled={editMode}
          onMove={(id, over) => { if (config?.devices) void reorderDevices(moveById(config.devices, device => device.id, id, over)); }}
        >
          <div className={`ndc-fleet ${stacked ? 'is-stacked' : ''}`}>
            {shown.map(device => {
              const entry = data[device.id] ?? {};
              const row = <FleetRow device={device} snapshot={entry.data} state={stateOf(entry)} look={look} metrics={metrics} stacked={stacked} grip={editMode} />;
              return editMode ? (
                <SortableItem key={device.id} id={device.id} className="ndc-fleet-sortable" title={t('devices.calme.reorderHint')}>
                  <button type="button" className="ndc-fleet-edit" onClick={() => setDeviceModal({ open: true, device })} title={t('devices.calme.edit')}>{row}</button>
                </SortableItem>
              ) : <React.Fragment key={device.id}>{row}</React.Fragment>;
            })}
          </div>
        </SortableList>
      )}
    </CalmeWidget>
  );
}

/**
 * One reading per measure in a row, named by its kind only (`Disk`, `GPU`):
 * the fullest disk, the dedicated GPU before integrated graphics.
 */
function rowReading(snapshot: DeviceSnapshot | undefined, metric: MetricId, t: (key: string, variables?: Record<string, string | number>) => string, language: Parameters<typeof readingsOf>[3], unknown = false): Reading | undefined {
  const readings = unknown ? unknownReadings(metric, t) : readingsOf(snapshot, metric, t, language);
  const reading = metric === 'disk' ? [...readings].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))[0]
    : metric === 'gpu' || metric === 'gpuTemperature' ? readings.find(item => gpuKind(item.source?.name) === 'gpu') ?? readings[0]
      : readings[0];
  if (!reading) return undefined;
  // Cells are narrow: a temperature is written `CPU °C`, `iGPU °C`.
  const label = metric === 'temperature' ? 'CPU °C' : metric === 'gpuTemperature' ? `${gpuKind(reading.source?.name) === 'igpu' ? 'iGPU' : 'GPU'} °C` : reading.kindLabel ?? reading.label;
  return { ...reading, label };
}

function FleetRow({ device, snapshot, state, look, metrics, stacked, grip }: { device: Device; snapshot?: DeviceSnapshot; state: DeviceState; look: WidgetLook; metrics: MetricId[]; stacked: boolean; grip: boolean }) {
  const { t, language } = useI18n();
  const uptime = uptimeText(snapshot?.vitals.uptimeSeconds, t);
  const offline = state === 'offline';
  const seen = useOfflineText();
  const sub = offline ? seen(snapshot) : [device.system, uptime].filter(Boolean).join(' · ');
  // Off: the last values, or its usual measures empty; the row keeps its shape.
  const known = !!snapshot?.metrics.length;
  const readings = state === 'waiting' ? [] : metrics.map(id => ({ id, reading: rowReading(offline && !known ? undefined : snapshot, id, t, language, offline && !known) }));
  const alarm = !offline && readings.some(({ id, reading }) => reading && isDanger(look, id, reading.value, reading.cores));
  const end = latestTime(snapshot);
  const window = { start: end - 3_600_000, end, withSeconds: true };
  return (
    <div className={`ndc-fleet-row ${state === 'offline' ? 'is-offline' : ''}`}>
      <span className="ndc-fleet-id">
        {/* Edit mode: says the machines can be dragged into order. */}
        {grip && <span className="ndc-fleet-grip" aria-hidden="true"><GripVertical size={13} /></span>}
        <span className={`ndc-dot ndc-dev-state--${state}`} style={alarm ? { background: look.dangerColor } : undefined} aria-hidden="true" />
        <span className="ndc-fleet-text">
          <span className="ndc-fleet-name" title={device.name}>{device.name}</span>
          {sub && <span className="ndc-fleet-sub">{sub}</span>}
        </span>
      </span>
      <span className="ndc-fleet-metrics" style={{ gridTemplateColumns: stacked ? 'repeat(auto-fill, minmax(76px, 1fr))' : metrics.map(id => `minmax(${CELL_PX[look.metrics[id].display]}px, 1fr)`).join(' ') }}>
        {metrics.map(id => {
          const reading = readings.find(item => item.id === id)?.reading;
          return reading
            ? <MetricView key={id} reading={reading} look={look} display={look.metrics[id].display} window={window} size="small" inline offline={offline} />
            : <span key={id} className="ndc-m ndc-m--empty" aria-hidden="true" />;
        })}
      </span>
    </div>
  );
}
