'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import type { TabDef, TabId } from '@/hooks/useTabs';
import { useI18n } from '@/i18n/I18nProvider';

/** Screens where the header becomes the phone header: large page title, search and menu buttons. */
export const MOBILE_QUERY = '(max-width: 960px)';

/** Whether the screen is a phone or tablet one (MOBILE_QUERY), following resizes. */
export function useMobileLayout(): boolean {
  return useSyncExternalStore(
    change => { const media = window.matchMedia(MOBILE_QUERY); media.addEventListener('change', change); return () => media.removeEventListener('change', change); },
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

/** Touches this close to a screen edge belong to the system (Safari's back gesture). */
const EDGE = 24;
/** Movement before deciding whether a touch is a horizontal swipe or a scroll. */
const DECIDE = 10;
/** The finger's speed is read over its last moments (ms), not over the whole gesture. */
const SPEED_WINDOW = 80;

/**
 * Whether a released swipe turns the page: pushed a third of the way, or
 * flicked. A finger that came back on its way (speed against the movement)
 * changed its mind. `dx` in px, `speed` in px/ms, both signed.
 */
export function turnsPage(dx: number, speed: number, width: number): boolean {
  const along = speed * Math.sign(dx);
  if (along < -0.2) return false;
  return Math.abs(dx) > width / 3 || (Math.abs(dx) > 24 && along > 0.3);
}

/** How long the pages take to finish on their own (ms): at the finger's speed, within bounds. */
export function settleTime(distance: number, speed: number): number {
  return Math.round(Math.max(180, Math.min(320, Math.abs(distance) / Math.max(Math.abs(speed), 1.1) * 1.4)));
}

/**
 * Where a page opens. The phone header scrolls with the page: as long as it
 * shows, both pages keep the same position; once it is gone it stays gone, and
 * each page is found where it was left. So nothing jumps when the page turns.
 */
export function openingScroll(current: number, header: number, saved: number | undefined, max: number): number {
  return Math.max(0, Math.min(max, current < header - 1 ? current : Math.max(header, saved ?? header)));
}

/** The page a swipe is heading to, for the title and the dots: they follow at once, the dashboard once the page is there. */
let heading: TabId | null = null;
const headingListeners = new Set<() => void>();
function setHeading(id: TabId | null) {
  if (heading === id) return;
  heading = id;
  headingListeners.forEach(listener => listener());
}
export function useHeadingTab(activeTab: TabId): TabId {
  return useSyncExternalStore(
    listener => { headingListeners.add(listener); return () => { headingListeners.delete(listener); }; },
    () => heading,
    () => null,
  ) ?? activeTab;
}

/** Elements that use horizontal movement themselves: fields, charts, drag handles and horizontal scrollers. */
function usesHorizontalMovement(target: EventTarget | null, root: HTMLElement): boolean {
  let node = target instanceof Element ? target : null;
  if (node?.closest('input, textarea, select, [contenteditable="true"], .ndc-chart, [data-no-swipe]')) return true;
  while (node && node !== root) {
    if (node instanceof HTMLElement) {
      const style = window.getComputedStyle(node);
      if (style.touchAction === 'none') return true;
      if (node.scrollWidth > node.clientWidth + 1 && /(auto|scroll)/.test(style.overflowX)) return true;
    }
    node = node.parentElement;
  }
  return false;
}

const EASE = 'cubic-bezier(0.25, 0.8, 0.3, 1)';
/** Room between two pages while they slide (px). */
const GAP = 12;

/**
 * On a phone, a horizontal swipe turns the page: the page and its neighbour,
 * already laid out beside it (`data-side`, see .nd-page-side in mobile.css),
 * follow the finger together, then finish the way they were pushed. Both only
 * ever move: any transparency on a page would switch off the blur of its
 * widgets, as they could no longer see the wallpaper behind it.
 *
 * `next` gives the page on that side, `onTurn` shows it. The returned function
 * turns the page without a finger (the dots).
 */
export function usePageSwipe(
  root: HTMLElement | null,
  { enabled, activeTab, next, onTurn }: { enabled: boolean; activeTab: TabId; next: (direction: 1 | -1) => TabId | undefined; onTurn: (id: TabId) => void },
): (id: TabId) => void {
  const props = useRef({ next, onTurn });
  useEffect(() => { props.current = { next, onTurn }; });
  const slideTo = useRef<((direction: 1 | -1) => void) | null>(null);

  // Each page keeps its own scroll position.
  const scrolls = useRef(new Map<TabId, number>());
  const shown = useRef(activeTab);
  const scrollY = useRef(0);
  useLayoutEffect(() => {
    if (shown.current === activeTab) return;
    const from = shown.current;
    shown.current = activeTab;
    setHeading(null);
    if (!root || !window.matchMedia(MOBILE_QUERY).matches) return;
    const at = scrollY.current;
    scrolls.current.set(from, at);
    const top = openingScroll(at, root.offsetTop, scrolls.current.get(activeTab), document.documentElement.scrollHeight - window.innerHeight);
    scrollY.current = top;
    window.scrollTo({ top, behavior: 'instant' });
  }, [activeTab, root]);
  useEffect(() => {
    const read = () => { scrollY.current = window.scrollY; };
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, []);

  useEffect(() => {
    if (!root || !enabled) return;
    const media = window.matchMedia(MOBILE_QUERY);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let start: { x: number; y: number } | null = null;
    let trail: { x: number; time: number }[] = [];
    let horizontal = false;
    let shift = 0;
    let frame = 0;
    let page: HTMLElement | null = null;
    let sides: { direction: 1 | -1; element: HTMLElement }[] = [];
    /** Ends the movement under way at once, when a new touch arrives before it is over. */
    let finish: (() => void) | null = null;

    const width = () => root.clientWidth + GAP;
    const at = (x: number) => `translate3d(${x}px, 0, 0)`;

    /** Puts the neighbours beside the page, at the height they will open at. */
    const take = () => {
      page = root.querySelector<HTMLElement>(':scope > [data-active="true"]');
      if (!page) return;
      const outside = document.documentElement.scrollHeight - root.offsetHeight;
      sides = ([1, -1] as const).flatMap(direction => {
        const element = root.querySelector<HTMLElement>(`:scope > [data-side="${direction}"]`);
        const id = props.current.next(direction);
        if (!element || !id) return [];
        const open = openingScroll(window.scrollY, root.offsetTop, scrolls.current.get(id), outside + element.scrollHeight - window.innerHeight);
        element.style.top = `${window.scrollY - open}px`;
        element.style.transform = at(direction * width());
        element.style.willChange = 'transform';
        element.setAttribute('data-shown', '');
        return [{ direction, element }];
      });
      page.style.willChange = 'transform';
    };
    const place = () => {
      frame = 0;
      if (page) page.style.transform = at(shift);
      for (const side of sides) side.element.style.transform = at(side.direction * width() + shift);
    };
    const drop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      shift = 0;
      for (const element of [page, ...sides.map(side => side.element)]) {
        if (!element) continue;
        element.style.transform = element.style.willChange = element.style.top = '';
        element.removeAttribute('data-shown');
      }
      page = null;
      sides = [];
    };

    /** The pages finish on their own: to the page on that side, or back in place (0). */
    const settle = (direction: 1 | -1 | 0, speed: number) => {
      cancelAnimationFrame(frame);
      const to = -direction * width();
      const target = direction ? props.current.next(direction) : undefined;
      const duration = still.matches ? 0 : settleTime(to - shift, speed);
      const move = (element: HTMLElement, base: number) => element.animate(
        [{ transform: at(base + shift) }, { transform: at(base + to) }],
        { duration, easing: EASE, fill: 'forwards' },
      );
      const moves = [...(page ? [move(page, 0)] : []), ...sides.map(side => move(side.element, side.direction * width()))];
      if (target) setHeading(target);
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        finish = null;
        // The new page takes its place in the same frame as the slide lets go of it.
        if (target) flushSync(() => props.current.onTurn(target));
        moves.forEach(animation => animation.cancel());
        drop();
      };
      finish = end;
      // A timer too: an animation the browser suspends (hidden tab) never ends by itself.
      const timer = window.setTimeout(end, duration + 80);
      if (moves[0]) moves[0].onfinish = end;
      else end();
    };
    slideTo.current = direction => {
      finish?.();
      take();
      settle(direction, 0);
    };

    const onStart = (event: TouchEvent) => {
      if (horizontal) { onCancel(); return; }
      start = null;
      if (!media.matches || event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;
      if (usesHorizontalMovement(event.target, root)) return;
      finish?.();
      start = { x: touch.clientX, y: touch.clientY };
    };

    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0];
      if (!horizontal) {
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) < DECIDE && Math.abs(dy) < DECIDE) return;
        // A mostly vertical movement is a scroll: let it be.
        if (Math.abs(dx) < Math.abs(dy) * 1.3) { start = null; return; }
        horizontal = true;
        // The page starts from the finger's place now, without catching up on it.
        start = { x: touch.clientX, y: touch.clientY };
        trail = [];
        take();
      }
      // The swipe has the finger until it lifts: the page does not scroll under it.
      if (event.cancelable) event.preventDefault();
      const dx = touch.clientX - start.x;
      trail.push({ x: touch.clientX, time: event.timeStamp });
      while (trail.length > 2 && event.timeStamp - trail[0].time > SPEED_WINDOW) trail.shift();
      // Past the first or last page the page only gives a little.
      shift = props.current.next(dx < 0 ? 1 : -1) ? Math.max(-width(), Math.min(width(), dx)) : dx * 0.25;
      if (!frame) frame = requestAnimationFrame(place);
    };

    const onEnd = (event: TouchEvent) => {
      const from = start;
      start = null;
      if (!from || !horizontal) return;
      horizontal = false;
      const last = trail[trail.length - 1];
      const first = trail[0];
      // A finger that rested before lifting has no speed left.
      const speed = first && last && last.time > first.time && event.timeStamp - last.time < SPEED_WINDOW ? (last.x - first.x) / (last.time - first.time) : 0;
      const direction = shift < 0 ? 1 : -1;
      settle(shift && props.current.next(direction) && turnsPage(shift, speed, root.clientWidth) ? direction : 0, speed);
    };

    const onCancel = () => {
      start = null;
      if (!horizontal) return;
      horizontal = false;
      settle(0, 0);
    };

    root.addEventListener('touchstart', onStart, { passive: true });
    root.addEventListener('touchmove', onMove, { passive: false });
    root.addEventListener('touchend', onEnd, { passive: true });
    root.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      root.removeEventListener('touchstart', onStart);
      root.removeEventListener('touchmove', onMove);
      root.removeEventListener('touchend', onEnd);
      root.removeEventListener('touchcancel', onCancel);
      slideTo.current = null;
      finish?.();
      drop();
      setHeading(null);
    };
  }, [root, enabled]);

  return useCallback((id: TabId) => {
    const direction = ([1, -1] as const).find(side => props.current.next(side) === id);
    if (direction && slideTo.current && window.matchMedia(MOBILE_QUERY).matches) slideTo.current(direction);
    else props.current.onTurn(id);
  }, []);
}

