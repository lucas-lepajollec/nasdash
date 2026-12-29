import { version } from '../../package.json';

/**
 * Problem reports: what an administrator can hand over about a bug that comes
 * and goes. The browser keeps the last few minutes of technical events in
 * memory; asking for a report freezes them with a description of the screen
 * at that moment, and the user saves the file. Nothing is sent or stored.
 *
 * A report holds no text from the page: element classes, sizes and styles
 * only. Addresses are removed from error messages (`withoutAddresses`).
 */

export type ProblemEventKind = 'error' | 'console' | 'request' | 'long-task' | 'layout-shift' | 'click' | 'page' | 'visibility' | 'resize';

export interface ProblemEvent {
  /** Milliseconds since the page was opened (`performance.now()`). */
  at: number;
  kind: ProblemEventKind;
  detail: string;
  ms?: number;
}

const KEEP_MS = 3 * 60_000;
const KEEP_EVENTS = 400;
const DETAIL_LENGTH = 600;

/** Removes URLs, IP addresses and e-mail addresses from a message; the path of the app's own scripts stays. */
export function withoutAddresses(text: string, origin = ''): string {
  return (origin ? text.split(origin).join('') : text)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>)]+/gi, '<address>')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<ip>')
    .replace(/(?<![\w:])(?:(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}|[0-9a-f]{1,4}::[0-9a-f]{1,4})(?![\w:])/gi, '<ip>');
}

/** The last events, bounded in number and age. */
export class EventTrail {
  private events: ProblemEvent[] = [];

  add(event: ProblemEvent) {
    this.events.push({ ...event, at: Math.round(event.at), detail: event.detail.slice(0, DETAIL_LENGTH) });
    if (this.events.length > KEEP_EVENTS) this.events.splice(0, this.events.length - KEEP_EVENTS);
  }

  recent(now: number): ProblemEvent[] {
    return this.events.filter(event => now - event.at <= KEEP_MS).sort((a, b) => a.at - b.at);
  }
}

const trail = new EventTrail();
let pointer = { x: -1, y: -1 };
let stop: (() => void) | null = null;
/** Reads the entries the browser has measured but not handed over yet. */
let flush = () => {};

/** `div.ndc-box.is-open`: which element, never its text. */
function nameOf(element: Element): string {
  const classes = typeof element.className === 'string' ? element.className.trim().split(/\s+/).filter(Boolean).slice(0, 6) : [];
  return [element.tagName.toLowerCase(), ...classes].join('.');
}

function messageOf(value: unknown): string {
  const text = value instanceof Error ? value.stack || `${value.name}: ${value.message}` : String(value);
  return withoutAddresses(text, window.location.origin);
}

/** Starts keeping events; returns how to stop (one recorder at a time). */
export function startProblemRecorder(): () => void {
  if (stop) return stop;
  const add = (kind: ProblemEventKind, detail: string, extra: Partial<ProblemEvent> = {}) => trail.add({ at: performance.now(), kind, detail, ...extra });
  const controller = new AbortController();
  const listen = { capture: true, passive: true, signal: controller.signal };

  window.addEventListener('error', event => {
    if (event.error || event.message) add('error', messageOf(event.error ?? event.message));
  }, listen);
  window.addEventListener('unhandledrejection', event => add('error', messageOf(event.reason)), listen);
  window.addEventListener('pointermove', event => { pointer = { x: event.clientX, y: event.clientY }; }, listen);
  window.addEventListener('click', event => { if (event.target instanceof Element) add('click', nameOf(event.target.closest('button, a, [role]') ?? event.target)); }, listen);
  window.addEventListener('resize', () => add('resize', `${window.innerWidth}×${window.innerHeight}`), listen);
  document.addEventListener('visibilitychange', () => add('visibility', document.visibilityState), listen);

  const consoleError = console.error;
  const recordedError = (...values: unknown[]) => { add('console', values.map(messageOf).join(' ')); consoleError.apply(console, values); };
  console.error = recordedError;

  const observers: { disconnect: () => void; flush: () => void }[] = [];
  const observe = (type: string, read: (entry: PerformanceEntry) => void) => {
    if (typeof PerformanceObserver === 'undefined' || !PerformanceObserver.supportedEntryTypes?.includes(type)) return;
    const observer = new PerformanceObserver(list => list.getEntries().forEach(read));
    observer.observe({ type, buffered: true });
    observers.push({ disconnect: () => observer.disconnect(), flush: () => observer.takeRecords().forEach(read) });
  };
  observe('longtask', entry => trail.add({ at: entry.startTime, kind: 'long-task', detail: '', ms: Math.round(entry.duration) }));
  observe('layout-shift', entry => {
    const { value, sources } = entry as PerformanceEntry & { value: number; sources?: { node?: Node | null }[] };
    if (value < 0.001) return;
    const moved = (sources ?? []).map(source => source.node).filter((node): node is Element => node instanceof Element).map(nameOf);
    trail.add({ at: entry.startTime, kind: 'layout-shift', detail: `${value.toFixed(4)} ${moved.join(', ')}` });
  });
  observe('resource', entry => {
    const { name, responseStatus, duration, responseEnd } = entry as PerformanceResourceTiming;
    const url = new URL(name, window.location.href);
    // The app's own requests, without their parameters; other sites are only counted.
    const path = url.origin === window.location.origin ? url.pathname : '<other site>';
    if (path.startsWith('/_next/')) return;
    trail.add({ at: responseEnd, kind: 'request', detail: `${responseStatus || '?'} ${path}`, ms: Math.round(duration) });
  });

  flush = () => observers.forEach(observer => observer.flush());
  stop = () => {
    controller.abort();
    observers.forEach(observer => observer.disconnect());
    // Another tool may have wrapped the console since: leave its wrapper in place.
    if (console.error === recordedError) console.error = consoleError;
    flush = () => {};
    stop = null;
  };
  return stop;
}

