'use client';

import React, { useRef, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { Pencil, Trash2 } from 'lucide-react';
import { ChannelDialog } from '@/components/notifications/ChannelDialog';
import { setBrowserNotifications, useBrowserNotifications } from '@/components/notifications/useNotifications';
import { IntegrationLogo } from '@/components/integrations/IntegrationLogo';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import { Button, IconButton } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checks';
import { Chip, Chips } from '@/components/ui/Choices';
import { WidgetState } from '@/components/ui/WidgetState';
import { useConfig } from '@/hooks/useConfig';
import { connectedTo, rulesInUse } from '@/lib/inUse';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useI18n } from '@/i18n/I18nProvider';
import { createLocalId } from '@/lib/pages/operations';
import { CHANNEL_TYPES, type NotificationChannel } from '@/lib/notifications/channelTypes';
import { effectiveRule, LEVELS, RULE_GROUPS, RULES, type NotificationRule, type NotificationSettings, type RuleId, type RuleSettings } from '@/lib/notifications/rules';
import CustomSelect from '../../../shared/CustomSelect';
import ConfirmModal from '../../ConfirmModal';
import { CalmeHeading, CalmeRow } from '../shared/CalmeControls';

interface Choices { demo?: boolean; settings: NotificationSettings; channels: NotificationChannel[] }
const URL = '/api/notifications/settings';
const HOURS = Array.from({ length: 48 }, (_, index) => `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`);

