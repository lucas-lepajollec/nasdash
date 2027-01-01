import { randomUUID } from 'node:crypto';
import type { BookmarkItem } from '@/lib/widgetData/contracts';
import type { McpActionId, McpChange } from './areas';
import { ToolError } from './errors';
import { text, webAddress } from './pages';
import { isIcon, listsOf, saveSettings, type Part, type Settings, type Values } from './part';

/**
 * What the widgets read and share: places, feeds, links, values, quotes. An AI
 * adds to a list or takes away from it, and never sends it whole: what it was
 * not shown (an address kept private) cannot be lost that way.
 */
type Item = { id: string };
interface List<T extends Item> {
  action: McpActionId;
  about: string;
  key: keyof Settings;
  most: number;
  /** How one is written. */
  how: string;
  /** What an AI reads of one. */
  show(item: T, all: readonly T[]): unknown;
  nameOf(item: T): string;
  /** One or more items out of what was written, or what is wrong. */
  make(raw: Values, all: readonly T[]): T[] | string;
  /** As a person agrees to it: its address too, when it has one. */
  said(item: T): string;
  /** What else changes with the list. */
  also?(next: readonly T[], settings: Settings): Partial<Settings>;
}
const id = () => `ai-${randomUUID().slice(0, 12)}`;
const short = (value: unknown, most = 80) => text(value).replace(/[\p{C}\s]+/gu, ' ').slice(0, most);
const list = <T extends Item>(entry: List<T>) => entry as unknown as List<Item>;
const KINDS = ['stock', 'etf', 'fund', 'index', 'crypto', 'currency', 'future', 'other'];

export const LISTS = {
  weather: list<Item & { name: string; lat: number; lon: number }>({
    action: 'dashboard.settings', about: 'the places of the weather; the first one is shown', key: 'weatherLocations', most: 20, how: '{"name": "Lyon", "lat": 45.76, "lon": 4.84}',
    show: ({ id: own, name }) => ({ id: own, name }), nameOf: item => item.name, said: item => item.name,
    make: raw => (short(raw.name) && Number.isFinite(raw.lat) && Math.abs(raw.lat as number) <= 90 && Number.isFinite(raw.lon) && Math.abs(raw.lon as number) <= 180 ? [{ id: id(), name: short(raw.name), lat: raw.lat as number, lon: raw.lon as number }] : 'A place has a "name", a "lat" and a "lon".'),
    also: (next, settings) => (next.some(item => item.id === settings.activeWeatherLocationId) ? {} : { activeWeatherLocationId: next[0]?.id ?? '' }),
  }),
  feeds: list<Item & { url: string; title?: string }>({
    action: 'dashboard.links', about: 'the news feeds of the widget "rss"', key: 'rssFeeds', most: 50, how: '{"url": "https://…/feed.xml", "title"?}',
    show: item => item, nameOf: item => item.title || item.url, said: item => [item.title, item.url].filter(Boolean).join(' · '),
    make: raw => { const url = webAddress(raw.url), title = short(raw.title); return url ? [{ id: id(), url, ...(title ? { title } : {}) }] : 'A feed has a "url", http:// or https://.'; },
  }),
  bookmarks: list<BookmarkItem>({
    action: 'dashboard.links', about: 'the links of the widget "bookmarks", in folders', key: 'bookmarks', most: 500, how: '{"title", "url", "folder"? (made when it is new), "description"?, "icon"? such as lucide:Book}',
    show: (item, all) => ({ id: item.id, ...(item.kind === 'folder' ? { folder: item.title } : { title: item.title, url: item.url, in: all.find(other => other.id === item.parentId)?.title }) }), nameOf: item => item.title, said: item => (item.kind === 'folder' ? item.title : `${item.title} · ${item.url}`),
    make: (raw, all) => {
      const url = webAddress(raw.url), title = short(raw.title, 120), folder = short(raw.folder, 120), icon = text(raw.icon), description = short(raw.description, 200);
      if (!url || !title || (icon && !isIcon(icon))) return 'A link has a "title" and a "url" (http:// or https://), and maybe a "folder", a "description" and an "icon" such as lucide:Book.';
      const inside = folder ? all.find(item => item.kind === 'folder' && item.title.toLowerCase() === folder.toLowerCase()) : undefined, made: BookmarkItem | undefined = folder && !inside ? { id: id(), kind: 'folder', title: folder } : undefined, parentId = inside?.id ?? made?.id;
      return [...(made ? [made] : []), { id: id(), kind: 'link', title, url, ...(parentId ? { parentId } : {}), ...(icon ? { icon } : {}), ...(description ? { description } : {}) }];
    },
  }),
  markets: list<Item & { symbol: string; label?: string; kind?: string }>({
    action: 'dashboard.settings', about: 'the values of the widget "markets"', key: 'marketSymbols', most: 30, how: '{"symbol": "BTC-USD" (as Yahoo Finance writes it), "label"?, "kind"? (stock, etf, fund, index, crypto, currency, future, other)}',
    show: item => item, nameOf: item => item.label || item.symbol, said: item => [item.label, item.symbol].filter(Boolean).join(' · '),
    make: raw => { const symbol = text(raw.symbol), label = short(raw.label), kind = text(raw.kind); return /^[A-Za-z0-9.^=_-]{1,20}$/.test(symbol) && (!kind || KINDS.includes(kind)) ? [{ id: id(), symbol, ...(label ? { label } : {}), ...(kind ? { kind } : {}) }] : `A value has a "symbol" such as MC.PA, and maybe a "label" and a "kind" (${KINDS.join(', ')}).`; },
  }),
  quotes: list<Item & { text: string; author?: string }>({
    action: 'dashboard.settings', about: 'the quotes of the widget "quotes"', key: 'quotes', most: 200, how: '{"text", "author"?}',
    show: item => item, nameOf: item => item.text, said: item => `“${item.text.slice(0, 120)}”${item.author ? ` · ${item.author}` : ''}`,
    make: raw => { const words = short(raw.text, 1000), author = short(raw.author, 200); return words ? [{ id: id(), text: words, ...(author ? { author } : {}) }] : 'A quote has a "text".'; },
  }),
} as const;

