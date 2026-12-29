'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { useI18n } from '@/i18n/I18nProvider';
import { channelType, type NotificationChannel } from '@/lib/notifications/channelTypes';
import { LEVELS } from '@/lib/notifications/rules';
import { DialogPortal } from '@/widgets/devices/ColorDialog';

/** Adds or edits where notifications are sent: the fields of the service, from which importance, and a trial. */
export function ChannelDialog({ channel, isNew, onSave, onClose }: { channel: NotificationChannel; isNew: boolean; onSave: (channel: NotificationChannel) => Promise<string | null>; onClose: () => void }) {
  const { t } = useI18n();
  const type = channelType(channel.type)!;
  const [name, setName] = useState(channel.name);
  const [from, setFrom] = useState(channel.from);
  const [settings, setSettings] = useState(channel.settings);
  // Typed again only to change one: what is saved is never sent back.
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ ok: boolean; message: string; messageParameters?: Record<string, string | number> } | null>(null);
  const draft = (): NotificationChannel => ({ ...channel, name: name.trim() || type.name, from, settings, secrets });

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy('save'); setError('');
    const failed = await onSave(draft());
    setBusy(null);
    if (failed) setError(failed); else onClose();
  };
  const test = async () => {
    setBusy('test'); setResult(null);
    const response = await fetch('/api/notifications/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ channel: draft() }) }).catch(() => null);
    const answer = await response?.json().catch(() => null) as { ok?: boolean; message?: string; error?: string; messageParameters?: Record<string, string | number> } | null;
    setResult({ ok: answer?.ok === true, message: answer?.message ?? answer?.error ?? 'widgets.error.network', messageParameters: answer?.messageParameters });
    setBusy(null);
  };
  const title = t(isNew ? 'notifications.channel.add' : 'notifications.channel.edit', { name: type.name });
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={t(`notifications.channel.info.${type.id}`)} onClose={onClose} width={500}
          start={<Button busy={busy === 'test'} disabled={busy !== null} onClick={() => void test()}>{t('notifications.channel.test')}</Button>}
          footer={<><Button onClick={onClose}>{t('Annuler')}</Button><Button variant="primary" busy={busy === 'save'} type="submit" form="nd-notification-channel">{t('Enregistrer')}</Button></>}>
          <form id="nd-notification-channel" className="ndc-form" onSubmit={save}>
            <CalmeField label={t('settings.themes.name')} htmlFor="channel-name"><input id="channel-name" className="nd-input" value={name} maxLength={60} onChange={event => setName(event.target.value)} /></CalmeField>
            {type.fields.map(field => field.kind === 'toggle' ? (
              <CalmeRow key={field.id} label={t(field.label)} info={field.hint ? t(field.hint) : undefined}><Switch label={t(field.label)} checked={settings[field.id] === 'true'} onChange={on => setSettings(current => ({ ...current, [field.id]: on ? 'true' : '' }))} /></CalmeRow>
            ) : (
              <CalmeField key={field.id} label={t(field.label)} info={field.hint ? t(field.hint) : undefined} htmlFor={`channel-${field.id}`}>
                <input id={`channel-${field.id}`} className="nd-input" type={field.kind === 'secret' ? 'password' : 'text'} autoComplete={field.kind === 'secret' ? 'new-password' : 'off'} spellCheck={false}
                  value={(field.kind === 'secret' ? secrets : settings)[field.id] ?? ''} required={field.required && !(field.kind === 'secret' && channel.secrets[field.id])}
                  placeholder={field.kind === 'secret' && channel.secrets[field.id] ? t("Laisser vide pour garder l'actuel") : field.placeholder}
                  onChange={event => { const { value } = event.target; (field.kind === 'secret' ? setSecrets : setSettings)(current => ({ ...current, [field.id]: value })); }} />
              </CalmeField>
            ))}
            <CalmeField label={t('notifications.channel.from')}>
              <Segmented label={t('notifications.channel.from')} value={from} options={LEVELS.map(level => ({ value: level, label: t(`notifications.level.${level}`) }))} onChange={setFrom} />
            </CalmeField>
            {result && <div className={`ndc-test ${result.ok ? 'is-ok' : 'is-error'}`} role="status">{result.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}<span>{t(result.message, { count: 0, ...result.messageParameters })}</span></div>}
            {error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{t(error)}</p>}
          </form>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
