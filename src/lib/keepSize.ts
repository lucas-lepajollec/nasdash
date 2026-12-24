/**
 * A page of the dashboard left for another one stays mounted, hidden: everything in it is then 0 px wide. A widget
 * that took that for its width would draw one frame of its narrowest layout when the page comes back, then jump to
 * the right one. Every width a layout depends on is read through this: out of sight, the last one is kept.
 *
 * Same reason for `decoding="sync"` on the pictures of widgets: with `async`, a page that comes back is painted once
 * without them.
 */
export function onWidth(set: (width: number) => void): ResizeObserverCallback {
  return entries => {
    const width = Math.round(entries[0]?.contentRect.width ?? 0);
    if (width > 0) set(width);
  };
}
