'use client';

import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import type { WidgetSettings } from '@/lib/pages/types';
import { WidgetHeaderActions } from '@/components/widgets/WidgetHeaderActions';
import { DeviceWidgetDialog, type DeviceDialogOptions } from './DeviceWidgetDialog';

/** The ✎ of a device widget in edit mode: opens its settings dialog. */
export function SettingsButton({ options, settings, onSave }: {
  options: DeviceDialogOptions;
  settings: WidgetSettings;
  onSave: (settings: WidgetSettings) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <WidgetHeaderActions>
      <IconButton label={options.title} onClick={event => { event.stopPropagation(); setOpen(true); }}><Pencil /></IconButton>
      {open && <DeviceWidgetDialog options={options} settings={settings} onSave={onSave} onClose={() => setOpen(false)} />}
    </WidgetHeaderActions>
  );
}
