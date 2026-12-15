/**
 * The edit mode's magnet: a dragged widget lines up with a neighbour's edge
 * when dropped close to it. On by default, switched off from the editor bar
 * and remembered by this browser.
 */
const KEY = 'nasdash.editMagnet';
const listeners = new Set<() => void>();
let enabled: boolean | null = null;

export function magnetEnabled(): boolean {
  if (enabled === null) {
    try { enabled = typeof window === 'undefined' ? true : window.localStorage.getItem(KEY) !== 'off'; } catch { enabled = true; }
  }
  return enabled;
}

export function setMagnetEnabled(next: boolean) {
  enabled = next;
  try { window.localStorage.setItem(KEY, next ? 'on' : 'off'); } catch { /* private browsing: this visit only */ }
  listeners.forEach(listener => listener());
}

export function subscribeMagnet(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
