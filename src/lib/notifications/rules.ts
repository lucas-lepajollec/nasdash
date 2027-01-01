/**
 * Notifications, the part the browser and the server share: what can be told
 * (`RULES`), an event, the settings and how they are read from untrusted data.
 * The server watches (`watch.ts`), decides (`engine.ts`), keeps (`store.ts`)
 * and sends (`channels.ts`).
 */
export const LEVELS = ['info', 'warning', 'critical'] as const;
export type NotificationLevel = (typeof LEVELS)[number];
export const levelRank = (level: NotificationLevel) => LEVELS.indexOf(level);

export interface RuleParameter { id: 'minutes' | 'percent' | 'degrees' | 'days'; choices: readonly number[]; default: number }
export interface NotificationRule {
  id: string;
  /** What it watches: also where it stands in the settings. */
  group: (typeof RULE_GROUPS)[number];
  level: NotificationLevel;
  /** On from the start. */
  on: boolean;
  parameters: readonly RuleParameter[];
}
const minutes = (value: number): RuleParameter => ({ id: 'minutes', choices: [1, 2, 3, 5, 10, 15, 30, 60], default: value });
const percent = (value: number): RuleParameter => ({ id: 'percent', choices: [70, 80, 85, 90, 95, 98], default: value });
const days = (value: number): RuleParameter => ({ id: 'days', choices: [1, 2, 3, 7, 14, 30], default: value });

export const RULE_GROUPS = ['machines', 'services', 'docker', 'proxmox', 'network', 'media', 'power', 'backups', 'ai'] as const;

/** Adding one: a line here, its reading in `watch.ts`, what brings it in `src/lib/reach.ts`, its texts (`notifications.rule.<id>`, `.event.<id>`, `.over.<id>`, `.short.<id>`). */
export const RULES = [
  { id: 'machine-offline', group: 'machines', level: 'critical', on: true, parameters: [minutes(3)] },
  { id: 'machine-disk', group: 'machines', level: 'warning', on: true, parameters: [percent(90)] },
  { id: 'machine-temperature', group: 'machines', level: 'warning', on: true, parameters: [{ id: 'degrees', choices: [60, 70, 75, 80, 85, 90, 95], default: 85 }, minutes(5)] },
  { id: 'machine-memory', group: 'machines', level: 'warning', on: false, parameters: [percent(95), minutes(10)] },
  { id: 'machine-cpu', group: 'machines', level: 'warning', on: false, parameters: [percent(95), minutes(15)] },
  { id: 'service-down', group: 'services', level: 'critical', on: true, parameters: [minutes(3)] },
  { id: 'certificate-ending', group: 'services', level: 'warning', on: true, parameters: [days(14)] },
  { id: 'docker-down', group: 'docker', level: 'critical', on: true, parameters: [minutes(3)] },
  { id: 'container-stopped', group: 'docker', level: 'warning', on: true, parameters: [minutes(2)] },
  { id: 'container-unhealthy', group: 'docker', level: 'warning', on: true, parameters: [minutes(3)] },
  { id: 'container-update', group: 'docker', level: 'info', on: false, parameters: [] },
  { id: 'proxmox-node', group: 'proxmox', level: 'critical', on: true, parameters: [minutes(3)] },
  { id: 'proxmox-guest', group: 'proxmox', level: 'warning', on: true, parameters: [minutes(3)] },
  { id: 'proxmox-storage', group: 'proxmox', level: 'warning', on: true, parameters: [percent(90)] },
  { id: 'proxmox-disk', group: 'proxmox', level: 'critical', on: true, parameters: [] },
  { id: 'proxmox-update', group: 'proxmox', level: 'info', on: false, parameters: [] },
  { id: 'vpn-down', group: 'network', level: 'critical', on: true, parameters: [minutes(3)] },
  { id: 'dns-off', group: 'network', level: 'warning', on: true, parameters: [minutes(60)] },
  // Off from the start: what Uptime Kuma watches is often on the dashboard too, where `service-down` tells it.
  { id: 'monitor-down', group: 'network', level: 'warning', on: false, parameters: [minutes(3)] },
  { id: 'media-app', group: 'media', level: 'warning', on: true, parameters: [minutes(30)] },
  { id: 'download-failed', group: 'media', level: 'warning', on: true, parameters: [minutes(10)] },
  { id: 'indexer-down', group: 'media', level: 'info', on: false, parameters: [minutes(60)] },
  { id: 'request-waiting', group: 'media', level: 'info', on: false, parameters: [] },
  { id: 'game-down', group: 'media', level: 'warning', on: false, parameters: [minutes(5)] },
  { id: 'power-battery', group: 'power', level: 'critical', on: true, parameters: [] },
  { id: 'power-low', group: 'power', level: 'critical', on: true, parameters: [] },
  { id: 'power-replace', group: 'power', level: 'warning', on: true, parameters: [] },
  { id: 'proxmox-failed', group: 'backups', level: 'warning', on: true, parameters: [] },
  { id: 'proxmox-late', group: 'backups', level: 'warning', on: true, parameters: [days(3)] },
  { id: 'sync-failed', group: 'backups', level: 'warning', on: true, parameters: [minutes(30)] },
  { id: 'nasdash-backup', group: 'backups', level: 'warning', on: true, parameters: [] },
  { id: 'ai-request', group: 'ai', level: 'warning', on: true, parameters: [] },
] as const satisfies readonly NotificationRule[];
export type RuleId = (typeof RULES)[number]['id'];
export const isRule = (value: unknown): value is RuleId => RULES.some(rule => rule.id === value);
export const ruleOf = (id: RuleId): NotificationRule => RULES.find(rule => rule.id === id)!;

