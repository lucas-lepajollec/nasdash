'use client';

import React from 'react';
import { ConnectionGone, SetupGuide } from '@/components/integrations/SetupGuide';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { ConnectionPicker } from '@/components/widgets/content/ConnectionPicker';
import { useConfig } from '@/hooks/useConfig';
import { latestInstance } from '@/integrations/instances';
import { MESH_TYPES } from '@/lib/widgetData/contracts';
import { ArrowUpRight, Laptop, Monitor, Server, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { listPagingOf, ListPagingSettings, PagedList, useFitGrid, WidgetSettingsButton } from '@/components/widgets/content/kit';
import type { WidgetSettings } from '@/lib/pages/types';

/** Devices per page unless the widget chooses. */
export const PER_PAGE = 8;
import { CalmeWidget } from '../calme';
import { useTailscaleDevices } from './useTailscaleDevices';
import { OfflineLine, WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

function OsIcon({ os, hostname }: { os?: string; hostname?: string }) {
  const system = os?.toLowerCase() || '';
  const name = hostname?.toLowerCase() || '';
  if (system.includes('windows')) return <Monitor size={14} />;
  if (system.includes('ios') || system.includes('android') || name.includes('iphone') || name.includes('ipad')) return <Smartphone size={14} />;
  if (system.includes('mac') || name.includes('mac')) return <Laptop size={14} />;
  if (system.includes('linux')) return <Server size={14} />;
  return <Laptop size={14} />;
}

/**
 * Calme mesh: online devices first, each with its system, address (hidden
 * until sensitive data is shown) and a status dot; offline ones are dimmed.
 * Columns follow the block width; a long list is shown page by page or
 * scrolls by itself (the widget's settings).
 */
export default function CalmeTailscale({ widgetId, editMode, showSensitive = false, isVisible = true, settings = {}, onUpdateSettings }: { widgetId: string; editMode?: boolean; showSensitive?: boolean; isVisible?: boolean; settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const fit = useFitGrid<HTMLUListElement>();
  const { config } = useConfig();
  const { devices, error, unconfigured, loading, provider } = useTailscaleDevices(isVisible, widgetId, settings);
  const networks = (config?.integrations ?? []).filter(instance => (MESH_TYPES as readonly string[]).includes(instance.type));
  // The same rule as the server: the one chosen, else the one saved last.
  const networkOf = (from: WidgetSettings) => networks.find(instance => instance.id === from.integrationId) ?? (from.integrationId == null ? latestInstance(config ?? {}, MESH_TYPES) : undefined);
  const network = networks.length > 1 ? networkOf(settings)?.name : undefined;
  // In every state, so that another network can be chosen when this one does not answer.
  const pencil = editMode && onUpdateSettings && (
    <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.tailscale.name') })} settings={settings} onSave={onUpdateSettings}>
      {(draft, change) => (
        <>
          <CalmeField label={t('widgets.connection')}>
            <ConnectionPicker types={MESH_TYPES} section="vpn" value={networkOf(draft)?.id} onChange={id => change({ integrationId: id })} />
          </CalmeField>
          <ListPagingSettings draft={draft} change={change} fallback={PER_PAGE} />
        </>
      )}
    </WidgetSettingsButton>
  );
  // Headscale has no console of its own.
  const admin = provider === 'headscale' ? null : (
    <Button variant="link" size="s" href="https://login.tailscale.com/admin" target="_blank" rel="noopener noreferrer">{t('calme.adminConsole')}<ArrowUpRight /></Button>
  );

  if (loading && !devices && !unconfigured && !error) {
    return <CalmeWidget title="Tailscale" editMode={editMode}><WidgetLoading /></CalmeWidget>;
  }
  if (unconfigured) {
    return (
      <CalmeWidget title="Tailscale" editMode={editMode}>
        {pencil}
        {settings.integrationId ? <ConnectionGone /> : <SetupGuide kind="vpn" />}
      </CalmeWidget>
    );
  }
  // Known devices stay, greyed (below).
  if (error && !devices?.length) {
    return (
      <CalmeWidget title="Tailscale" editMode={editMode} aside={admin}>
        {pencil}
        <WidgetState error title={t('Démon indisponible ou configuration invalide')} />
      </CalmeWidget>
    );
  }
  if (!devices || devices.length === 0) return <CalmeWidget title="Tailscale" editMode={editMode} aside={admin}>{pencil}<WidgetState title={t('devices.calme.noDevice')} /></CalmeWidget>;

  const sorted = [...devices].sort((a, b) => Number(b.online) - Number(a.online) || String(a.hostname).localeCompare(String(b.hostname)));
  const online = devices.filter(device => device.online).length;

  const paging = listPagingOf(settings, PER_PAGE);

  return (
    <CalmeWidget title="Tailscale" editMode={editMode} aside={<>{[network, `${online}/${devices.length}`].filter(Boolean).join(' · ')}{admin && <> · {admin}</>}</>}>
      {pencil}
      <div className={error ? 'is-offline' : undefined}>
      {error && <OfflineLine />}
      <PagedList items={sorted} perPage={paging.perPage} autoScroll={paging.autoScroll} keyOf={device => String(device.id)}
        render={rows => (
          <ul ref={fit} className="ndc-mesh">
            {rows.map(({ item: device, key }) => (
              <li key={key} className={`ndc-mesh-device ${device.online ? '' : 'is-offline'}`}>
                <span className="ndc-mesh-icon"><OsIcon os={device.os} hostname={device.hostname} /></span>
                <span className="ndc-mesh-text">
                  <span className="ndc-mesh-name">
                    <span title={device.hostname}>{device.hostname}</span>
                    {device.isSelf && <span className="ndc-tag">{t('calme.thisHost')}</span>}
                  </span>
                  <span className="ndc-mesh-sub">{[showSensitive ? device.ip : '•••', device.os].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={`ndc-dot ${device.online ? 'ndc-dot--online' : ''}`} title={device.online ? t('En ligne') : t('Hors ligne')} />
              </li>
            ))}
          </ul>
        )} />
      </div>
    </CalmeWidget>
  );
}
