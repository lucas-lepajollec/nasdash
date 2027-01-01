import crypto from 'node:crypto';
import fs from 'node:fs';
import type { User } from '@/lib/auth';
import { readConfig, safeWriteFileSync, writeConfig } from '@/lib/config';
import { getDataPath } from '@/lib/dataDirectory';
import { isDemoMode } from '@/lib/demoMode';
import { readPagesDocument, writePagesDocument } from '@/lib/pages/store';
import { readChoices, writeChoices } from '@/lib/notifications/store';
import type { NotificationSettings } from '@/lib/notifications/rules';
import type { Page } from '@/lib/pages/types';
import type { Category, DockerActionConfig } from '@/lib/types';
import { forgetUndo } from './store';

/**
 * What an AI changed in NasDash itself can be put back from the journal: the
 * last fifty changes, kept in `mcp-undo.json`. The page as it was, not a
 * list of steps: putting it back is one write.
 */
type Before =
  | { kind: 'page'; page: Page }
  | { kind: 'page-added'; id: string }
  | { kind: 'service-added'; id: string }
  | { kind: 'category-added'; id: string }
  /** The categories touched, whole, and the order of them all. */
  | { kind: 'categories'; categories: Category[]; order: string[] }
  | { kind: 'machines'; machines: { id: string; name: string; icon?: string }[] }
  | { kind: 'dockerActions'; actions: DockerActionConfig[] }
  | { kind: 'alerts'; settings: NotificationSettings }
  | { kind: 'settings'; settings: Record<string, unknown> };
interface Kept { id: string; at: number; before: Before }
const FILE = getDataPath('mcp-undo.json'), KEPT = 50;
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
  } else if (before.kind === 'alerts') {
    writeChoices({ ...readChoices(), settings: before.settings });
  } else {
    const config = readConfig();
    // `null`: it was not set.
    if (before.kind === 'settings') config.settings = Object.fromEntries(Object.entries({ ...config.settings, ...before.settings }).filter(([name, value]) => value !== null || !(name in before.settings))) as typeof config.settings;
    else if (before.kind === 'categories') {
      const was = new Map(before.categories.map(category => [category.id, category])), kept = config.categories.map(category => was.get(category.id) ?? category);
      const all = [...kept, ...before.categories.filter(category => !kept.some(item => item.id === category.id))], at = (id: string) => { const index = before.order.indexOf(id); return index < 0 ? before.order.length : index; };
      config.categories = all.sort((a, b) => at(a.id) - at(b.id)).map((category, order) => ({ ...category, order }));
    } else if (before.kind === 'machines') for (const was of before.machines) { const device = config.devices?.find(item => item.id === was.id); if (device) Object.assign(device, { name: was.name, icon: was.icon }); }
    else if (before.kind === 'dockerActions') config.dockerActions = before.actions;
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
