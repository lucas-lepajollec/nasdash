'use client';

import React from 'react';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { Switch } from '@/components/ui/Checks';
import type { WidgetSettings } from '@/lib/pages/types';

/** Whether a part of a widget is shown: all are, until one is switched off. */
export const shows = (settings: WidgetSettings, part: string) => settings[part] !== false;

/** The parts of a widget that can be left out, one switch each, for its settings dialog; `off`: one that is asked for instead (`settings[id] === true`). */
export function ShowSwitches({ parts, draft, change }: { parts: readonly { id: string; label: string; info?: string; off?: boolean }[]; draft: WidgetSettings; change: (patch: WidgetSettings) => void }) {
  return parts.map(({ id, label, info, off }) => (
    <CalmeRow key={id} label={label} info={info}><Switch label={label} checked={off ? draft[id] === true : shows(draft, id)} onChange={on => change({ [id]: on === !off ? null : on })} /></CalmeRow>
  ));
}
