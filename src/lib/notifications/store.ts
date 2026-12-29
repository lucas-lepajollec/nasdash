import fs from 'node:fs';
import { safeWriteFileSync } from '@/lib/config';
import { decrypt, encrypt } from '@/lib/crypto';
import { getDataPath } from '@/lib/dataDirectory';
import { isDemoMode } from '@/lib/demoMode';
import { channelType, type NotificationChannel } from './channelTypes';
import { emptyState, forgetSuspicions, type NotificationState } from './engine';
import { DEFAULT_SETTINGS, isRule, LEVELS, levelRank, readSettings, type NotificationEvent, type NotificationSettings } from './rules';

/**
 * Two files of the data directory: `notifications.json`, what the
 * administrator chose (secrets encrypted like the connections'), and
 * `notifications-log.json`, what happened. A file that cannot be read is set
 * aside, never overwritten.
 */
const SETTINGS_FILE = getDataPath('notifications.json');
const LOG_FILE = getDataPath('notifications-log.json');

interface Choices { settings: NotificationSettings; channels: NotificationChannel[] }
interface Log extends NotificationState { /** Per user: everything up to then has been seen. */ seen: Record<string, number> }
const memory = globalThis as typeof globalThis & { __nasdashNotifications?: { choices?: Choices; log?: Log } };
const cache = (memory.__nasdashNotifications ??= {});

function read(file: string): Record<string, unknown> | undefined {
  if (isDemoMode() || !fs.existsSync(file)) return undefined;
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    throw new Error('not an object');
  } catch (error) {
    const aside = `${file}.unreadable-${Date.now()}`;
    console.error(`[NASDASH] ${file} cannot be read; it was set aside as ${aside}.`, error instanceof Error ? error.message : error);
    try { fs.renameSync(file, aside); } catch { /* Read-only directory: nothing is written over it either. */ }
    return undefined;
  }
}
function write(file: string, value: unknown) {
  if (isDemoMode()) return;
  safeWriteFileSync(file, JSON.stringify(value, null, 2), { mode: 0o600 });
}

function savedChannel(value: unknown): NotificationChannel[] {
  const raw = (value && typeof value === 'object' ? value : {}) as Partial<NotificationChannel>;
  if (typeof raw.id !== 'string' || !channelType(raw.type)) return [];
  const texts = (item: unknown) => Object.fromEntries(Object.entries((item && typeof item === 'object' ? item : {}) as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  return [{
    id: raw.id, type: raw.type!, name: String(raw.name ?? raw.type), enabled: raw.enabled !== false, from: LEVELS.includes(raw.from!) ? raw.from! : 'warning',
    settings: texts(raw.settings), secrets: Object.fromEntries(Object.entries(texts(raw.secrets)).map(([id, secret]) => [id, decrypt(secret)])),
    ...(raw.last ? { last: raw.last } : {}),
  }];
}

export function readChoices(): Choices {
  if (cache.choices) return cache.choices;
  const raw = read(SETTINGS_FILE);
  return cache.choices = { settings: raw ? readSettings(raw.settings) : structuredClone(DEFAULT_SETTINGS), channels: Array.isArray(raw?.channels) ? raw.channels.flatMap(savedChannel) : [] };
}
export function writeChoices(next: Choices) {
  write(SETTINGS_FILE, { version: 1, settings: next.settings, channels: next.channels.map(channel => ({ ...channel, secrets: Object.fromEntries(Object.entries(channel.secrets).map(([id, secret]) => [id, encrypt(secret)])) })) });
  cache.choices = next;
}

const validEvent = (value: unknown): value is NotificationEvent => {
  const event = value as NotificationEvent | null;
  return !!event && typeof event === 'object' && typeof event.id === 'string' && typeof event.key === 'string' && isRule(event.rule) && typeof event.name === 'string' && Number.isFinite(event.at) && LEVELS.includes(event.level);
};
export function readLog(): Log {
  if (cache.log) return cache.log;
  const raw = read(LOG_FILE);
  const log: Log = { ...emptyState(), seen: {} };
  if (raw) {
    if (Array.isArray(raw.events)) log.events = raw.events.filter(validEvent);
    if (raw.watched && typeof raw.watched === 'object') log.watched = raw.watched as Log['watched'];
    if (Array.isArray(raw.primed)) log.primed = raw.primed.filter(isRule);
    if (raw.ran && typeof raw.ran === 'object') log.ran = Object.fromEntries(Object.entries(raw.ran).filter((entry): entry is [string, string[]] => Array.isArray(entry[1])));
    if (raw.seen && typeof raw.seen === 'object') log.seen = raw.seen as Log['seen'];
    forgetSuspicions(log);
  }
  return cache.log = log;
}
export function writeLog() {
  if (!cache.log) return;
  try { write(LOG_FILE, { version: 1, ...cache.log }); }
  catch (error) { console.warn('Notifications could not be saved:', error instanceof Error ? error.message : error); }
}

/** What the bell shows: the open problems first, the most serious first; then what is over, newest first. */
export function eventsFor(user: string): { events: NotificationEvent[]; unread: number; open: number; seenAt: number } {
  const log = readLog(), seenAt = log.seen[user] ?? 0;
  const isOpen = (event: NotificationEvent) => !event.once && !event.endedAt;
  const open = log.events.filter(isOpen).sort((a, b) => levelRank(b.level) - levelRank(a.level) || b.at - a.at);
  return { events: [...open, ...log.events.filter(event => !isOpen(event))].slice(0, 100), unread: log.events.filter(event => event.at > seenAt).length, open: open.length, seenAt };
}
export function markSeen(user: string, now = Date.now()) { readLog().seen[user] = now; writeLog(); }
/** Clears what is over; an open problem stays until it ends. */
export function clearEnded() { const log = readLog(); log.events = log.events.filter(event => !event.once && !event.endedAt); writeLog(); }

/** Test helper. */
export function resetNotificationCache() { delete cache.choices; delete cache.log; }
