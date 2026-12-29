'use client';

import React, { useEffect, useState } from 'react';
import type { WidgetSettings } from '@/lib/pages/types';
import type { KitSummaryBase } from '@/lib/widgetData/contracts';
import { kitFamilyOfWidget, kitSettingsSection } from '@/integrations/kit';
import { demoFetch } from '@/lib/demoTransport';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { SetupGuide, type SetupKind } from '@/components/integrations/SetupGuide';
import type { IntegrationSection } from '@/components/modals/settings/tabs/IntegrationsTab';
import { CalmeWidget } from '@/widgets/calme';
import { DataError, useWidgetData, WidgetDataError, WidgetSettingsButton } from './kit';
import { chosenConnection, ConnectionPicker } from './ConnectionPicker';

export interface KitTools {
  /** Runs one of the integration's actions (`kitServer.ts`); the answer replaces the shown data. */
  run: (action: string, target?: string) => Promise<void>;
  /** The action in progress (`action` or `action:target`), if any. */
  busy: string | null;
  /** Reads again now. */
  refresh: () => void;
}

/**
 * The shell every kit widget shares (`src/integrations/kit.ts`): the widget's
 * connection in its settings, the setup guide until one is saved, loading,
 * errors and actions. The widget itself only draws its data.
 */
export function KitWidget<T extends KitSummaryBase>({ widget, widgetId, settings, editMode, isVisible, onUpdateSettings, refreshMs, skeleton = [40, 36], extraSettings, aside, bare = false, title: named, follows, head, children }: {
  widget: string;
  widgetId: string;
  settings: WidgetSettings;
  editMode: boolean;
  isVisible: boolean;
  onUpdateSettings: (settings: WidgetSettings) => void;
  /** How often the widget asks again while it is on screen (the server shares one reading for its `ttlMs`); may depend on the data (faster while an action runs). */
  refreshMs: number | ((data: T | undefined) => number);
  /** Heights (px) of the placeholder rows while the first answer comes. */
  skeleton?: number[];
  /** The widget's own settings, under the connection; `data` is the last answer, when there is one (folder names…). */
  extraSettings?: (draft: WidgetSettings, change: (patch: WidgetSettings) => void, data: T | undefined) => React.ReactNode;
  /** A short note beside the title, from the last answer ("1/2 online"). */
  aside?: (data: T) => React.ReactNode;
  /** Draws its own blocks on the page, without a title of its own (as the Docker explorer). */
  bare?: boolean;
  /** Another title than the widget's name; a `bare` widget then shows it. */
  title?: string;
  /** The connection chosen on the page, which a widget without one of its own reads (`chosenOnPage`); empty while there is none. */
  follows?: string;
  /** Always there, even while the connection does not answer (choosing another one…). */
  head?: React.ReactNode;
  children: (data: T, tools: KitTools) => React.ReactNode;
}) {
  const { t } = useI18n();
  // An administrator's action carries the widget's settings, like its readings: a widget not saved yet (the demo's) still works.
  const { config, user } = useConfig();
  const admin = user?.role === 'admin';
  const family = kitFamilyOfWidget(widget)!;
  const connection = chosenConnection(config?.integrations, family.types, settings.integrationId ?? (follows || undefined));
  const following: Record<string, string> = settings.integrationId == null && follows ? { connection: follows } : {};
  const { data: latest, error, mutate, boxClass, offlineLine } = useWidgetData<T>('/api/widgets/kit', widgetId, settings, { refreshMs, isVisible, method: 'GET', params: { widget, ...following }, enabled: !!connection });
  // Another connection was chosen: what the previous one said is not shown as its own.
  const data = follows && latest?.connection !== undefined && latest.connection !== connection?.id ? undefined : latest;
  const [busy, setBusy] = useState<string | null>(null);
  // A pace that depends on the data (an update running) is followed answer by answer: the interval SWR already
  // planned would otherwise keep its old pace until it fires.
  useEffect(() => {
    if (typeof refreshMs !== 'function' || !data || !isVisible) return;
    const timer = window.setTimeout(() => void mutate(), refreshMs(data));
    return () => window.clearTimeout(timer);
  }, [data, isVisible, mutate, refreshMs]);
  const [failed, setFailed] = useState<string | null>(null);
  const name = t(`widget.${widget}.name`);

  const run = async (action: string, target?: string) => {
    setBusy(target ? `${action}:${target}` : action); setFailed(null);
    try {
      const response = await demoFetch('/api/widgets/kit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ widget, widgetId, action, ...following, ...(target ? { target } : {}), ...(admin ? { draft: settings } : {}) }) });
      const answer = await response.json().catch(() => null) as (T & { error?: string }) | null;
      if (!response.ok || !answer) throw new WidgetDataError(answer?.error || 'widgets.error.network', response.status);
      void mutate(answer, { revalidate: false });
    } catch (cause) { setFailed(cause instanceof WidgetDataError ? cause.key : 'widgets.error.network'); }
    finally { setBusy(null); }
  };

  const waiting = !connection ? <SetupGuide kind={family.section as SetupKind} />
    : error && !data ? <DataError error={error} onRetry={() => void mutate()} />
      : !data ? <div className="ndw-skeleton" aria-hidden="true">{skeleton.map((height, index) => <span key={index} className="ndw-skeleton-row" style={{ height }} />)}</div>
        : null;

  return (
    <CalmeWidget title={named ?? name} editMode={editMode} aside={data && aside ? aside(data) : undefined} bare={bare} hideTitle={bare && !named}>
      {editMode && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name })} settings={settings} onSave={onUpdateSettings}>
          {(draft, change) => (
            <>
              <CalmeField label={t('widgets.connection')}>
                <ConnectionPicker types={family.types} section={kitSettingsSection(family) as IntegrationSection} value={typeof draft.integrationId === 'string' ? draft.integrationId : undefined} onChange={id => change({ integrationId: id })} onPage={follows !== undefined} />
              </CalmeField>
              {extraSettings?.(draft, change, data)}
            </>
          )}
        </WidgetSettingsButton>
      )}
      <div className={`ndw-media-box ${data ? boxClass : ''}`}>
        {head}
        {data && offlineLine}
        {!waiting ? children(data!, { run, busy, refresh: () => void mutate() }) : bare ? <div className="ndc-box">{waiting}</div> : waiting}
        {failed && <p className="ndw-note ndw-down" role="alert">{t(failed)}</p>}
      </div>
    </CalmeWidget>
  );
}
