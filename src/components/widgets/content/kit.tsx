'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Pencil, RotateCcw, Settings2 } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import type { WidgetSettings } from '@/lib/pages/types';
import { demoFetch } from '@/lib/demoTransport';
import { useAuth } from '@/providers/AuthProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import CustomSelect from '@/components/shared/CustomSelect';
import { WidgetHeaderActions } from '@/components/widgets/WidgetHeaderActions';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import type { IntegrationSection } from '@/components/modals/settings/tabs/IntegrationsTab';
import { CheckRow, Switch } from '@/components/ui/Checks';
import { Chip, Chips, Choices, Segmented } from '@/components/ui/Choices';
import { OfflineLine, WidgetState } from '@/components/ui/WidgetState';
import { onWidth } from '@/lib/keepSize';
export { useRelativeTime } from './relativeTime';

/**
 * Shared pieces of the content widgets (RSS, markets, quotes, DNS, photos,
 * bookmarks): their data hook, their settings dialog, relative times and the
 * site icon with its letter fallback. Contracts: `src/lib/widgetData/contracts.ts`.
 */

/** A failed data request, with the server's translation key. */
export class WidgetDataError extends Error {
  constructor(readonly key: string, readonly status: number, readonly parameters?: Record<string, string | number>) {
    super(key);
  }
}

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null) as (T & { error?: string; parameters?: Record<string, string | number> }) | null;
  if (!response.ok || !payload) throw new WidgetDataError(payload?.error || 'widgets.error.network', response.status, payload?.parameters);
  return payload;
}

/**
 * Data of one widget instance. The server reads the widget's saved settings;
 * an admin also sends the current ones, so changes show before the page is
 * saved (and in the public demo, whose pages live in the browser). First asked
 * when the widget is first visible, then every `refreshMs` while visible, never
 * while hidden (another page, or a browser tab in the background).
 */
export function useWidgetData<T>(route: string, widgetId: string, settings: WidgetSettings, options: { refreshMs: number | ((data: T | undefined) => number); isVisible?: boolean; method?: 'GET' | 'POST'; params?: Record<string, string>; body?: Record<string, unknown>; enabled?: boolean }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const admin = user?.role === 'admin';
  const method = options.method ?? 'POST';
  const draft = admin ? settings : undefined;
  const draftKey = useMemo(() => (draft ? JSON.stringify(draft) : ''), [draft]);
  const paramsKey = JSON.stringify(options.params ?? {});
  const bodyKey = JSON.stringify(options.body ?? {});
  // Nothing is asked before the widget is first on screen: a widget on another page
  // of the dashboard does not reach its service (Immich, Pi-hole…) until it is opened.
  const [seen, setSeen] = useState(options.isVisible !== false);
  if (!seen && options.isVisible !== false) setSeen(true);
  const key = options.enabled === false || !seen ? null : [route, widgetId, method, draftKey, paramsKey, bodyKey];
  const result = useSWR<T, WidgetDataError>(key, async () => {
    if (method === 'GET') {
      const query = new URLSearchParams({ widgetId, ...(options.params ?? {}) });
      if (draftKey) query.set('draft', draftKey);
      return readJson<T>(await demoFetch(`${route}?${query}`));
    }
    return readJson<T>(await demoFetch(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ widgetId, ...(draft ? { draft } : {}), ...(options.body ?? {}) }),
    }));
  }, {
    refreshInterval: options.isVisible === false ? 0 : options.refreshMs as number | ((data: T | undefined) => number),
    revalidateOnFocus: false,
    keepPreviousData: true,
    dedupingInterval: 5_000,
    errorRetryCount: 2,
  });
  // `is-stale`: a setting changed and the new answer is on its way, the shown data is the previous one's.
  // `is-offline`: the source stopped answering, the shown data is the last it gave (with an <OfflineLine />).
  const shown = result.data !== undefined;
  // The server says the same when it answers with what it had kept.
  const kept = (result.data as { offline?: { error: string; parameters?: Record<string, string | number> } } | undefined)?.offline;
  const failed = !!result.error;
  const offline = shown && !result.isLoading && (failed || !!kept);
  const reason = result.error instanceof WidgetDataError ? { error: result.error.key, parameters: result.error.parameters } : failed ? undefined : kept;
  // SWR stops its rhythm at the first error: ask again until the source is back.
  const { mutate } = result;
  useEffect(() => {
    if (!failed || key === null || options.isVisible === false) return;
    const timer = window.setInterval(() => void mutate(), 30_000);
    return () => window.clearInterval(timer);
  }, [failed, key === null, options.isVisible, mutate]); // eslint-disable-line react-hooks/exhaustive-deps
  const fetchedAt = (result.data as { fetchedAt?: unknown } | undefined)?.fetchedAt;
  return Object.assign(result, {
    stale: result.isLoading && shown,
    boxClass: offline ? 'is-offline' : result.isLoading && shown ? 'is-stale' : '',
    offlineLine: offline ? <OfflineLine since={typeof fetchedAt === 'number' ? fetchedAt : undefined} reason={reason && t(reason.error, reason.parameters)} /> : null,
  });
}

