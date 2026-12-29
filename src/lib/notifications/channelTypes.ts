import { LEVELS, type NotificationLevel } from './rules';

/** Where notifications can be sent (browser-safe: the fields of each; sending is in `channels.ts`). */
export interface ChannelField { id: string; kind: 'text' | 'secret' | 'toggle'; label: string; hint?: string; placeholder?: string; required?: boolean }
export interface ChannelType { id: string; name: string; /** dashboard-icons path, or a lucide icon. */ logo: string; fields: readonly ChannelField[] }

const selfSigned: ChannelField = { id: 'allowSelfSigned', kind: 'toggle', label: 'integrations.allowSelfSigned', hint: 'integrations.allowSelfSignedHint' };
export const CHANNEL_TYPES = [
  { id: 'ntfy', name: 'ntfy', logo: 'svg/ntfy.svg', fields: [
    { id: 'url', kind: 'text', label: 'notifications.channel.server', placeholder: 'https://ntfy.sh', required: true },
    // Whoever knows the name of a public topic reads it.
    { id: 'topic', kind: 'secret', label: 'notifications.channel.topic', hint: 'notifications.channel.topicHint', required: true },
    { id: 'token', kind: 'secret', label: 'notifications.channel.tokenOptional' },
    selfSigned,
  ] },
  { id: 'gotify', name: 'Gotify', logo: 'svg/gotify.svg', fields: [
    { id: 'url', kind: 'text', label: 'notifications.channel.server', placeholder: 'https://gotify.example.com', required: true },
    { id: 'token', kind: 'secret', label: 'notifications.channel.appToken', hint: 'notifications.channel.appTokenHint', required: true },
    selfSigned,
  ] },
  { id: 'discord', name: 'Discord', logo: 'svg/discord.svg', fields: [
    { id: 'webhook', kind: 'secret', label: 'notifications.channel.webhook', hint: 'notifications.channel.discordHint', placeholder: 'https://discord.com/api/webhooks/…', required: true },
  ] },
  { id: 'telegram', name: 'Telegram', logo: 'svg/telegram.svg', fields: [
    { id: 'token', kind: 'secret', label: 'notifications.channel.botToken', hint: 'notifications.channel.botHint', required: true },
    { id: 'chat', kind: 'text', label: 'notifications.channel.chat', hint: 'notifications.channel.chatHint', placeholder: '123456789', required: true },
  ] },
  { id: 'webhook', name: 'Webhook', logo: 'lucide:Webhook', fields: [
    { id: 'webhook', kind: 'secret', label: 'notifications.channel.address', hint: 'notifications.channel.webhookHint', placeholder: 'https://…', required: true },
    { id: 'authorization', kind: 'secret', label: 'notifications.channel.authorization' },
    selfSigned,
  ] },
] as const satisfies readonly ChannelType[];
export type ChannelTypeId = (typeof CHANNEL_TYPES)[number]['id'];
export const channelType = (id: unknown): ChannelType | undefined => CHANNEL_TYPES.find(type => type.id === id);

export interface NotificationChannel {
  id: string;
  type: ChannelTypeId;
  name: string;
  enabled: boolean;
  /** The least serious level it is told about. */
  from: NotificationLevel;
  settings: Record<string, string>;
  /** Encrypted on disk; in the browser, only which ones are set. */
  secrets: Record<string, string>;
  last?: { at: number; ok: boolean; error?: string };
}

export const SECRET_KEPT = '********';
const ID = /^[a-z0-9-]{4,64}$/i;

/** A channel sent by the browser over the saved one: an empty or masked secret is kept, unless it would go to another address. */
export function readChannel(value: unknown, saved: NotificationChannel | undefined): { channel: NotificationChannel } | { error: string } {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const type = channelType(raw.type);
  if (!type || typeof raw.id !== 'string' || !ID.test(raw.id) || (saved && saved.type !== type.id)) return { error: 'widgets.error.invalidRequest' };
  const given = (raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) as Record<string, unknown>;
  const secretsGiven = (raw.secrets && typeof raw.secrets === 'object' ? raw.secrets : {}) as Record<string, unknown>;
  const settings: Record<string, string> = {}, secrets: Record<string, string> = {};
  for (const field of type.fields) {
    if (field.kind === 'secret') continue;
    const text = given[field.id] === undefined ? saved?.settings[field.id] ?? '' : given[field.id];
    if (typeof text !== 'string' || text.length > 2048) return { error: 'widgets.error.invalidRequest' };
    if (text.trim()) settings[field.id] = text.trim();
  }
  const moved = !!saved && (settings.url ?? '') !== (saved.settings.url ?? '');
  for (const field of type.fields) {
    if (field.kind !== 'secret') continue;
    const text = secretsGiven[field.id];
    if (text !== undefined && (typeof text !== 'string' || text.length > 4096)) return { error: 'widgets.error.invalidRequest' };
    const fresh = typeof text === 'string' && text !== SECRET_KEPT ? text.trim() : '';
    const kept = saved?.secrets[field.id];
    if (!fresh && kept && moved) return { error: 'integrations.secretRequired' };
    if (fresh || kept) secrets[field.id] = fresh || kept!;
  }
  for (const field of type.fields) if (field.required && !(field.kind === 'secret' ? secrets : settings)[field.id]) return { error: 'notifications.channel.missing' };
  for (const address of [settings.url, secrets.webhook]) if (address !== undefined && !isAddress(address)) return { error: 'integrations.error.invalidUrl' };
  if (type.id === 'discord' && !/^https:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+/.test(secrets.webhook)) return { error: 'notifications.channel.notDiscord' };
  if (type.id === 'telegram' && !/^\d+:[\w-]{20,}$/.test(secrets.token)) return { error: 'notifications.channel.notBot' };
  return { channel: {
    id: raw.id, type: type.id as ChannelTypeId, settings, secrets,
    name: (typeof raw.name === 'string' ? raw.name.trim().slice(0, 60) : '') || type.name,
    enabled: raw.enabled !== false,
    from: LEVELS.includes(raw.from as NotificationLevel) ? raw.from as NotificationLevel : 'warning',
  } };
}
function isAddress(value: string): boolean {
  try { const url = new URL(value); return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password; } catch { return false; }
}

/** What the browser gets: never a secret, only that there is one. */
export const publicChannel = (channel: NotificationChannel): NotificationChannel => ({ ...channel, secrets: Object.fromEntries(Object.keys(channel.secrets).map(id => [id, SECRET_KEPT])) });