/** What NasDash watches, where it says so, and when it keeps quiet. Every change is saved at once. */
export function NotificationsTab() {
  const { t } = useI18n();
  const ago = useRelativeTime();
  const { mutate: refresh } = useSWRConfig();
  const { data, mutate } = useSWR<Choices>(URL, async (url: string) => { const response = await fetch(url); if (!response.ok) throw new Error(String(response.status)); return await response.json() as Choices; }, { revalidateOnFocus: false });
  const [editing, setEditing] = useState<{ channel: NotificationChannel; isNew: boolean } | null>(null);
  const [removing, setRemoving] = useState<NotificationChannel | null>(null);
  const browser = useBrowserNotifications();
  const { config } = useConfig();
  const { openIntegrations } = useOpenSettings();
  /** One save at a time, in order; how many were asked for. */
  const saves = useRef<Promise<unknown>>(Promise.resolve()), asked = useRef(0);
  if (!data) return <div className="ndc-set-page"><div className="ndc-empty"><span className="nd-spinner" aria-hidden="true" /></div></div>;
  const { settings, channels, demo } = data;
  // What nothing connected here can set off waits out of sight (`src/lib/inUse.ts`).
  const inUse = rulesInUse(connectedTo(config)), watchable = (RULES as readonly NotificationRule[]).filter(rule => inUse.has(rule.id as RuleId));

  /** Null when saved, otherwise the message to show. */
  const put = async (body: Record<string, unknown>): Promise<string | null> => {
    const turn = ++asked.current;
    const sent = saves.current.then(() => fetch(URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null));
    saves.current = sent;
    const response = await sent;
    const answer = await response?.json().catch(() => null) as Choices & { error?: string } | null;
    // Something was changed again meanwhile: what is on screen is newer than this answer.
    const last = turn === asked.current;
    if (!response?.ok || !answer) { if (last) void mutate(); return answer?.error ?? 'widgets.error.network'; }
    if (last) await mutate(answer, { revalidate: false });
    void refresh('/api/notifications');
    return null;
  };
  const change = (patch: Partial<NotificationSettings>) => {
    const next = { ...settings, ...patch };
    void mutate({ ...data, settings: next }, { revalidate: false });
    void put({ settings: next });
  };
  const changeChannel = (next: NotificationChannel) => {
    void mutate({ ...data, channels: channels.map(channel => (channel.id === next.id ? next : channel)) }, { revalidate: false });
    void put({ channel: next });
  };
  const changeRule = (id: RuleId, patch: RuleSettings) => change({ rules: { ...settings.rules, [id]: { ...settings.rules[id], ...patch } } });

  return (
    <div className="ndc-set-page">
      <section className="ndc-set-block">
        {demo && <p className="ndc-dialog-hint">{t('notifications.demoHint')}</p>}
        <CalmeRow label={t('notifications.settings.enabled')} info={t('notifications.settings.enabledHint')}>
          <Switch label={t('notifications.settings.enabled')} checked={settings.enabled} onChange={enabled => change({ enabled })} />
        </CalmeRow>
      </section>

      {settings.enabled && <>
        <section className="ndc-set-block">
          <CalmeHeading info={t('notifications.settings.sendHint')}>{t('notifications.settings.send')}</CalmeHeading>
          {channels.length > 0 ? (
            <div className="ndc-int-rows">
              {channels.map(channel => (
                <div key={channel.id} className={`ndc-int-row ${channel.enabled ? '' : 'is-off'}`}>
                  <IntegrationLogo id={channel.type} size={30} />
                  <span className="ndc-int-row-text">
                    <span className="ndc-int-row-name">{channel.name}</span>
                    <span className="ndc-int-row-details">{[t(`notifications.level.${channel.from}`), channel.last ? t(channel.last.ok ? 'notifications.channel.lastOk' : 'notifications.channel.lastFailed', { when: ago(channel.last.at) }) : t('notifications.channel.neverSent')].join(' · ')}</span>
                    {channel.last && !channel.last.ok && channel.last.error && <span className="ndc-int-row-error">{t(channel.last.error, { status: '' })}</span>}
                  </span>
                  <span className="ndc-int-row-actions">
                    <IconButton label={t('notifications.channel.edit', { name: channel.name })} size="m" onClick={() => setEditing({ channel, isNew: false })}><Pencil /></IconButton>
                    <IconButton label={t('notifications.channel.remove', { name: channel.name })} title={t('Supprimer')} size="m" tone="danger" onClick={() => setRemoving(channel)}><Trash2 /></IconButton>
                  </span>
                  <Switch label={t('notifications.channel.on', { name: channel.name })} checked={channel.enabled} onChange={enabled => changeChannel({ ...channel, enabled })} />
                </div>
              ))}
            </div>
          ) : <div className="ndc-int-empty">{t('notifications.settings.noChannel')}</div>}
          <div className="ndc-int-add-label ndc-notif-add">{t('integrations.addLabel')}</div>
          <div className="ndc-int-tiles">
            {CHANNEL_TYPES.map(type => (
              <button key={type.id} type="button" className="ndc-int-tile" onClick={() => setEditing({ isNew: true, channel: { id: createLocalId('channel'), type: type.id, name: type.name, enabled: true, from: 'warning', settings: type.id === 'ntfy' ? { url: 'https://ntfy.sh' } : {}, secrets: {} } })}>
                <IntegrationLogo id={type.id} size={34} />
                <span className="ndc-int-tile-text"><span className="ndc-int-tile-name">{type.name}</span><span className="ndc-int-tile-desc">{t(`notifications.channel.info.${type.id}`)}</span></span>
              </button>
            ))}
          </div>
        </section>

        <section className="ndc-set-block">
          <CalmeRow label={t('notifications.settings.tellEnd')}><Switch label={t('notifications.settings.tellEnd')} checked={settings.tellEnd} onChange={tellEnd => change({ tellEnd })} /></CalmeRow>
          <CalmeRow label={t('notifications.settings.quiet')} info={t('notifications.settings.quietHint')}>
            {settings.quiet.enabled && (
              <span className="ndc-notif-quiet">
                <span>{t('notifications.settings.from')}</span><Hour label={t('notifications.settings.from')} value={settings.quiet.from} onChange={from => change({ quiet: { ...settings.quiet, from, timeZone: zone() } })} />
                <span>{t('notifications.settings.to')}</span><Hour label={t('notifications.settings.to')} value={settings.quiet.to} onChange={to => change({ quiet: { ...settings.quiet, to, timeZone: zone() } })} />
              </span>
            )}
            <Switch label={t('notifications.settings.quiet')} checked={settings.quiet.enabled} onChange={enabled => change({ quiet: { ...settings.quiet, enabled, timeZone: zone() } })} />
          </CalmeRow>
          <CalmeRow label={t('notifications.settings.browser')} info={t('notifications.settings.browserHint')} value={browser === 'unavailable' ? t('notifications.settings.browserUnavailable') : browser === 'refused' ? t('notifications.settings.browserRefused') : undefined}>
            <Switch label={t('notifications.settings.browser')} checked={browser === 'on'} disabled={browser === 'unavailable' || browser === 'refused'} onChange={on => void setBrowserNotifications(on)} />
          </CalmeRow>
        </section>

        <section className="ndc-set-block">
          <CalmeHeading info={t('notifications.settings.watchHint')}>{t('notifications.settings.watch')}</CalmeHeading>
          {RULE_GROUPS.filter(group => watchable.some(rule => rule.group === group)).map(group => (
            <div key={group} className="ndc-notif-group">
              <h4 className="nd-type-label">{t(`notifications.group.${group}`)}</h4>
              {watchable.filter(rule => rule.group === group).map(rule => <RuleRow key={rule.id} rule={rule} settings={settings} onChange={patch => changeRule(rule.id as RuleId, patch)} />)}
            </div>
          ))}
          {watchable.length < RULES.length && (
            <WidgetState title={t('notifications.settings.more', { count: RULES.length - watchable.length })} text={t('notifications.settings.moreHint')}><Button size="s" onClick={() => openIntegrations()}>{t('integrations.openPage')}</Button></WidgetState>
          )}
        </section>

        {settings.muted.length > 0 && (
          <section className="ndc-set-block">
            <CalmeHeading>{t('notifications.settings.muted')}</CalmeHeading>
            <Chips label={t('notifications.settings.muted')}>
              {settings.muted.map(item => <Chip key={item.key} title={t(`notifications.rule.${item.rule}`)} onRemove={() => change({ muted: settings.muted.filter(other => other.key !== item.key) })} removeLabel={t('notifications.settings.unmute', { name: item.name })}>{item.name}</Chip>)}
            </Chips>
          </section>
        )}
      </>}

      {editing && <ChannelDialog key={editing.channel.id} channel={editing.channel} isNew={editing.isNew} onClose={() => setEditing(null)} onSave={channel => put({ channel })} />}
      <ConfirmModal isOpen={!!removing} onClose={() => setRemoving(null)} onConfirm={async () => { if (removing) await put({ removeChannel: removing.id }); setRemoving(null); }} title={removing ? t('notifications.channel.remove', { name: removing.name }) : ''} description={t('notifications.channel.removeText')} />
    </div>
  );
}