export type SharedSettings = { label: string } & ({ tab: string } | { section: IntegrationSection });

/** The ✎ of a content widget in edit mode, and its dialog (nothing saved until "Save"). */
export function WidgetSettingsButton({ title, settings, onSave, width = 560, shared, children }: {
  title: string;
  settings: WidgetSettings;
  onSave: (settings: WidgetSettings) => void;
  width?: number;
  /** Where the widget type's sources are kept: its page of the settings, or its section of the integrations. */
  shared?: SharedSettings;
  children: (draft: WidgetSettings, change: (patch: WidgetSettings) => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <WidgetHeaderActions>
      <IconButton label={title} onClick={event => { event.stopPropagation(); setOpen(true); }}><Pencil /></IconButton>
      {open && <SettingsDialog title={title} settings={settings} width={width} onSave={onSave} shared={shared} onClose={() => setOpen(false)}>{children}</SettingsDialog>}
    </WidgetHeaderActions>
  );
}

function SettingsDialog({ title, settings, width, onSave, onClose, shared, children }: {
  title: string; settings: WidgetSettings; width: number; onSave: (settings: WidgetSettings) => void; onClose: () => void; shared?: SharedSettings;
  children: (draft: WidgetSettings, change: (patch: WidgetSettings) => void) => React.ReactNode;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<WidgetSettings>(settings);
  const change = (patch: WidgetSettings) => setDraft(current => ({ ...current, ...patch }));
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog
          className="ndw-settings"
          dialogRef={ref}
          label={title}
          title={title}
          onClose={onClose}
          width={width}
          start={shared && <WidgetSettingsLink {...shared} onOpen={onClose} />}
          footer={<>
            <Button onClick={onClose}>{t('Annuler')}</Button>
            <Button variant="primary" onClick={() => { onSave(draft); onClose(); }}>{t('Enregistrer')}</Button>
          </>}
        >
          <CloseWidgetDialog.Provider value={onClose}>{children(draft, change)}</CloseWidgetDialog.Provider>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}

/** Closes the widget dialog around a control, before it opens the settings elsewhere. */
export const CloseWidgetDialog = React.createContext<(() => void) | null>(null);

/**
 * From a widget's own dialog to its type's shared settings (the quotes,
 * the watchlist, the feeds…) or to its connections: the dialog closes, the
 * settings open there.
 */
export function WidgetSettingsLink({ onOpen, ...shared }: SharedSettings & { onOpen?: () => void }) {
  const { label } = shared;
  const { openWidgetSettings, openIntegrations } = useOpenSettings();
  return (
    <Button onClick={() => { onOpen?.(); if ('tab' in shared) openWidgetSettings(shared.tab); else openIntegrations(shared.section); }}><Settings2 />{label}</Button>
  );
}

/** Hue (0–360) of a text: the same name always gets the same letter-tile colour. */
export function hueOf(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

/**
 * A site's own icon (fetched once by the server, then cached), or its first
 * letter on a tinted tile while it loads or when the site has none.
 */
export function SiteIcon({ url, name, widget, size = 18, className = '' }: { url?: string; name: string; widget?: { id: string; type: 'rss' | 'bookmarks' }; size?: number; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [retried, setRetried] = useState<string | null>(null);
  // The server serves icons of a widget's saved sources; without a widget, of the
  // saved bookmarks (administrators, in the library settings).
  const base = url && /^https?:\/\//i.test(url) ? `/api/widgets/favicon?${new URLSearchParams({ url, ...(widget ? { widgetId: widget.id, type: widget.type } : { type: 'bookmarks' }) })}` : null;
  // A link just added may be asked for before the server has saved it: one more try a moment later.
  const source = base && retried === base ? `${base}&retry=1` : base;
  useEffect(() => {
    if (!base || failed !== base || retried === base) return;
    const timer = window.setTimeout(() => setRetried(base), 2500);
    return () => window.clearTimeout(timer);
  }, [base, failed, retried]);
  const letter = (name.trim()[0] ?? '?').toUpperCase();
  const style = { width: size, height: size, '--ndw-hue': hueOf(name || url || '?') } as React.CSSProperties;
  return (
    <span className={`ndw-site-icon ${className} ${source && failed !== source && loaded === source ? 'is-image' : ''}`} style={style} aria-hidden="true">
      {(!source || failed === source || loaded !== source) && <span className="ndw-site-letter" style={{ fontSize: Math.max(9, size * 0.5) }}>{letter}</span>}
      {source && failed !== source && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={source} alt="" loading="lazy" decoding="sync" onLoad={() => setLoaded(source)} onError={() => setFailed(source)} style={loaded === source ? undefined : { position: 'absolute', opacity: 0 }} />
      )}
    </span>
  );
}

/** Message of a data error, translated, with a retry for transient failures. */
export function DataError({ error, onRetry }: { error: WidgetDataError | Error; onRetry?: () => void }) {
  const { t } = useI18n();
  const key = error instanceof WidgetDataError ? error.key : 'widgets.error.network';
  return (
    <WidgetState error title={t(key, error instanceof WidgetDataError ? error.parameters : undefined)}>
      {onRetry && <Button size="s" onClick={onRetry}><RotateCcw />{t('Réessayer')}</Button>}
    </WidgetState>
  );
}

/** Settings value read as one of `allowed`, else `fallback`. */
export function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? value as T : fallback;
}

/** Settings value read as an integer in [min, max], else `fallback`. */
export function bounded(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

/**
 * Width of an element, kept current as its block is resized: content widgets
 * size their charts and switch layouts from it (a stretched widget shows a
 * bigger chart, a wide one puts parts side by side).
 */
export function useBoxWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = React.useRef<T>(null);
  const [width, setWidth] = useState(0);
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth);
    const observer = new ResizeObserver(onWidth(setWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/**
 * Columns of a grid of `count` items that never "breathe" as the widget widens:
 * while they do not all fit on one line they fill it (equal columns); once they
 * all fit, they grow up to `max` px and then keep their size, the extra width
 * staying empty. (A CSS `auto-fill, 1fr` grid keeps adding empty columns, so its
 * items shrink and grow again with every column gained.)
 */
export function stableColumns(width: number, count: number, min: number, max: number, gap: number, fill = false): string | undefined {
  if (!width || count < 1) return undefined;
  const columns = Math.max(1, Math.floor((width + gap) / (min + gap)));
  // `fill` (phones, where a widget spans the screen): a short line still spans it.
  if (columns >= count && fill) return `repeat(${count}, minmax(0, 1fr))`;
  if (columns >= count) return `repeat(${count}, ${Math.floor(Math.min(max, (width - (count - 1) * gap) / count) * 10) / 10}px)`;
  return `repeat(${columns}, minmax(0, 1fr))`;
}
/**
 * The same columns for a CSS grid that declares its item size in its stylesheet
 * (`--fit-min` and `--fit-max`, in px): the column count follows the smallest
 * size, the items and the gap are read from the element itself, and the result
 * is written straight to its style (no re-render). A plain `auto-fit,
 * minmax(min, max)` grid would count its columns with the maximum instead, and
 * leave a single column in a widget that has room for two.
 */
export function fitGrid(element: HTMLElement) {
  // Out of sight (another page): the columns it had stay.
  if (!element.clientWidth) return;
  const style = getComputedStyle(element);
  const min = parseFloat(style.getPropertyValue('--fit-min'));
  const max = parseFloat(style.getPropertyValue('--fit-max'));
  const width = element.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
  const template = min > 0 ? stableColumns(width, element.children.length, min, max > 0 ? max : Infinity, parseFloat(style.columnGap) || 0) : undefined;
  if (element.style.gridTemplateColumns !== (template ?? '')) element.style.gridTemplateColumns = template ?? '';
}
/** A ref for a `--fit-min`/`--fit-max` grid: laid out on mount, on resize and when its items change. */
export function useFitGrid<T extends HTMLElement>(): (element: T | null) => (() => void) | undefined {
  return React.useCallback((element: T | null) => {
    if (!element) return undefined;
    fitGrid(element);
    const resize = new ResizeObserver(() => fitGrid(element));
    const items = new MutationObserver(() => fitGrid(element));
    resize.observe(element);
    items.observe(element, { childList: true });
    return () => { resize.disconnect(); items.disconnect(); };
  }, []);
}

export function useStableGrid<T extends HTMLElement>(count: number, min: number, max: number, gap: number): [React.RefObject<T | null>, React.CSSProperties] {
  const [ref, width] = useBoxWidth<T>();
  const template = stableColumns(width, count, min, max, gap);
  return [ref, template ? { gridTemplateColumns: template } : {}];
}

/**
 * A list capped by a widget setting: the first `limit` items, and a "+N more"
 * button that shows the rest (and folds them back) whenever some are hidden.
 */
export function useShowMore<T>(items: readonly T[], limit: number): [readonly T[], React.ReactNode] {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const hidden = Math.max(0, items.length - limit);
  const toggle = hidden > 0 && (
    <Button variant="link" size="s" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? t('widgets.updates.less') : t('widgets.updates.more', { count: hidden })}</Button>
  );
  return [open ? items : items.slice(0, limit), toggle];
}

/** A chart height that grows with its block's width, within bounds. */
export function chartHeight(width: number, ratio: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, width * ratio)));
}