/** The page shown changed (its number in the menu: a page's name is the user's). */
export function recordPageShown(index: number) {
  trail.add({ at: performance.now(), kind: 'page', detail: `page ${index + 1}` });
}

const STYLES = ['position', 'zIndex', 'opacity', 'transform', 'filter', 'backdropFilter', 'mixBlendMode', 'willChange', 'contain', 'overflow', 'borderRadius', 'backgroundColor', 'boxShadow', 'visibility'] as const;
const PLAIN = new Set(['', 'none', 'auto', 'normal', 'static', 'visible', '0px', 'rgba(0, 0, 0, 0)']);

function describe(element: Element) {
  const box = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const styles = Object.fromEntries(STYLES.map(name => [name, String(style[name] ?? '')])
    .filter(([name, value]) => !PLAIN.has(value) && !(name === 'opacity' && value === '1')).map(([name, value]) => [name, withoutAddresses(value)]));
  return { element: nameOf(element), box: [box.x, box.y, box.width, box.height].map(value => Math.round(value * 100) / 100), styles };
}

/** Elements the browser may paint on a surface of their own: where most drawing glitches come from. */
function layers() {
  const found: ReturnType<typeof describe>[] = [];
  for (const element of document.querySelectorAll('body *')) {
    if (found.length >= 200) break;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height || box.bottom < 0 || box.top > window.innerHeight) continue;
    const style = getComputedStyle(element);
    const own = [style.backdropFilter, style.filter, style.transform, style.mixBlendMode, style.willChange].some(value => value && !PLAIN.has(value))
      || element.tagName === 'CANVAS' || element.tagName === 'VIDEO' || element.tagName === 'IFRAME';
    if (own) found.push(describe(element));
  }
  return found;
}

function graphicsCard(): string {
  try {
    const context = document.createElement('canvas').getContext('webgl');
    const info = context?.getExtension('WEBGL_debug_renderer_info');
    const name = context && info ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch { return 'unknown'; }
}

/** The screen and the last minutes, as they are now. Reads only: changes nothing on the page. */
export function captureProblem() {
  flush();
  const now = performance.now();
  const { x, y } = pointer;
  return {
    format: 1,
    app: { name: 'NasDash', version },
    takenAt: new Date().toISOString(),
    openForSeconds: Math.round(now / 1000),
    pointer: { x, y, elements: x < 0 ? [] : document.elementsFromPoint(x, y).slice(0, 14).map(describe) },
    widgets: Array.from(document.querySelectorAll('[data-widget-type]')).filter(element => element.getClientRects().length > 0 && !element.closest('[data-side]'))
      .map(element => ({ type: element.getAttribute('data-widget-type'), box: describe(element).box })),
    layers: layers(),
    animations: document.getAnimations().slice(0, 100).map(animation => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      return { element: target ? nameOf(target) : '', name: (animation as CSSAnimation).animationName ?? (animation as CSSTransition).transitionProperty ?? '', state: animation.playState };
    }),
    body: { classes: document.body.className.split(/\s+/).filter(name => name === 'light' || name.startsWith('theme-')), blur: document.body.style.getPropertyValue('--nd-surface-blur') || 'off', font: document.body.dataset.font ?? 'mono' },
    screen: { width: window.innerWidth, height: window.innerHeight, scrollY: Math.round(window.scrollY), pixelRatio: window.devicePixelRatio, colorDepth: window.screen.colorDepth },
    browser: { agent: navigator.userAgent, graphics: graphicsCard(), cores: navigator.hardwareConcurrency, reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches },
    events: trail.recent(now).map(event => ({ ...event, at: Math.round(event.at - now) })),
  };
}

export type ProblemCapture = ReturnType<typeof captureProblem>;
/** Whether the problem was still on screen once the report window opened: a drawing glitch often goes away then. */
export type ProblemPersistence = 'unknown' | 'gone' | 'stayed';

export function problemReportFile(capture: ProblemCapture, answers: { note: string; afterOpening: ProblemPersistence; screenshot?: string }): { name: string; text: string } {
  const report = { ...capture, note: answers.note.trim(), afterOpening: answers.afterOpening, ...(answers.screenshot ? { screenshot: answers.screenshot } : {}) };
  return { name: `nasdash-problem-${capture.takenAt.slice(0, 19).replace(/[:T]/g, '-')}.json`, text: JSON.stringify(report, null, 2) };
}