/** Where the administrator lives: the server is often on universal time. */
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

function Hour({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <span style={{ width: 92 }}><CustomSelect ariaLabel={label} value={value} options={HOURS.map(hour => ({ value: hour, label: hour }))} onChange={onChange} /></span>;
}

/** One thing watched: its name, past what and for how long, how serious it is, on or off. */
function RuleRow({ rule, settings, onChange }: { rule: NotificationRule; settings: NotificationSettings; onChange: (patch: RuleSettings) => void }) {
  const { t } = useI18n();
  const own = effectiveRule(settings, rule.id as RuleId), name = t(`notifications.rule.${rule.id}`);
  return (
    <CalmeRow label={name} className={`ndc-notif-rule ${own.enabled ? '' : 'is-off'}`}>
      {own.enabled && rule.parameters.map(parameter => (
        <span key={parameter.id} className="ndc-notif-param">
          <CustomSelect ariaLabel={[name, t(`notifications.param.${parameter.id}`)].join(' · ')} value={String(own[parameter.id])} options={parameter.choices.map(choice => ({ value: String(choice), label: t(`notifications.value.${parameter.id}`, { count: choice }) }))} onChange={value => onChange({ [parameter.id]: Number(value) })} />
        </span>
      ))}
      {own.enabled && <span className="ndc-notif-level"><CustomSelect ariaLabel={[name, t('notifications.level')].join(' · ')} value={own.level} options={LEVELS.map(level => ({ value: level, label: t(`notifications.level.${level}`) }))} onChange={level => onChange({ level: level as RuleSettings['level'] })} /></span>}
      <Switch label={name} checked={own.enabled} onChange={enabled => onChange({ enabled })} />
    </CalmeRow>
  );
}