/** Style choices of a content widget, each shown as a small sample in its own look. */
export function StylePicker<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly { value: T; name: string; sample: React.ReactNode; className?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Choices
      label={label}
      value={value}
      onChange={onChange}
      options={options.map(option => ({ value: option.value, name: option.name, preview: <span className={`ndw-style-sample ${option.className ?? ''}`}>{option.sample}</span> }))}
    />
  );
}

export type GridMode = 'pages' | 'scroll';
export const GRID_MODES: readonly GridMode[] = ['pages', 'scroll'];
export const PER_PAGE_MIN = 2;
export const PER_PAGE_MAX = 24;

/**
 * Cards or tiles of a content widget: a grid shown page by page (arrows and
 * "2 / 3" under it), or a row that scrolls sideways and ends with a
 * "show more" that brings the next page in. Columns follow the block width.
 */
export function PagedGrid({ items, perPage, mode, minColumn, label }: {
  items: React.ReactNode[];
  perPage: number;
  mode: GridMode;
  /** Smallest card width (px) before a column is dropped. */
  minColumn: number;
  label: string;
}) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const [shown, setShown] = useState(perPage);
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  // A shorter list or another page size: never stay on a page that no longer exists.
  const current = Math.min(page, pages - 1);
  const style = { '--ndw-col': `${minColumn}px` } as React.CSSProperties;
  const onPage = items.slice(current * perPage, current * perPage + perPage);
  const [gridRef, gridStyle] = useStableGrid<HTMLDivElement>(onPage.length, minColumn, Math.round(minColumn * 1.5), 10);

  if (mode === 'scroll') {
    const visible = Math.max(shown, perPage);
    return (
      <div className="ndw-scroll-row" style={style} role="list" aria-label={label}>
        {items.slice(0, visible).map((item, index) => <div key={index} role="listitem" className="ndw-scroll-cell">{item}</div>)}
        {visible < items.length && (
          <Button size="s" className="ndw-scroll-more" onClick={() => setShown(visible + perPage)}>{t('widgets.grid.more', { count: Math.min(perPage, items.length - visible) })}</Button>
        )}
      </div>
    );
  }
  return (
    <div className="ndw-paged" style={style}>
      <div ref={gridRef} className="ndw-paged-grid" style={gridStyle} role="list" aria-label={label}>
        {onPage.map((item, index) => <div key={index} role="listitem" className="ndw-paged-cell">{item}</div>)}
      </div>
      {pages > 1 && (
        <div className="ndw-pager">
          <IconButton label={t('widgets.grid.previous')} disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft /></IconButton>
          <span className="ndw-pager-count">{t('widgets.grid.page', { current: current + 1, total: pages })}</span>
          <IconButton label={t('widgets.grid.next')} disabled={current === pages - 1} onClick={() => setPage(current + 1)}><ChevronRight /></IconButton>
        </div>
      )}
    </div>
  );
}

