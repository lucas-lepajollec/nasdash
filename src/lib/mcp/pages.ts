import { applyPlacements, clearOfLocked, lockedIds, pushOverlaps } from '@/lib/pages/operations';
import { readPagesDocument } from '@/lib/pages/store';
import type { Page, WidgetInstance, WidgetSettings } from '@/lib/pages/types';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import { HEADER_WIDGET_TYPES } from '@/lib/pages/header';
import type { McpChange } from './areas';
import type { Property, ToolContext } from './context';
import { english, everyName, spoken, ToolError } from './errors';
import { ask } from './inside';
import { remember } from './undo';
import { wrongOption } from './widgetOptions';

/** What the tools that change pages share: finding, checking, placing and saving. */
/** As it will be read: without the signs that hide words or turn them around. */
export const text = (value: unknown) => (typeof value === 'string' ? value.replace(/[^\P{C}\n]/gu, '').trim() : '');
const tidied = (value: unknown): unknown => (typeof value === 'string' ? value.replace(/[^\P{C}\n\t]/gu, '') : Array.isArray(value) ? value.map(tidied) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, tidied(item)])) : value);
export function pageNamed(wanted: string): Page {
  const { pages } = readPagesDocument(), name = wanted.toLowerCase();
  const page = pages.find(item => item.id === wanted) ?? pages.find(item => everyName(item.name).some(own => own.toLowerCase() === name));
  if (!page) throw new ToolError(`No page named "${wanted}". Pages: ${pages.map(item => english(item.name)).join(', ')}.`);
  return structuredClone(page);
}
export const nameKey = (widget: WidgetInstance) => getWidgetCatalogEntry(widget.type)?.nameKey ?? widget.type;
/** As the administrator reads it, in the journal and in what they are asked. */
export const say = (context: ToolContext, value: string) => spoken(value, context.config.settings?.uiLanguage);
export const sayWidget = (context: ToolContext, widget: WidgetInstance) => text(widget.settings.customTitle) || say(context, nameKey(widget));
export function widgetOf(page: Page, id: string): WidgetInstance {
  const widget = page.widgets.find(item => item.id === id);
  if (!widget) throw new ToolError(`No widget ${id} on "${english(page.name)}". Read the page again with show_dashboard.`);
  return widget;
}
/** Saves a page as an administrator's own editor would, and keeps the one it replaces; a new one is put back by taking it away. */
export async function savePage(context: ToolContext, before: Page, after: Page, isNew = false) {
  const { PUT } = await import('@/app/api/pages/route');
  const { page } = await ask<{ page: Page }>(context.user, PUT, '/api/pages', { method: 'PUT', body: { page: { ...after, revision: before.revision } } });
  return { page, undo: remember(isNew ? { kind: 'page-added', id: before.id } : { kind: 'page', page: before }) };
}
/** An address anywhere in what is written, however deep. */
const holdsAddress = (value: unknown): boolean => (typeof value === 'string' ? /:\/\/|\b(?:javascript|data|vbscript):|\bwww\.|(?:^|[\s(\"'=])\/\/[\w[]/i.test(value) : !!value && typeof value === 'object' && Object.values(value).some(holdsAddress));
/** A web address one may open or NasDash may read: http(s), without a password in it. */
export function webAddress(value: unknown): string | undefined {
  const address = text(value);
  try { const url = new URL(address); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && address.length <= 2000 && !/\s/.test(address) ? address : undefined; } catch { return undefined; }
}
/** What goes with an address in a widget's settings: it is agreed to as one. */
export const addressed = (settings: readonly WidgetSettings[]): { also?: readonly ['dashboard.links'] } => (settings.some(item => item.url !== undefined) ? { also: ['dashboard.links'] } : {});
/** What it writes for people to read, in its own words: shown to whoever has to agree. */
export function wordsIn(settings: WidgetSettings, title = ''): McpChange[] {
  const said: string[] = title ? [title] : [];
  const walk = (value: unknown) => { if (typeof value === 'string') { if (!/^[\w:#+-]*$/.test(value.trim())) said.push(value); } else if (value && typeof value === 'object') Object.values(value).forEach(walk); };
  walk(settings);
  const shown = said.slice(0, 20).map((value): McpChange => { const line = value.replace(/[\p{C}\s]+/gu, ' ').trim(); return { sign: '+', text: `“${line.slice(0, 600)}${line.length > 600 ? '…' : ''}”` }; });
  // Never silently less than what is written.
  return said.length > shown.length ? [...shown, { sign: '+', text: `“…” × ${said.length - shown.length}` }] : shown;
}
/**
 * The settings an AI may write on a widget: its own, never a lock, an address
 * or an id that does not exist. `connection` and `category` are names, turned
 * into the ids the widget keeps.
 */
export function safeSettings(context: ToolContext, type: string, value: unknown): WidgetSettings {
  if (value === undefined) return {};
  const { connection, category, ...settings } = tidied(value) as WidgetSettings;
  const { integrations = [] } = context.config, categories = (context.config.categories ?? []).filter(item => !item.isSecret), is = (wanted: unknown, name: string) => text(wanted).toLowerCase() === name.toLowerCase();
  if (connection != null) settings.integrationId = integrations.find(item => is(connection, item.name) || item.id === connection)?.id ?? String(connection);
  if (category != null) settings.categoryId = categories.find(item => is(category, item.title) || item.id === category)?.id ?? String(category);
  if ('locked' in settings) throw new ToolError('Locking a widget is for a person.');
  if (settings.categoryId != null && !categories.some(item => item.id === settings.categoryId)) throw new ToolError(`No such category. Categories: ${categories.map(item => item.title).join(', ') || 'none'}.`);
  if (settings.integrationId != null && !integrations.some(item => item.id === settings.integrationId)) throw new ToolError(`No such connection. Connections: ${integrations.map(item => item.name).join(', ') || 'none'}.`);
  // What is asked of an API with a saved key is a person's choice. An address has its own places, where whoever
  // agrees reads it: a page shown in a widget, and the lists of feeds and links (`lists.ts`).
  if (type === 'customapi') throw new ToolError('API requests in a widget are for a person to write.');
  if (type === 'webpage') {
    const { url, ...rest } = settings;
    if (url !== undefined && !webAddress(url)) throw new ToolError('"url" begins with http:// or https://, without a password.');
    if (holdsAddress(rest)) throw new ToolError('Only "url" holds an address.');
  } else if (['url', 'feeds', 'css', 'html'].some(name => name in settings) || holdsAddress(settings)) throw new ToolError('No address here. They go in a service (add_service), the feeds or the bookmarks (change_settings), or the "url" of a "webpage" widget.');
  // It is what stands between a wrong press and a machine cut off.
  if (settings.confirm === false) throw new ToolError('Doing without the confirmation is for a person to choose.');
  // The menu and the buttons lead everywhere else: hidden or emptied, a person could not undo it.
  if (HEADER_WIDGET_TYPES.has(type) && Object.keys(settings).length) throw new ToolError('The search, the menu and the buttons of a page are for a person to set up.');
  const wrong = wrongOption(type, settings);
  if (wrong) throw new ToolError(wrong);
  return settings;
}
export const place = (page: Page, widget: WidgetInstance): Page => {
  const locked = lockedIds(page.widgets), placed = pushOverlaps(clearOfLocked(page.widgets, widget.id, locked), widget.id, locked);
  return applyPlacements(page, placed);
};
export const PAGE = { page: { type: 'string', description: 'The page, by name or id.' } } satisfies Record<string, Property>;
export const PLACE = { x: { type: 'integer', description: 'Column of its left side, 0 to 23.', minimum: 0, maximum: 23 }, y: { type: 'integer', description: 'Row of its top (rows of 4 pixels).', minimum: 0, maximum: 20000 }, w: { type: 'integer', description: 'Width in columns, 1 to 24.', minimum: 1, maximum: 24 } } satisfies Record<string, Property>;
export const SETTINGS: Property = { type: 'object', description: 'How it is set up. Any widget: connection (by name), showTitle, look {opacity 0-1, blur 0-24, radius 0-32, outline, accent "#rrggbb"}. service-category: category (by title). The others: list_widget_types with its type.' };

