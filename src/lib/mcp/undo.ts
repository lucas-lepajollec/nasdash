import crypto from 'node:crypto';
import fs from 'node:fs';
import type { User } from '@/lib/auth';
import { readConfig, safeWriteFileSync, writeConfig } from '@/lib/config';
import { getDataPath } from '@/lib/dataDirectory';
import { isDemoMode } from '@/lib/demoMode';
import { readPagesDocument, writePagesDocument } from '@/lib/pages/store';
import type { Page } from '@/lib/pages/types';
import { forgetUndo } from './store';

/**
 * What an AI changed in NasDash itself can be put back from the journal: the
 * last twenty changes, kept in `mcp-undo.json`. The page as it was, not a
 * list of steps: putting it back is one write.
 */
type Before =
  | { kind: 'page'; page: Page }
  | { kind: 'page-added'; id: string }
  | { kind: 'service-added'; id: string }
  | { kind: 'category-added'; id: string }
  | { kind: 'settings'; settings: Record<string, unknown> };
interface Kept { id: string; at: number; before: Before }
const FILE = getDataPath('mcp-undo.json'), KEPT = 20;
const memory = globalThis as typeof globalThis & { __nasdashMcpUndo?: Kept[] };

function all(): Kept[] {
  if (memory.__nasdashMcpUndo) return memory.__nasdashMcpUndo;
  let saved: Kept[] = [];
  if (!isDemoMode() && fs.existsSync(FILE)) try { const raw = JSON.parse(fs.readFileSync(FILE, 'utf8')) as { kept?: Kept[] }; if (Array.isArray(raw.kept)) saved = raw.kept.filter(item => typeof item?.id === 'string' && !!item.before); } catch { /* Only the way back is lost. */ }
  return memory.__nasdashMcpUndo = saved;
}
function keep(next: Kept[]) {
  memory.__nasdashMcpUndo = next;
  if (!isDemoMode()) safeWriteFileSync(FILE, JSON.stringify({ version: 1, kept: next }), { mode: 0o600 });
}
export function remember(before: Before): string {
  // The demo keeps nothing to put back.
  if (isDemoMode()) return '';
  const id = crypto.randomUUID(), next = [{ id, at: Date.now(), before: structuredClone(before) }, ...all()];
  for (const dropped of next.slice(KEPT)) forgetUndo(dropped.id);
  keep(next.slice(0, KEPT));
  return id;
}
/** Puts it back. False when it is no longer known, or no longer there. */
export function putBack(id: string, user: User): boolean {
  const found = all().find(item => item.id === id);
  if (!found) return false;
  const { before } = found;
  let done = true;
  if (before.kind === 'page' || before.kind === 'page-added') {
    const document = readPagesDocument(), pageId = before.kind === 'page' ? before.page.id : before.id, index = document.pages.findIndex(page => page.id === pageId);
    if (before.kind === 'page') {
      // A page removed since comes back at the end.
      if (index === -1) document.pages.push(before.page); else document.pages[index] = { ...before.page, revision: document.pages[index].revision + 1 };
    } else if (index === -1 || document.pages.length < 2) done = false;
    else document.pages.splice(index, 1);
    if (done) writePagesDocument(document, { backup: true });
  } else {
    const config = readConfig();
    if (before.kind === 'settings') config.settings = { ...config.settings, ...before.settings };
    else if (before.kind === 'service-added') config.categories = config.categories.map(category => ({ ...category, services: category.services.filter(service => service.id !== before.id) }));
    else config.categories = config.categories.filter(category => category.id !== before.id || category.services.length > 0);
    done = writeConfig(config);
  }
  if (!done) return false;
  console.info(`[mcp] ${user.username} put back a change made by an AI.`);
  keep(all().filter(item => item.id !== id));
  forgetUndo(id);
  return true;
}