/**
 * Choices ticked and put in order (sources by priority, pages of a widget):
 * the ticked ones first in their order with ↑ ↓, the others after; at
 * least one stays ticked.
 */
export function OrderedChoice<T extends string>({ all, value, labelOf, onChange }: { all: readonly T[]; value: T[]; labelOf: (item: T) => React.ReactNode; onChange: (next: T[]) => void }) {
  const { t } = useI18n();
  const move = (index: number, by: number) => { const next = [...value]; [next[index], next[index + by]] = [next[index + by], next[index]]; onChange(next); };
  return (
    <div className="ndc-dlg-stack">
      {[...value, ...all.filter(item => !value.includes(item))].map(item => {
        const index = value.indexOf(item), on = index >= 0;
        return (
          <div key={item} className="ndw-mx-source-row">
            <CheckRow checked={on} onChange={() => { if (on && value.length === 1) return; onChange(on ? value.filter(entry => entry !== item) : [...value, item]); }}>
              <span className="ndc-dlg-name">{labelOf(item)}</span>
            </CheckRow>
            {on && value.length > 1 && (
              <span className="ndw-mx-order">
                <IconButton label={t('widgets.arr.sources.up')} size="m" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></IconButton>
                <IconButton label={t('widgets.arr.sources.down')} size="m" disabled={index === value.length - 1} onClick={() => move(index, 1)}><ArrowDown /></IconButton>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** "‹ 2 / 3 ›" under a paged list; nothing when everything fits on one page. */
export function Pager({ page, pages, onChange }: { page: number; pages: number; onChange: (page: number) => void }) {
  const { t } = useI18n();
  if (pages < 2) return null;
  return (
    <div className="ndw-pager">
      <IconButton label={t('widgets.grid.previous')} disabled={page === 0} onClick={() => onChange(page - 1)}><ChevronLeft /></IconButton>
      <span className="ndw-pager-count">{t('widgets.grid.page', { current: page + 1, total: pages })}</span>
      <IconButton label={t('widgets.grid.next')} disabled={page === pages - 1} onClick={() => onChange(page + 1)}><ChevronRight /></IconButton>
    </div>
  );
}

/** A page of a list: the page shown stays within the list when it shrinks. */
export function usePage<T>(items: T[], perPage: number): { visible: T[]; page: number; pages: number; setPage: (page: number) => void } {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(page, pages - 1);
  return { visible: items.slice(current * perPage, current * perPage + perPage), page: current, pages, setPage };
}

/** Page sizes offered by a paged list, as on the Docker containers widget. */
export const PAGE_SIZES = [4, 6, 8, 12, 16] as const;

/**
 * How a list widget shows a long list: so many rows per page (`itemsPerPage`:
 * a number, `'all'`, or none for the widget's default, which an older "rows
 * shown" setting still gives) and, where offered, a slow automatic scroll.
 */
export function listPagingOf(settings: WidgetSettings, fallback: number, legacy?: string): { perPage: number; autoScroll: boolean } {
  const chosen = settings.itemsPerPage;
  const old = legacy ? Number(settings[legacy]) : NaN;
  const perPage = chosen === 'all' ? Number.MAX_SAFE_INTEGER
    : typeof chosen === 'number' && chosen > 0 ? Math.round(chosen)
      : Number.isFinite(old) && old > 0 ? Math.round(old) : fallback;
  return { perPage, autoScroll: settings.autoScroll === true };
}

/** Copies of a list, just enough for whole rows in that many columns. */
export function loopedList<T>(list: readonly T[], columns = 1): T[] {
  if (!list.length) return [];
  let copies = 1;
  while ((list.length * copies) % columns !== 0) copies++;
  return Array.from({ length: copies }, () => list).flat();
}

/** The element holding the rows: the first one under `root` with more than one child. */
function rowsOf(root: HTMLElement | null): HTMLElement | null {
  let element = root?.firstElementChild as HTMLElement | null;
  while (element && element.children.length === 1) element = element.firstElementChild as HTMLElement | null;
  return element;
}

/**
 * A long list of a widget, the Docker containers way: a page of rows with
 * "‹ 1 / 3 ›" under it, or, with automatic scrolling, every row going by in a
 * slow endless loop as tall as one page, paused under the pointer (and still
 * when the system asks for less motion). `render` lays the rows out (one
 * column, a grid…), each with the key it is given.
 */
export function PagedList<T>({ items, perPage, autoScroll = false, keyOf, render }: {
  items: readonly T[];
  perPage: number;
  autoScroll?: boolean;
  keyOf: (item: T) => string;
  render: (rows: { item: T; key: string }[]) => React.ReactNode;
}) {
  const { t } = useI18n();
  const [page, setPage] = useState(0);
  const loop = autoScroll && items.length > perPage;
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ height: number; shift: number } | null>(null);
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(page, pages - 1);
  // Read from the rows themselves: a loop holds no more copies than its columns need.
  const [columns, setColumns] = useState(1);
  const looped = useMemo(() => loop ? loopedList(items, columns) : [], [loop, items, columns]);

  // One page tall, and the loop moves by exactly one copy of the list (gaps and lines included).
  useLayoutEffect(() => {
    if (!loop) return undefined;
    const measure = () => {
      const rows = rowsOf(track.current);
      const children = rows ? Array.from(rows.children) as HTMLElement[] : [];
      if (children.length <= looped.length || !rows!.clientWidth) return;
      const top = children[0].offsetTop;
      setColumns(Math.max(1, children.findIndex(child => child.offsetTop !== top)));
      const height = (children[Math.min(perPage, children.length - 1)]?.offsetTop ?? top) - top;
      const shift = children[looped.length].offsetTop - top;
      // At once too: the page may measure this widget before React draws the new size, and
      // would keep the height of the whole list unrolled.
      if (frame.current && height > 0) frame.current.style.height = `${height}px`;
      setSize(previous => previous && previous.height === height && previous.shift === shift ? previous : { height, shift });
    };
    measure();
    const rows = rowsOf(track.current);
    if (!rows) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(rows);
    return () => observer.disconnect();
  }, [loop, looped.length, perPage]);

  if (loop) {
    const rows = [...looped, ...looped].map((item, index) => ({ item, key: `${index}:${keyOf(item)}` }));
    return (
      <div ref={frame} className="ndw-loop" style={{ height: size?.height || undefined, '--ndw-loop-shift': `${size?.shift ?? 0}px`, '--ndw-loop-time': `${Math.max(8, (size?.shift ?? 0) / 26)}s` } as React.CSSProperties}>
        <div ref={track} className={`ndw-loop-track ${size ? 'is-running' : ''}`}>{render(rows)}</div>
      </div>
    );
  }
  const visible = items.slice(current * perPage, current * perPage + perPage);
  return (
    <>
      {render(visible.map(item => ({ item, key: keyOf(item) })))}
      {pages > 1 && (
        <div className="ndw-pager ndw-list-pager">
          <IconButton label={t('widgets.grid.previous')} disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft /></IconButton>
          <span className="ndw-pager-count">{t('widgets.grid.page', { current: current + 1, total: pages })}</span>
          <IconButton label={t('widgets.grid.next')} disabled={current === pages - 1} onClick={() => setPage(current + 1)}><ChevronRight /></IconButton>
        </div>
      )}
    </>
  );
}

/** Rows per page and, when offered, automatic scrolling, for a list widget's dialog. */
export function ListPagingSettings({ draft, change, fallback, legacy, autoScroll = true }: {
  draft: WidgetSettings;
  change: (patch: WidgetSettings) => void;
  fallback: number;
  /** An older "rows shown" setting, cleared once a page size is chosen. */
  legacy?: string;
  autoScroll?: boolean;
}) {
  const { t } = useI18n();
  const chosen = draft.itemsPerPage;
  // A widget that shows everything by default needs no "Default" entry.
  const unlimited = fallback === Number.MAX_SAFE_INTEGER;
  const value = chosen === 'all' ? 'all' : typeof chosen === 'number' ? String(chosen) : unlimited ? 'all' : 'default';
  const sizes = [...new Set([...PAGE_SIZES, ...(typeof chosen === 'number' ? [chosen] : [])])].sort((a, b) => a - b);
  const options = [
    ...(unlimited ? [] : [{ value: 'default', label: t('widgets.paging.default', { count: listPagingOf({ [legacy ?? '']: draft[legacy ?? ''] }, fallback, legacy).perPage }) }]),
    { value: 'all', label: t('widgets.paging.all') },
    ...sizes.map(count => ({ value: String(count), label: t('widgets.paging.count', { count }) })),
  ];
  return (
    <>
      <CalmeField label={t('widgets.paging.perPage')}>
        <CustomSelect ariaLabel={t('widgets.paging.perPage')} value={value} options={options}
          onChange={next => change({ itemsPerPage: next === 'default' ? null : next === 'all' ? 'all' : Number(next), ...(legacy && next !== 'default' ? { [legacy]: null } : {}) })} />
      </CalmeField>
      {autoScroll && (
        <CalmeRow label={t('widgets.paging.autoScroll')} info={t('widgets.paging.autoScrollHint')}>
          <Switch label={t('widgets.paging.autoScroll')} checked={draft.autoScroll === true} onChange={on => change({ autoScroll: on || null })} />
        </CalmeRow>
      )}
    </>
  );
}

/** Layout and page size of a paged grid, for a widget's dialog. */
export function PagedGridSettings({ draft, change }: { draft: WidgetSettings; change: (patch: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <>
      <CalmeField label={t('widgets.grid.mode')} info={t('widgets.grid.modeHint')}>
        <Segmented label={t('widgets.grid.mode')} value={pick(draft.gridMode, GRID_MODES, 'pages')} options={GRID_MODES.map(value => ({ value, label: t(`widgets.grid.mode.${value}`) }))} onChange={value => change({ gridMode: value === 'pages' ? null : value })} />
      </CalmeField>
      <CalmeRow label={t('widgets.grid.perPage')}>
        <CalmeSlider label={t('widgets.grid.perPage')} value={perPageOf(draft)} min={PER_PAGE_MIN} max={PER_PAGE_MAX} step={1} onChange={value => change({ perPage: value })} onCommit={value => change({ perPage: value })} format={String} />
      </CalmeRow>
    </>
  );
}

export function perPageOf(settings: WidgetSettings): number {
  return bounded(settings.perPage, PER_PAGE_MIN, PER_PAGE_MAX, 8);
}

/**
 * Which saved sources a widget shows (feeds, symbols): all of them (new ones
 * appear by themselves), or a selection made of compact chips that scroll
 * past a few rows. `null` means all.
 */
export function SourceChoice({ label, items, value, onChange, all = 'widgets.sources.all' }: {
  label: string;
  /** The words for every one of them (`{count}`), where another gender is needed. */
  all?: string;
  items: readonly { id: string; name: string; detail?: string }[];
  value: unknown;
  onChange: (ids: string[] | null) => void;
}) {
  const { t } = useI18n();
  const selection = Array.isArray(value);
  const chosen = selection ? items.filter(item => (value as unknown[]).includes(item.id)).map(item => item.id) : items.map(item => item.id);
  const toggle = (id: string) => onChange(items.filter(item => (item.id === id) !== chosen.includes(item.id)).map(item => item.id));
  return (
    <div className="ndw-symbol-choice">
      <Segmented
        label={label}
        value={selection ? 'some' : 'all'}
        options={[{ value: 'all', label: t(all, { count: items.length }) }, { value: 'some', label: t('widgets.sources.some') }]}
        onChange={next => onChange(next === 'all' ? null : chosen)}
      />
      {selection && (
        <Chips label={label} className="ndw-symbol-chips">
          {items.map(item => (
            <Chip key={item.id} pressed={chosen.includes(item.id)} onClick={() => toggle(item.id)} title={[item.name, item.detail].filter(Boolean).join(' · ')}>{item.name}</Chip>
          ))}
        </Chips>
      )}
    </div>
  );
}

/** Columns of a list widget: automatic (from its width) or a fixed number. */
export const COLUMN_CHOICES = ['auto', '1', '2', '3', '4'] as const;

/**
 * How many columns a list widget shows: its choice, never narrower than
 * `minColumn` px each (a stretched widget spreads its rows side by side).
 */
export function columnsOf(settings: WidgetSettings, width: number, minColumn: number): number {
  const choice = pick(String(settings.columns), COLUMN_CHOICES, 'auto');
  const fit = Math.max(1, Math.floor((width + 22) / (minColumn + 22)));
  return Math.min(4, choice === 'auto' ? fit : Math.min(Number(choice), fit));
}

/** Rows laid out in `columns` columns, a line between rows (none above the first). */
export function ColumnRows({ columns, className = '', children }: { columns: number; className?: string; children: React.ReactNode }) {
  if (columns <= 1) return <div className={`ndw-rows ${className}`}>{children}</div>;
  return (
    <div className="ndw-columns-clip">
      <div className={`ndw-rows is-columns ${className}`} style={{ '--ndw-cols': columns } as React.CSSProperties}>{children}</div>
    </div>
  );
}

/** The Columns choice of a list widget's dialog. */
export function ColumnsSetting({ draft, change }: { draft: WidgetSettings; change: (patch: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <CalmeField label={t('widgets.columns')} info={t('widgets.columnsHint')}>
      <Segmented label={t('widgets.columns')} value={pick(String(draft.columns), COLUMN_CHOICES, 'auto')} options={COLUMN_CHOICES.map(value => ({ value, label: value === 'auto' ? t('widgets.columns.auto') : value }))} onChange={value => change({ columns: value === 'auto' ? null : Number(value) })} />
    </CalmeField>
  );
}