/** Dots shown at most: beyond, they slide with the page shown. */
const MAX_DOTS = 7;

/**
 * Small dots at the bottom of a phone screen: where the current page sits
 * among the others. With many pages only seven show, following the page
 * shown; the outer ones get smaller when more pages lie beyond them.
 */
export function PageDots({ tabs, activeTab, onSwitch }: { tabs: TabDef[]; activeTab: TabId; onSwitch: (id: TabId) => void }) {
  const { t } = useI18n();
  const current = useHeadingTab(activeTab);
  if (tabs.length < 2) return null;
  const index = Math.max(0, tabs.findIndex(tab => tab.id === current));
  const start = tabs.length > MAX_DOTS ? Math.min(Math.max(0, index - Math.floor(MAX_DOTS / 2)), tabs.length - MAX_DOTS) : 0;
  const end = Math.min(tabs.length, start + MAX_DOTS);
  const size = (position: number) => {
    const fromStart = start > 0 ? position - start : Infinity;
    const fromEnd = end < tabs.length ? end - 1 - position : Infinity;
    const edge = Math.min(fromStart, fromEnd);
    return edge === 0 ? 'is-far' : edge === 1 ? 'is-near' : '';
  };
  return (
    <nav className="nd-page-dots nd-glass" aria-label={t('mobile.pages')} data-tour="pages">
      {tabs.slice(start, end).map((tab, offset) => (
        <button
          key={tab.id}
          type="button"
          className={`nd-page-dot ${size(start + offset)}`}
          aria-label={t(tab.name)}
          aria-current={tab.id === current ? 'page' : undefined}
          onClick={() => onSwitch(tab.id)}
        >
          <span aria-hidden="true" />
        </button>
      ))}
    </nav>
  );
}
