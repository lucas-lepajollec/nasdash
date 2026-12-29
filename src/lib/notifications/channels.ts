import { BCP47, interpolate, messages, type UiLanguage } from '@/i18n/messages';
import type { IntegrationInstance } from '@/lib/types';
import { assertStatus, serviceBytes, ServiceError } from '@/lib/widgetData/services';
import type { NotificationChannel } from './channelTypes';
import { eventDetail, eventOver, eventTitle, isQuiet, lasted, levelRank, type NotificationEvent, type NotificationLevel, type NotificationSettings } from './rules';

/**
 * Sends to the services the administrator connected, checked against their
 * documentation (2026-12-24): ntfy (JSON publishing: `POST <server>` with
 * `topic`, `title`, `message`, `priority` 1–5, `tags`), Gotify (`POST /message`,
 * application token in `X-Gotify-Key`, priority 0–10), Discord (webhook with
 * one embed), Telegram (`/bot<token>/sendMessage`), and a plain JSON webhook
 * whose `text` also suits Slack and Mattermost. Requests are bounded in time
 * and size and never follow a redirect (`serviceBytes`).
 */
export interface Outgoing { title: string; body: string; level: NotificationLevel; over: boolean; events: NotificationEvent[]; at: number }

const PRIORITY: Record<NotificationLevel, { ntfy: number; gotify: number; color: number; tag: string }> = {
  info: { ntfy: 3, gotify: 3, color: 0x5fa8e6, tag: 'information_source' },
  warning: { ntfy: 4, gotify: 5, color: 0xe6b450, tag: 'warning' },
  critical: { ntfy: 5, gotify: 8, color: 0xe06c6c, tag: 'rotating_light' },
};

export interface Request { url: string; json: unknown; headers?: Record<string, string> }
/** What is posted where, for one channel. */
export function requestOf(channel: NotificationChannel, message: Outgoing): Request {
  const { settings, secrets } = channel, look = PRIORITY[message.level], server = (settings.url ?? '').replace(/\/+$/, '');
  switch (channel.type) {
    case 'ntfy': return {
      url: `${server}/`, headers: secrets.token ? { Authorization: `Bearer ${secrets.token}` } : undefined,
      json: { topic: secrets.topic, title: message.title, message: message.body || message.title, priority: message.over ? 2 : look.ntfy, tags: [message.over ? 'white_check_mark' : look.tag] },
    };
    case 'gotify': return { url: `${server}/message`, headers: { 'X-Gotify-Key': secrets.token }, json: { title: message.title, message: message.body || message.title, priority: message.over ? 2 : look.gotify } };
    case 'discord': return { url: secrets.webhook, json: { username: 'NasDash', allowed_mentions: { parse: [] }, embeds: [{ title: message.title.slice(0, 250), description: message.body.slice(0, 4000), color: message.over ? 0x67c587 : look.color, timestamp: new Date(message.at).toISOString() }] } };
    case 'telegram': return { url: `https://api.telegram.org/bot${secrets.token}/sendMessage`, json: { chat_id: settings.chat, text: [message.title, message.body].filter(Boolean).join('\n').slice(0, 4000), disable_web_page_preview: true } };
    case 'webhook': return {
      url: secrets.webhook, headers: secrets.authorization ? { Authorization: secrets.authorization } : undefined,
      json: { app: 'NasDash', text: [message.title, message.body].filter(Boolean).join('\n'), title: message.title, body: message.body, level: message.level, over: message.over, at: message.at,
        events: message.events.map(({ id, rule, level, name, value, at, endedAt }) => ({ id, rule, level, name, value, at, endedAt })) },
    };
  }
}

export async function send(channel: NotificationChannel, message: Outgoing): Promise<void> {
  const { url, json, headers } = requestOf(channel, message);
  // The exact address, as for a custom API: a webhook may carry a query.
  const target: IntegrationInstance = { id: channel.id, type: 'customapi', name: channel.name, settings: { url, ...(channel.settings.allowSelfSigned === 'true' ? { allowSelfSigned: 'true' } : {}) } };
  const answer = await serviceBytes(target, '', { method: 'POST', json, headers }, 256 * 1024);
  assertStatus(answer.status);
}

const translator = (language: UiLanguage) => (key: string, variables?: Record<string, string | number>) => interpolate(messages[language][key] ?? messages.en[key] ?? key, variables);

/** More than this at once is one outage, not that many: told in a single message. */
const TOGETHER = 3;
export function compose(events: readonly NotificationEvent[], over: boolean, language: UiLanguage, now: number): Outgoing[] {
  const t = translator(language), locale = BCP47[language];
  const title = (event: NotificationEvent) => (over ? eventOver(event, t) : eventTitle(event, t));
  const body = (event: NotificationEvent) => (over ? t('notifications.lasted', { time: lasted(event, now, locale) }) : eventDetail(event, t));
  if (events.length <= TOGETHER) return events.map(event => ({ title: title(event), body: body(event), level: event.level, over, events: [event], at: over ? event.endedAt ?? now : event.at }));
  const level = events.reduce<NotificationLevel>((worst, event) => (levelRank(event.level) > levelRank(worst) ? event.level : worst), 'info');
  const shown = events.slice(0, 12);
  return [{ title: t(over ? 'notifications.manyOver' : 'notifications.many', { count: events.length }), body: [...shown.map(event => `• ${title(event)}`), ...(events.length > shown.length ? [t('notifications.andMore', { count: events.length - shown.length })] : [])].join('\n'), level, over, events: [...events], at: now }];
}

/** Which of these events a channel is told about. In quiet hours, only what is critical. */
export function wantedBy(channel: NotificationChannel, events: readonly NotificationEvent[], settings: NotificationSettings, now: number): NotificationEvent[] {
  if (!channel.enabled) return [];
  const least = isQuiet(settings.quiet, now) ? 'critical' : channel.from;
  return events.filter(event => levelRank(event.level) >= Math.max(levelRank(least), levelRank(channel.from)));
}

export const failureKey = (error: unknown) => (error instanceof ServiceError ? error.key : 'widgets.error.network');
