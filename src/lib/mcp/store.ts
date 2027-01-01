import crypto from 'node:crypto';
import fs from 'node:fs';
import { readUsers, type User } from '@/lib/auth';
import { safeWriteFileSync } from '@/lib/config';
import { getDataPath } from '@/lib/dataDirectory';
import { isDemoMode } from '@/lib/demoMode';
import { readLevels, readLimits, readRules, readShows, type McpAccess, type McpLogEntry, type McpSettings } from './areas';

/**
 * The accesses given to AIs (`mcp.json`) and what they asked (`mcp-log.json`).
 * A key is shown once, when it is made: only its fingerprint is kept. A file
 * that cannot be read closes the door and is set aside, never overwritten.
 */
const FILE = getDataPath('mcp.json'), LOG_FILE = getDataPath('mcp-log.json');
const LOGGED = 300, LOOKED = 60, LOG_DELAY_MS = 5_000;
export const ACCESS_LIMIT = 20;

type Saved = McpAccess & { /** SHA-256 of the key. */ hash: string };
interface State { enabled: boolean; accesses: Saved[] }
const memory = globalThis as typeof globalThis & { __nasdashMcp?: { state?: State; log?: McpLogEntry[]; timer?: ReturnType<typeof setTimeout> } };
const cache = (memory.__nasdashMcp ??= {});

function read(file: string): Record<string, unknown> | undefined {
  if (isDemoMode() || !fs.existsSync(file)) return undefined;
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8')) as unknown;
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
    throw new Error('not an object');
  } catch (error) {
    const aside = `${file}.unreadable-${Date.now()}`;
    console.error(`[NASDASH] ${file} cannot be read; it was set aside as ${aside}. AI access is off.`, error instanceof Error ? error.message : error);
    try { fs.renameSync(file, aside); } catch { /* Read-only directory: nothing is written over it either. */ }
    return undefined;
  }
}
const text = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '');
const time = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

function savedAccess(value: unknown): Saved[] {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.by !== 'string' || typeof raw.hash !== 'string' || !/^[0-9a-f]{64}$/.test(raw.hash)) return [];
  return [{
    id: raw.id, name: text(raw.name, 60) || 'AI', ...(text(raw.machine, 60) ? { machine: text(raw.machine, 60) } : {}), ...(text(raw.handle, 40) ? { handle: text(raw.handle, 40) } : {}), levels: readLevels(raw.levels), shows: readShows(raw.shows), rules: readRules(raw.rules), limits: readLimits(raw.limits), paused: raw.paused === true, by: raw.by,
    createdAt: time(raw.createdAt), ...(raw.usedAt ? { usedAt: time(raw.usedAt) } : {}), hash: raw.hash,
  }];
}
function state(): State {
  if (cache.state) return cache.state;
  const raw = read(FILE);
  return cache.state = { enabled: raw?.enabled === true, accesses: Array.isArray(raw?.accesses) ? raw.accesses.flatMap(savedAccess) : [] };
}
function save(next: State) {
  if (!isDemoMode()) safeWriteFileSync(FILE, JSON.stringify({ version: 1, ...next }, null, 2), { mode: 0o600 });
  cache.state = next;
}
function log(): McpLogEntry[] {
  if (cache.log) return cache.log;
  const raw = read(LOG_FILE);
  return cache.log = Array.isArray(raw?.entries) ? (raw.entries as McpLogEntry[]).filter(item => item && typeof item.at === 'number').slice(0, LOGGED) : [];
}

/** Everything the settings show; never a key nor its fingerprint. */
export function readMcp(): Omit<McpSettings, 'requests'> {
  const { enabled, accesses } = state();
  return { enabled, accesses: accesses.map(({ hash: _hash, ...access }) => { void _hash; return access; }), log: log().slice(0, LOOKED + 100) };
}
export function setMcpEnabled(enabled: boolean) { save({ ...state(), enabled }); }

const fingerprint = (key: string) => crypto.createHash('sha256').update(key).digest('hex');

