import type { Terminal } from '@xterm/xterm';
import { HOLD_MS } from '@/lib/scrollHold';

/**
 * Scrolling a terminal, which draws its lines itself: the browser sees nothing
 * to scroll in it. A gesture that moved it stops at its first or last line
 * instead of going on with the page (the page takes over after a pause, as for
 * the lists: `scrollHold.ts`), and fingers scroll it too, with momentum.
 */
export function terminalScroll(element: HTMLElement, term: Terminal, onMoved: () => void): () => void {
  let movedAt = 0;
  const recent = () => Date.now() - movedAt < HOLD_MS;
  const room = (lines: number) => { const buffer = term.buffer.active; return lines < 0 ? buffer.viewportY > 0 : buffer.viewportY < buffer.baseY; };

  // The terminal stops the wheel events it uses: seen on their way in, read once it had them.
  const onWheelIn = (event: WheelEvent) => { setTimeout(() => { if (event.defaultPrevented) movedAt = Date.now(); onMoved(); }, 0); };
  const onWheelOut = (event: WheelEvent) => { if (!event.defaultPrevented && !event.ctrlKey && recent()) { event.preventDefault(); movedAt = Date.now(); } };

  let y = 0, rest = 0, speed = 0, at = 0, ours: boolean | null = null, frame = 0;
  const lineHeight = () => element.clientHeight / Math.max(1, term.rows);
  /** Moves by a distance in pixels, whole lines at a time. */
  const move = (px: number) => {
    rest += px / lineHeight();
    const lines = Math.trunc(rest);
    if (!lines) return true;
    rest -= lines;
    if (!room(lines)) return false;
    term.scrollLines(lines);
    movedAt = Date.now();
    onMoved();
    return true;
  };
  const onStart = (event: TouchEvent) => { cancelAnimationFrame(frame); y = event.touches[0].clientY; rest = 0; speed = 0; at = event.timeStamp; ours = event.touches.length === 1 ? null : false; };
  const onMove = (event: TouchEvent) => {
    if (ours === false) return;
    const next = event.touches[0].clientY, px = y - next;
    if (!px) return;
    // Decided on the first movement: the terminal's while it has lines that way (or just had), else the page's.
    ours ??= room(px) || recent();
    if (!ours) return;
    if (event.cancelable) event.preventDefault();
    speed = px / Math.max(1, event.timeStamp - at);
    y = next; at = event.timeStamp;
    move(px);
    // Still swiping at its first line: the page waits for a pause.
    movedAt = Date.now();
  };
  const onEnd = (event: TouchEvent) => {
    if (!ours || event.timeStamp - at > 60) return;
    let last = performance.now();
    const glide = (now: number) => {
      const elapsed = now - last;
      last = now;
      speed *= 0.95 ** (elapsed / 16);
      if (Math.abs(speed) > 0.03 && move(speed * elapsed)) frame = requestAnimationFrame(glide);
    };
    frame = requestAnimationFrame(glide);
  };
  element.addEventListener('wheel', onWheelIn, { passive: true, capture: true });
  element.addEventListener('wheel', onWheelOut, { passive: false });
  element.addEventListener('touchstart', onStart, { passive: true });
  element.addEventListener('touchmove', onMove, { passive: false });
  element.addEventListener('touchend', onEnd, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    element.removeEventListener('wheel', onWheelIn, { capture: true });
    element.removeEventListener('wheel', onWheelOut);
    element.removeEventListener('touchstart', onStart);
    element.removeEventListener('touchmove', onMove);
    element.removeEventListener('touchend', onEnd);
  };
}
