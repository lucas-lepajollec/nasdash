import type { Page, WidgetInstance, WidgetSettings } from './types';

/**
 * A widget's own look (`settings.look`): each value wins over Appearance, for
 * this widget only; what is absent follows Appearance. The names of the
 * variables are the ones Appearance sets on the body, so whatever a widget is
 * made of follows without knowing about it (`src/app/widget-look.css`).
 */
export interface WidgetLook {
  /** 0–1. */
  opacity?: number;
  /** px, 0–24. */
  blur?: number;
  /** px, 0–32. */
  radius?: number;
  /** px, 0–20. */
  softEdges?: number;
  outline?: boolean;
  /** #rrggbb. */
  accent?: string;
}
export const LOOK_KEYS = ['opacity', 'blur', 'radius', 'softEdges', 'outline', 'accent'] as const;

const between = (value: unknown, min: number, max: number) => (typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : undefined);

export function readLook(settings: WidgetSettings | undefined): WidgetLook {
  const raw = settings?.look;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const look: WidgetLook = {
    opacity: between(raw.opacity, 0, 1),
    blur: between(raw.blur, 0, 24),
    radius: between(raw.radius, 0, 32),
    softEdges: between(raw.softEdges, 0, 20),
    outline: typeof raw.outline === 'boolean' ? raw.outline : undefined,
    accent: typeof raw.accent === 'string' && /^#[0-9a-f]{6}$/i.test(raw.accent) ? raw.accent : undefined,
  };
  for (const key of LOOK_KEYS) if (look[key] === undefined) delete look[key];
  return look;
}

export const hasLook = (look: WidgetLook) => LOOK_KEYS.some(key => look[key] !== undefined);

/** What goes on the widget's element: variables, and the attributes the stylesheet reads. */
export function lookProps(look: WidgetLook): { style: Record<string, string>; data: Record<string, string> } {
  const style: Record<string, string> = {}, data: Record<string, string> = {};
  if (!hasLook(look)) return { style, data };
  data['data-look'] = '';
  if (look.opacity !== undefined) {
    style['--nd-card-bg-opacity'] = String(look.opacity);
    style['--nd-card-bg'] = `rgba(var(--nd-card-bg-rgb), ${look.opacity})`;
  }
  if (look.blur !== undefined) { style['--nd-surface-blur'] = `${look.blur}px`; data['data-look-blur'] = look.blur ? 'on' : 'off'; }
  if (look.radius !== undefined) style['--nd-card-radius'] = `${look.radius}px`;
  if (look.softEdges !== undefined) { style['--nd-soft-edge'] = `${look.softEdges}px`; data['data-look-soft'] = look.softEdges ? 'on' : 'off'; }
  if (look.outline !== undefined) data['data-look-outline'] = look.outline ? 'on' : 'off';
  if (look.accent) {
    style['--nd-accent'] = look.accent;
    style['--nd-accent-glow'] = `color-mix(in srgb, ${look.accent} 14%, transparent)`;
    style['--nd-accent-dim'] = `color-mix(in srgb, ${look.accent} 50%, transparent)`;
    data['data-look-accent'] = '';
  }
  return { style, data };
}

const VARIABLES = ['--nd-card-bg-opacity', '--nd-card-bg', '--nd-surface-blur', '--nd-card-radius', '--nd-soft-edge', '--nd-accent', '--nd-accent-glow', '--nd-accent-dim'];
const ATTRIBUTES = ['data-look', 'data-look-blur', 'data-look-soft', 'data-look-outline', 'data-look-accent'];
/** Shows a look at once, without drawing the widget again: a slider being moved. */
export function previewLook(element: HTMLElement, look: WidgetLook) {
  const { style, data } = lookProps(look);
  for (const name of VARIABLES) if (style[name] === undefined) element.style.removeProperty(name); else element.style.setProperty(name, style[name]);
  for (const name of ATTRIBUTES) if (data[name] === undefined) element.removeAttribute(name); else element.setAttribute(name, data[name]);
}

/** `null` gives a value back to Appearance. */
export type LookPatch = { [K in keyof WidgetLook]?: WidgetLook[K] | null };

/** Every value given back to Appearance. */
export const NO_LOOK: LookPatch = Object.fromEntries(LOOK_KEYS.map(key => [key, null]));

export function patchedLook(look: WidgetLook, patch: LookPatch): WidgetLook {
  const next = { ...look } as Record<string, unknown>;
  for (const [key, value] of Object.entries(patch)) if (value === null || value === undefined) delete next[key]; else next[key] = value;
  return next as WidgetLook;
}

/** Changes the look of several widgets as one step; without a look left, the setting goes too. */
export function setLook(page: Page, ids: readonly string[], patch: LookPatch): Page {
  let changed = false;
  const widgets = page.widgets.map((widget): WidgetInstance => {
    if (!ids.includes(widget.id)) return widget;
    const before = readLook(widget.settings);
    const look = patchedLook(before, patch);
    if (LOOK_KEYS.every(key => look[key] === before[key])) return widget;
    changed = true;
    const { look: _look, ...rest } = widget.settings;
    return { ...widget, settings: hasLook(look) ? { ...rest, look: { ...look } as WidgetSettings } : rest };
  });
  return changed ? { ...page, widgets } : page;
}

/** One value for several widgets: `mixed` when they do not all have the same. */
export function commonLook<K extends keyof WidgetLook>(widgets: readonly WidgetInstance[], key: K): { value: WidgetLook[K]; mixed: boolean } {
  const values = widgets.map(widget => readLook(widget.settings)[key]);
  return { value: values[0], mixed: values.some(value => value !== values[0]) };
}

// ---------- Choosing the widgets (edit mode) ----------

/** The widgets being dressed, or null outside this mode. Outside React: only the widgets concerned are drawn again. */
let picked: readonly string[] | null = null;
const listeners = new Set<() => void>();
export const pickedWidgets = () => picked;
export function setPickedWidgets(ids: readonly string[] | null) {
  if (picked === ids) return;
  picked = ids;
  listeners.forEach(listener => listener());
}
export function togglePickedWidget(id: string) {
  if (picked) setPickedWidgets(picked.includes(id) ? picked.filter(other => other !== id) : [...picked, id]);
}
export function subscribePicked(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