/** Lets someone in: the only time its key exists in the open. */
export type AccessChoice = Pick<McpAccess, 'name' | 'machine' | 'handle' | 'levels' | 'shows' | 'rules' | 'limits'>;
export function addAccess({ name, machine, handle, levels, shows, rules, limits, by }: AccessChoice & { by: string }): { access: McpAccess; key: string } {
  const current = state(), key = `nasdash_${crypto.randomBytes(32).toString('base64url')}`;
  const access: McpAccess = { id: crypto.randomUUID(), name, ...(machine ? { machine } : {}), ...(handle ? { handle } : {}), levels, shows, rules, limits, paused: false, by, createdAt: Date.now() };
  save({ ...current, accesses: [...current.accesses, { ...access, hash: fingerprint(key) }] });
  return { access, key };
}
export function changeAccess(id: string, patch: Partial<AccessChoice & Pick<McpAccess, 'paused'>>): boolean {
  const current = state();
  if (!current.accesses.some(access => access.id === id)) return false;
  save({ ...current, accesses: current.accesses.map(access => (access.id === id ? { ...access, ...patch } : access)) });
  return true;
}
export function removeAccess(id: string): boolean {
  const current = state(), accesses = current.accesses.filter(access => access.id !== id);
  if (accesses.length === current.accesses.length) return false;
  save({ ...current, accesses });
  return true;
}

/** Neither paused nor past its last day. */
const isOpen = (access: McpAccess) => !access.paused && (access.limits.until === undefined || access.limits.until > Date.now());
/** The access as it is now, for something it asked a while ago: nothing when it may no longer act at all. */
export function openAccess(id: string): McpAccess | undefined {
  const { enabled, accesses } = state();
  return enabled ? accesses.find(access => access.id === id && isOpen(access)) : undefined;
}

/** Who holds this key, as long as the feature is on, it is not paused, and the administrator who made it still is one. */
export function accessOf(key: string): { access: McpAccess; user: User } | null {
  const { enabled, accesses } = state();
  if (!enabled || !/^nasdash_[A-Za-z0-9_-]{43}$/.test(key)) return null;
  const given = Buffer.from(fingerprint(key), 'hex');
  const access = accesses.find(item => crypto.timingSafeEqual(Buffer.from(item.hash, 'hex'), given));
  if (!access || !isOpen(access)) return null;
  const user = isDemoMode() ? { username: 'demo', role: 'admin' as const, passwordHash: '', sessionVersion: 0 } : readUsers().find(item => item.username.toLowerCase() === access.by.toLowerCase());
  return user?.role === 'admin' ? { access, user } : null;
}

/** What someone else wrote, on one line: it goes in a list and in the server's own log. */
const oneLine = (value: string) => value.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 200);
/** Writes down what was asked, soon: a hundred questions are not a hundred writes. */
export function logCall(access: McpAccess, entry: Pick<McpLogEntry, 'tool' | 'detail' | 'outcome' | 'acted' | 'undo'>) {
  const at = Date.now(), saved = state().accesses.find(item => item.id === access.id);
  if (saved) saved.usedAt = at;
  const made = { at, access: access.id, name: access.name, ...entry, ...(entry.detail ? { detail: oneLine(entry.detail) } : {}) };
  // Looking is never what pushes an action out of the journal: nothing can be hidden by asking a lot.
  let looks = 0;
  cache.log = [made, ...log()].filter(item => item.acted || (looks += 1) <= LOOKED).slice(0, LOGGED);
  if (entry.acted) console.info(`[mcp] ${oneLine(access.name)}: ${entry.tool} ${made.detail ?? ''} (${entry.outcome})`);
  keepLog();
}
/** How many things an access did in the last hour. */
export const actedLately = (access: McpAccess, now = Date.now()) => log().filter(entry => entry.access === access.id && entry.acted && entry.outcome === 'ok' && entry.at > now - 3_600_000).length;
/** What was put back can no longer be. */
export function forgetUndo(undo: string) {
  cache.log = log().map(entry => (entry.undo === undo ? { ...entry, undo: undefined } : entry));
  keepLog();
}
function keepLog() {
  if (isDemoMode() || cache.timer) return;
  cache.timer = setTimeout(() => {
    cache.timer = undefined;
    try {
      safeWriteFileSync(LOG_FILE, JSON.stringify({ version: 1, entries: cache.log }), { mode: 0o600 });
      save(state());
    } catch (error) { console.warn('[NASDASH] The journal of the AI accesses could not be written.', error instanceof Error ? error.message : error); }
  }, LOG_DELAY_MS);
  cache.timer.unref?.();
}
