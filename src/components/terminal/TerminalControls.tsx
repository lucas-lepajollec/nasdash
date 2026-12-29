'use client';

import React from 'react';
import type { WidgetSettings } from '@/lib/pages/types';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import { bounded } from '@/components/widgets/content/kit';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';

/**
 * Shared by the terminals of NasDash (the Terminal widget, the logs of a
 * container, a virtual machine's detail): their height, their background and
 * their auto-scroll switch.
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
      <Segmented
        label={t('terminal.background')}
        value={terminalBackgroundOf(draft)}
        options={BACKGROUNDS.map(value => ({ value, label: t(`terminal.background.${value}`) }))}
        onChange={value => change({ background: value === 'theme' ? null : value })}
      />
    </CalmeRow>
  );
}

const TERMINAL_HEIGHT = { min: 200, max: 1200, step: 20, default: 380 } as const;

export const terminalHeightOf = (settings: WidgetSettings) => bounded(settings.height, TERMINAL_HEIGHT.min, TERMINAL_HEIGHT.max, TERMINAL_HEIGHT.default);

/** The height of the screen, for a widget's settings dialog. */
export function TerminalHeightField({ draft, change }: { draft: WidgetSettings; change: (patch: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <CalmeRow label={t('widgets.terminal.height')} stacked>
      <CalmeSlider label={t('widgets.terminal.height')} min={TERMINAL_HEIGHT.min} max={TERMINAL_HEIGHT.max} step={TERMINAL_HEIGHT.step}
        value={terminalHeightOf(draft)} onChange={value => change({ height: value })} onCommit={value => change({ height: value === TERMINAL_HEIGHT.default ? null : value })} format={value => `${value} px`} />
    </CalmeRow>
  );
}

/** A labelled switch that keeps the newest lines in view. */
export function AutoScrollSwitch({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const { t } = useI18n();
  return (
    <Switch checked={checked} onChange={onChange}>{t('Auto-scroll')}</Switch>
  );
}
