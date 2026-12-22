'use client';

import React from 'react';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeRow, CalmeSegmented } from '@/components/modals/settings/shared/CalmeControls';

/**
 * Shared by the terminals of NasDash (the Terminal widget, the logs of a
 * container): their background and their auto-scroll switch.
 */

const BACKGROUNDS = ['theme', 'dark'] as const;
export type TerminalBackground = (typeof BACKGROUNDS)[number];

/** `theme` (default): the surface of the other cards. `dark`: a darker, recessed well. */
export function terminalBackgroundOf(settings: WidgetSettings | undefined): TerminalBackground {
  return settings?.background === 'dark' ? 'dark' : 'theme';
}

/** The background choice, for a widget's settings dialog. */
export function TerminalBackgroundField({ draft, change }: { draft: WidgetSettings; change: (patch: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <CalmeRow label={t('terminal.background')} stacked>
      <CalmeSegmented
        label={t('terminal.background')}
        value={terminalBackgroundOf(draft)}
        options={BACKGROUNDS.map(value => ({ value, label: t(`terminal.background.${value}`) }))}
        onChange={value => change({ background: value === 'theme' ? null : value })}
      />
    </CalmeRow>
  );
}

/** A labelled switch that keeps the newest lines in view. */
export function AutoScrollSwitch({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const { t } = useI18n();
  return (
    <button type="button" role="switch" aria-checked={checked} className="ndc-inline-switch" onClick={() => onChange(!checked)}>
      <span>{t('Auto-scroll')}</span>
      <span className={`ndc-switch ${checked ? 'is-on' : ''}`} aria-hidden="true"><span /></span>
    </button>
  );
}
