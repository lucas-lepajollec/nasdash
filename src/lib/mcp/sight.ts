import { ADDRESS } from '@/lib/addresses';
import type { McpPrivate } from './areas';

/**
 * What an AI sees of an answer. Each reading lists its fields: those anyone may
 * see (`plain`), those of a private kind, and those left out (`drop`: covers,
 * drawings, what only the interface needs). A field that is not listed is not
 * given, so that a new one stays hidden until someone decides
 * (`readings.test.ts` refuses a field of the demo nobody classified).
 *
 * Names are separated by spaces; `parent.name` wins over `name`.
 */
export interface Sight { plain: string; addresses?: string; people?: string; drop?: string }

const HIDDEN = '[hidden]', LONGEST = 1_200, READ = 3_000;
type Kind = 'plain' | 'drop' | McpPrivate;
const compiled = new WeakMap<Sight, Map<string, Kind>>();
function fieldsOf(sight: Sight): Map<string, Kind> {
  let fields = compiled.get(sight);
  if (!fields) {
    fields = new Map((['plain', 'addresses', 'people', 'drop'] as const).flatMap(kind => (sight[kind] ?? '').split(/\s+/).filter(Boolean).map(name => [name, kind] as const)));
    compiled.set(sight, fields);
  }
  return fields;
}
export const fieldKind = (sight: Sight, parent: string, name: string): Kind | undefined => fieldsOf(sight).get(`${parent}.${name}`) ?? fieldsOf(sight).get(name);

/** Free text: addresses taken out unless they may be seen, and never endless. */
export function plainText(value: string, shows: readonly McpPrivate[]): string {
  // Only what may be given is searched. Cut between two words: half an address would not be told for one.
  let end = Math.min(value.length, READ);
  while (end < value.length && end > LONGEST && /[\w.:/-]/.test(value[end - 1])) end -= 1;
  const near = value.slice(0, end);
  const clean = shows.includes('addresses') ? near : near.replace(ADDRESS, HIDDEN);
  return clean.length > LONGEST ? `${clean.slice(0, LONGEST)}…` : clean;
}
/** The same for every text of something NasDash holds itself, whose fields are all known. */
export const cleaned = (value: unknown, shows: readonly McpPrivate[]): unknown => (typeof value === 'string' ? plainText(value, shows) : Array.isArray(value) ? value.map(item => cleaned(item, shows)) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, cleaned(item, shows)])) : value);
/** A moment, as a date an AI can read. */
const isMoment = (name: string, value: number) => value > 1e12 && value < 1e13 && /(^at|At|time|start|end|notAfter|notBefore|lastSeen)$/.test(name);

export function seen(value: unknown, sight: Sight, shows: readonly McpPrivate[], parent = ''): unknown {
  if (Array.isArray(value)) return value.map(item => seen(item, sight, shows, parent)).filter(item => item !== undefined);
  if (typeof value === 'string') return plainText(value, shows);
  if (!value || typeof value !== 'object') return value;
  const kept: Record<string, unknown> = {};
  for (const [name, item] of Object.entries(value)) {
    const kind = fieldKind(sight, parent, name);
    if (!kind || kind === 'drop' || (kind !== 'plain' && !shows.includes(kind))) continue;
    if (item === undefined || item === null) continue;
    kept[name] = typeof item === 'number' && isMoment(name, item) ? new Date(item).toISOString() : seen(item, sight, shows, name);
  }
  return kept;
}