export interface NotificationEvent {
  id: string;
  /** What it is about, the same each time it comes back: `machine-offline:<device id>`. */
  key: string;
  rule: RuleId;
  level: NotificationLevel;
  /** The machine, service, container… */
  name: string;
  /** Its part (a disk, a version) or the source's own words. */
  detail?: string;
  /** What `detail` needs when it is one of NasDash's messages. */
  parameters?: Record<string, string | number>;
  value?: number;
  /** When it was told. */
  at: number;
  /** Since when it was wrong, a little before. */
  since?: number;
  /** When it ended; an event that has no end (a failed backup) never does. */
  endedAt?: number;
  /** It happens once and is over at once. */
  once?: boolean;
  /** How many times it came back shortly after ending. */
  again?: number;
}

export interface RuleSettings { enabled?: boolean; level?: NotificationLevel; minutes?: number; percent?: number; degrees?: number; days?: number }
export interface QuietHours { enabled: boolean; from: string; to: string; timeZone: string }
export interface MutedSubject { key: string; rule: RuleId; name: string }
export interface NotificationSettings {
  enabled: boolean;
  /** Also tell the channels when a problem is over. */
  tellEnd: boolean;
  rules: Partial<Record<RuleId, RuleSettings>>;
  quiet: QuietHours;
  muted: MutedSubject[];
}
export const DEFAULT_SETTINGS: NotificationSettings = { enabled: true, tellEnd: true, rules: {}, quiet: { enabled: false, from: '22:00', to: '07:00', timeZone: 'UTC' }, muted: [] };

/** A rule as it applies: its own values, or the defaults. */
export function effectiveRule(settings: NotificationSettings, id: RuleId): Required<Pick<RuleSettings, 'enabled' | 'level'>> & Record<RuleParameter['id'], number> {
  const rule = ruleOf(id), own = settings.rules[id] ?? {};
  const value = (name: RuleParameter['id']) => own[name] ?? rule.parameters.find(parameter => parameter.id === name)?.default ?? 0;
  return { enabled: settings.enabled && (own.enabled ?? rule.on), level: own.level ?? rule.level, minutes: value('minutes'), percent: value('percent'), degrees: value('degrees'), days: value('days') };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const KEY = /^[a-z-]{3,40}:[^\u0000-\u001f]{1,300}$/;
export const isEventKey = (value: unknown): value is string => typeof value === 'string' && KEY.test(value);
function timeZone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 60) return 'UTC';
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return value; } catch { return 'UTC'; }
}

/** Settings out of untrusted data: unknown parts are dropped, values kept to the choices offered. */
export function readSettings(value: unknown): NotificationSettings {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const rules: NotificationSettings['rules'] = {};
  for (const [id, own] of Object.entries((raw.rules && typeof raw.rules === 'object' ? raw.rules : {}) as Record<string, Record<string, unknown> | null>)) {
    if (!isRule(id) || !own || typeof own !== 'object') continue;
    const kept: RuleSettings = {};
    if (typeof own.enabled === 'boolean') kept.enabled = own.enabled;
    if (LEVELS.includes(own.level as NotificationLevel)) kept.level = own.level as NotificationLevel;
    for (const parameter of ruleOf(id).parameters) if (parameter.choices.includes(own[parameter.id] as number)) kept[parameter.id] = own[parameter.id] as number;
    if (Object.keys(kept).length) rules[id] = kept;
  }
  const quiet = (raw.quiet && typeof raw.quiet === 'object' ? raw.quiet : {}) as Record<string, unknown>;
  const time = (item: unknown, fallback: string) => (typeof item === 'string' && TIME.test(item) ? item : fallback);
  return {
    enabled: raw.enabled !== false, tellEnd: raw.tellEnd !== false, rules,
    quiet: { enabled: quiet.enabled === true, from: time(quiet.from, DEFAULT_SETTINGS.quiet.from), to: time(quiet.to, DEFAULT_SETTINGS.quiet.to), timeZone: timeZone(quiet.timeZone) },
    muted: (Array.isArray(raw.muted) ? raw.muted : []).flatMap((item: unknown): MutedSubject[] => {
      const { key, rule, name } = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return isEventKey(key) && isRule(rule) && key.startsWith(`${rule}:`) ? [{ key, rule, name: typeof name === 'string' ? name.slice(0, 80) : '' }] : [];
    }).slice(0, 100),
  };
}

/** Between the two times of the day, over midnight too, where the administrator lives. */
export function isQuiet({ enabled, from, to, timeZone: zone }: QuietHours, now: number): boolean {
  if (!enabled || from === to) return false;
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(now);
  return from < to ? parts >= from && parts < to : parts >= from || parts < to;
}

type Translate = (key: string, variables?: Record<string, string | number>) => string;
/** An event in words: what happened, to what. */
export const eventTitle = (event: NotificationEvent, t: Translate) => t(`notifications.event.${event.rule}`, { name: event.name, value: event.value ?? '' });
export const eventOver = (event: NotificationEvent, t: Translate) => t(`notifications.over.${event.rule}`, { name: event.name });
/** The detail is the source's own words, or one of NasDash's messages. */
export const eventDetail = (event: NotificationEvent, t: Translate) => (event.detail ? t(event.detail, { count: event.value ?? 0, ...event.parameters }) : '');

/** How long it lasted, or has lasted: `12 min`, `3 h`. */
export function lasted(event: NotificationEvent, now: number, locale: string): string {
  const minutesLong = Math.max(1, Math.round(((event.endedAt ?? now) - (event.since ?? event.at)) / 60_000));
  const [value, unit] = minutesLong < 60 ? [minutesLong, 'minute'] : minutesLong < 1440 ? [Math.round(minutesLong / 60), 'hour'] : [Math.round(minutesLong / 1440), 'day'];
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(value);
}
