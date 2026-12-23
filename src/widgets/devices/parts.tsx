'use client';

import React from 'react';
import type { HistoryRange } from '@/integrations/history';
import type { Device } from '@/lib/types';
import { useI18n } from '@/i18n/I18nProvider';
import type { DeviceSnapshot } from './deviceData';
import { uptimeText } from './format';
import { Segmented } from '@/components/ui/Choices';
import { useRelativeTime } from '@/components/widgets/content/kit';

/**
 * Pieces shared by the Calme device widgets: the default colours, the device
 * header and the 1 h / 24 h switch.
 */

/** One colour per kind of measurement, the same in every widget (see design-calme.css). */
export const KIND_COLOR = {
  cpu: 'var(--ndc-kind-cpu)',
  memory: 'var(--ndc-kind-memory)',
  disk: 'var(--ndc-kind-disk)',
  gpu: 'var(--ndc-kind-gpu)',
  alert: 'var(--ndc-kind-alert)',
} as const;

/** Colours of the lines of a multi-device chart, in order. */
export const SERIES_COLORS = ['var(--ndc-kind-cpu)', 'var(--ndc-kind-memory)', 'var(--ndc-kind-disk)', 'var(--ndc-kind-gpu)', 'var(--ndc-series-5)', 'var(--ndc-series-6)'];

export type DeviceState = 'online' | 'offline' | 'waiting';

export function stateOf(entry: { data?: DeviceSnapshot; failed?: boolean }): DeviceState {
  if (entry.failed) return 'offline';
  if (!entry.data) return 'waiting';
  return entry.data.online ? 'online' : 'offline';
}

/** Name, source and address of a device, with its state and uptime. */
export function DeviceHeader({ device, snapshot, state, showSensitive, compact }: {
  device: Device;
  snapshot?: DeviceSnapshot;
  state: DeviceState;
  showSensitive: boolean;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const uptime = uptimeText(snapshot?.vitals.uptimeSeconds, t);
  const details = [device.system, compact ? '' : device.host && (showSensitive ? device.host : '•••')].filter(Boolean).join(' · ');
  const seen = useOfflineText();
  const status = state === 'offline' ? seen(snapshot) : state === 'waiting' ? t('devices.calme.waiting') : uptime ? t('devices.calme.onlineSince', { uptime }) : t('devices.calme.online');
  return (
    <div className={`ndc-dev-head ${compact ? 'is-compact' : ''}`}>
      {compact && <span className={`ndc-dot ndc-dev-state--${state}`} title={status} />}
      <span className="ndc-dev-id">
        <span className="ndc-dev-name">{device.name}</span>
        {(details || compact) && <span className="ndc-dev-sub">{compact ? [device.system, state === 'online' ? uptime : status].filter(Boolean).join(' · ') : details}</span>}
      </span>
      {!compact && <span className={`ndc-dev-status ndc-dev-state--${state}`}><span className="ndc-dot" aria-hidden="true" />{status}</span>}
    </div>
  );
}

/** "offline · 3 hr. ago": since when a machine that is off has not answered. */
export function useOfflineText() {
  const { t } = useI18n();
  const relative = useRelativeTime();
  return (snapshot: DeviceSnapshot | undefined) => [t('devices.calme.offline'), relative(snapshot?.online ? snapshot.updatedAt : snapshot?.lastSeen)].filter(Boolean).join(' · ');
}

/** 1 h / 24 h. */
export function RangeSwitch({ value, onChange }: { value: HistoryRange; onChange: (range: HistoryRange) => void }) {
  const { t } = useI18n();
  return (
    <Segmented
      size="s"
      label={t('devices.calme.range')}
      value={value}
      options={[{ value: '1h', label: t('devices.calme.range1h') }, { value: '24h', label: t('devices.calme.range24h') }]}
      onChange={onChange}
    />
  );
}

/** Settings value read as a range. */
export const rangeSetting = (value: unknown): HistoryRange => (value === '24h' ? '24h' : '1h');
