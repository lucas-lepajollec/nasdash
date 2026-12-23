/**
 * Inner lists and the page: a gesture that scrolls a list stops at its end.
 * The page moves only after a pause, so a long swipe back to the top of a list
 * never carries the whole dashboard away, and nobody is stuck over a list
 * either (a permanent `overscroll-behavior: contain` would do that on phones,
 * where a list can fill the screen).
 */

/** Pause after which the page takes the gesture again. */
export const HOLD_MS = 700;
/** Momentum goes on by itself after the fingers left. */
const MOMENTUM_MS = 3000;

/** The nearest element above `target` that scrolls up and down by itself (never the page). */
export function innerScroller(target: EventTarget | null): HTMLElement | null {
  for (let element = target instanceof Element ? target : null; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
    if (!(element instanceof HTMLElement) || element.scrollHeight <= element.clientHeight + 1) continue;
    if (/auto|scroll/.test(getComputedStyle(element).overflowY)) return element;
  }
  return null;
}

/** Whether it has room left in that direction (`delta` > 0: towards its end). */
export function canScroll(element: { scrollTop: number; scrollHeight: number; clientHeight: number }, delta: number): boolean {
  return delta < 0 ? element.scrollTop > 0 : delta > 0 && element.scrollTop + element.clientHeight < element.scrollHeight - 1;
}

/** Watches the whole document; returns what stops it. */
export function holdInnerScrolls(): () => void {
  const held = new Map<HTMLElement, number>();
  let lastInput = 0;
  let touchY = 0, touchStart = 0;
  // Refused while held, at the end of the list only. Not `overscroll-behavior`: Chrome keeps
  // applying it to a pointer that has not moved, long after the property is gone.
  const refuse = (event: Event, delta: number) => { if (event.cancelable && delta && !canScroll(event.currentTarget as HTMLElement, delta)) event.preventDefault(); };
  const refuseWheel = (event: WheelEvent) => { if (!event.ctrlKey) refuse(event, event.deltaY); };
  const refuseTouch = (event: TouchEvent) => refuse(event, touchStart - (event.touches[0]?.clientY ?? touchStart));
  const release = (element: HTMLElement) => {
    held.delete(element);
    element.removeEventListener('wheel', refuseWheel);
    element.removeEventListener('touchmove', refuseTouch);
  };
  const hold = (element: HTMLElement) => {
    window.clearTimeout(held.get(element));
    if (!held.has(element)) {
      element.addEventListener('wheel', refuseWheel, { passive: false });
      element.addEventListener('touchmove', refuseTouch, { passive: false });
    }
    held.set(element, window.setTimeout(() => release(element), HOLD_MS));
  };
  const moved = (target: EventTarget | null, delta: number) => {
    if (!delta) return;
    lastInput = Date.now();
    const element = innerScroller(target);
    if (element && (held.has(element) || canScroll(element, delta))) hold(element);
  };
  const onWheel = (event: WheelEvent) => { if (!event.ctrlKey) moved(event.target, event.deltaY); };
  const onTouchStart = (event: TouchEvent) => { touchY = touchStart = event.touches[0]?.clientY ?? 0; };
  const onTouchMove = (event: TouchEvent) => {
    const y = event.touches[0]?.clientY ?? touchY;
    moved(event.target, touchY - y);
    touchY = y;
  };
  const onScroll = (event: Event) => {
    if (event.target instanceof HTMLElement && held.has(event.target) && Date.now() - lastInput < MOMENTUM_MS) hold(event.target);
  };
  const options = { passive: true, capture: true } as const;
  window.addEventListener('wheel', onWheel, options);
  window.addEventListener('touchstart', onTouchStart, options);
  window.addEventListener('touchmove', onTouchMove, options);
  window.addEventListener('scroll', onScroll, options);
  return () => {
    window.removeEventListener('wheel', onWheel, options);
    window.removeEventListener('touchstart', onTouchStart, options);
    window.removeEventListener('touchmove', onTouchMove, options);
    window.removeEventListener('scroll', onScroll, options);
    for (const [element, timer] of held) { window.clearTimeout(timer); release(element); }
  };
}