export function listPart(entry: List<Item>): Part {
  const now = (settings: Settings) => (settings[entry.key] ?? []) as unknown as Item[];
  return {
    action: entry.action, sight: 'show_dashboard', about: entry.about, how: { add: `[${entry.how}]`, remove: 'their ids, or their names' },
    now: ({ config }) => now(config.settings).map((item, _, all) => entry.show(item, all)),
    plan(context, values) {
      const { add, remove, strange } = listsOf(values), before = now(context.config.settings), changes: McpChange[] = [];
      if (strange) throw new ToolError(`Give "add" ([${entry.how}]), "remove" (ids or names), or both.`);
      const gone = new Set(remove.map(wanted => {
        const found = before.find(item => item.id === wanted) ?? before.find(item => entry.nameOf(item).toLowerCase() === wanted.toLowerCase());
        if (!found) throw new ToolError(`Nothing here is "${wanted}". There is: ${before.slice(0, 40).map(item => entry.nameOf(item).slice(0, 60)).join(', ') || 'nothing'}.`);
        changes.push({ sign: '-', text: entry.nameOf(found).slice(0, 140) });
        return found.id;
      }));
      // A folder taken away leaves its links in place, one level up.
      const merge = (all: readonly Item[]) => all.filter(item => !gone.has(item.id)).map(item => ('parentId' in item && gone.has(String(item.parentId)) ? { ...item, parentId: undefined } : item)).map(item => JSON.parse(JSON.stringify(item)) as Item);
      let next = merge(before);
      for (const raw of add) {
        const made = entry.make(raw, next);
        if (typeof made === 'string') throw new ToolError(made);
        next = [...next, ...made];
        changes.push(...made.map((item): McpChange => ({ sign: '+', text: entry.said(item) })));
      }
      if (next.length > entry.most) throw new ToolError(`${entry.most} at most.`);
      return { changes, run: async () => ({ result: 'Done.', undo: await saveSettings(context, { [entry.key]: next, ...entry.also?.(next, context.config.settings) } as Partial<Settings>) }) };
    },
  };
}
