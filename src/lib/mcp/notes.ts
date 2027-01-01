import fs from 'node:fs';
import { safeWriteFileSync } from '@/lib/config';
import { getDataPath } from '@/lib/dataDirectory';
import { isDemoMode } from '@/lib/demoMode';
import type { McpAccess, McpNote } from './areas';

/**
 * What the assistants wrote for the dashboard (`mcp-notes.json`): the last note
 * of each, in words only. A new one takes the place of the one before.
 */
const FILE = getDataPath('mcp-notes.json'), KEPT = 20;
export const NOTE_LIMITS = { text: 700, points: 8, point: 140, detail: 200 } as const;
const memory = globalThis as typeof globalThis & { __nasdashMcpNotes?: McpNote[] };
const words = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '');

function point(value: unknown): McpNote['points'] {
  const raw = (typeof value === 'string' ? { text: value } : value && typeof value === 'object' ? value : {}) as Record<string, unknown>, text = words(raw.text, NOTE_LIMITS.point), detail = words(raw.detail, NOTE_LIMITS.detail);
  return text ? [{ text, ...(detail ? { detail } : {}), state: raw.state === 'warn' || raw.state === 'bad' ? raw.state : 'ok' }] : [];
}
export const readPoints = (value: unknown) => (Array.isArray(value) ? value.flatMap(point).slice(0, NOTE_LIMITS.points) : []);

export function readNotes(): McpNote[] {
  if (memory.__nasdashMcpNotes) return memory.__nasdashMcpNotes;
  let saved: McpNote[] = [];
  if (!isDemoMode() && fs.existsSync(FILE)) try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8')) as { notes?: Partial<McpNote>[] };
    if (Array.isArray(raw.notes)) saved = raw.notes.flatMap(note => (typeof note?.access === 'string' && typeof note.at === 'number' ? [{ access: note.access, name: words(note.name, 60), at: note.at, text: words(note.text, NOTE_LIMITS.text), points: readPoints(note.points) }] : []));
  } catch { /* Only a note is lost: the next one takes its place. */ }
  return memory.__nasdashMcpNotes = saved;
}
function keep(next: McpNote[]) {
  memory.__nasdashMcpNotes = next;
  if (!isDemoMode()) safeWriteFileSync(FILE, JSON.stringify({ version: 1, notes: next }), { mode: 0o600 });
}
export function writeNote(access: McpAccess, text: string, points: McpNote['points']) {
  keep([{ access: access.id, name: access.name, at: Date.now(), text: words(text, NOTE_LIMITS.text), points }, ...readNotes().filter(note => note.access !== access.id)].slice(0, KEPT));
}
/** Goes with the access that wrote it. */
export function forgetNote(access: string) { if (readNotes().some(note => note.access === access)) keep(readNotes().filter(note => note.access !== access)); }
