'use client';

import { useState } from 'react';
import { Bell, ChevronDown, Eye, LogOut, Pencil, Settings, User } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checks';
import { Choices } from '@/components/ui/Choices';
import { WidgetHeaderActions } from '@/components/widgets/WidgetHeaderActions';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { useShellControls } from '@/components/layout/ShellControls';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { BUTTONS_STYLES, type ButtonsSettings, type ButtonsStyle } from '@/lib/pages/buttons';
import type { WidgetSettings } from '@/lib/pages/types';
import { DialogPortal } from '../devices/ColorDialog';

/** Edit mode: the ✎ of the buttons widget and its dialog, saved like the page menu's (every page, or this widget only). */
export function ButtonsWidgetSettings({ title, settings, resolved, onSave }: {
  title: string;
  settings: WidgetSettings;
  /** What the buttons use now (shared or their own). */
  resolved: ButtonsSettings;
  onSave: (settings: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const label = t('pages.header.settingsOf', { name: title });
  return (
    <WidgetHeaderActions>
      <IconButton label={label} onClick={event => { event.stopPropagation(); setOpen(true); }}><Pencil /></IconButton>
      {open && <Dialog label={label} own={settings.ownSettings === true} resolved={resolved} onSave={onSave} onClose={() => setOpen(false)} />}
    </WidgetHeaderActions>
  );
}

function Dialog({ label, own: initiallyOwn, resolved, onSave, onClose }: {
  label: string;
  own: boolean;
  resolved: ButtonsSettings;
  onSave: (settings: WidgetSettings) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { updateConfig } = useConfig();
  const { showSensitive, toggleSensitive } = useShellControls();
  const [own, setOwn] = useState(initiallyOwn);
  const [draft, setDraft] = useState(resolved);
  const save = () => {
    if (own) onSave({ ownSettings: true, ...draft });
    else {
      onSave({ ownSettings: false });
      void updateConfig({ pageButtons: { ...draft } });
    }
    // Without its button, hidden information would stay hidden.
    if (!draft.eye && !showSensitive) toggleSensitive();
    onClose();
  };
  const row = (key: 'eye' | 'bell' | 'name', name: string, info?: string) => (
    <CalmeRow label={name} info={info}>
      <Switch label={name} checked={draft[key]} onChange={value => setDraft(current => ({ ...current, [key]: value }))} />
    </CalmeRow>
  );
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog
          dialogRef={ref}
          label={label}
          title={label}
          onClose={onClose}
          footer={<>
            <Button onClick={onClose}>{t('Annuler')}</Button>
            <Button variant="primary" onClick={save}>{t('Enregistrer')}</Button>
          </>}
        >
          <CalmeRow label={t('pages.buttons.ownSettings')} info={t('pages.buttons.ownSettingsInfo')}>
            <Switch label={t('pages.buttons.ownSettings')} checked={own} onChange={setOwn} />
          </CalmeRow>
          <Choices
            label={t('pages.header.style')}
            min={120}
            value={draft.style}
            onChange={style => setDraft(current => ({ ...current, style }))}
            options={BUTTONS_STYLES.map(style => ({ value: style, name: t(`pages.buttons.style.${style}`), preview: <Sample style={style} settings={draft} /> }))}
          />
          {row('eye', t('pages.buttons.eye'), t('pages.buttons.eyeInfo'))}
          {row('bell', t('notifications.title'), t('pages.buttons.bellInfo'))}
          {row('name', t('pages.buttons.name'))}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}

/** A style drawn small, with the buttons chosen below it. */
function Sample({ style, settings }: { style: ButtonsStyle; settings: ButtonsSettings }) {
  const name = settings.name && <i className="nd-hw-sample-name" />;
  return (
    <span className={`nd-hw-sample is-${style}`} aria-hidden="true">
      {style === 'menu' ? <>
        {settings.bell && <span><Bell /></span>}
        <span><User />{name}<ChevronDown /></span>
      </> : <>
        {settings.eye && <span><Eye /></span>}
        {settings.bell && <span><Bell /></span>}
        <span><Pencil /></span>
        <span><Settings /></span>
        {settings.name && <span><User />{name}</span>}
        <span><LogOut /></span>
      </>}
    </span>
  );
}
