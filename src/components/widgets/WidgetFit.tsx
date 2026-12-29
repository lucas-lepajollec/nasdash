'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';

/**
 * Widgets that take the width of their content (the page buttons): the page
 * hears the width the content needs and gives the widget just enough grid
 * columns, keeping the side it is aligned to (`fitted` in PageView); the
 * content then stretches to those columns.
 */
export const WidgetFitContext = createContext<((px: number) => void) | null>(null);

/**
 * Reports the width `row` needs to show everything, and says when it got less
 * (`short`: `shrinking`, a name, then gives way). What it needs is always read
 * with nothing cut (`is-measuring`), so it is the same whether the name shows
 * or not. It must never depend on that: the name would hide, the widget need
 * another width, the name come back, and so on without end (Safari counts a
 * name that may shrink for less than its text). `content` lists what changes
 * what the row holds: measuring forces a layout of the page, so it is not done
 * on every render.
 */
export function useFitWidth<Row extends HTMLElement, Shrinking extends HTMLElement>(content: readonly unknown[]) {
  const report = useContext(WidgetFitContext);
  const row = useRef<Row>(null);
  const shrinking = useRef<Shrinking>(null);
  const [short, setShort] = useState(false);
  useLayoutEffect(() => {
    const node = row.current;
    if (!node) return;
    let last = 0;
    const check = () => {
      const given = node.getBoundingClientRect().width;
      // A hidden page has no width to compare with.
      if (!given) return;
      // The class is removed before anything is painted.
      node.classList.add('is-measuring');
      const px = Math.ceil(node.getBoundingClientRect().width);
      node.classList.remove('is-measuring');
      setShort(given < px - 1);
      if (Math.abs(px - last) >= 1) { last = px; report?.(px); }
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(node);
    // The name in its own font, once it has arrived.
    if (shrinking.current) observer.observe(shrinking.current);
    return () => observer.disconnect();
  }, [report, ...content]); // eslint-disable-line react-hooks/exhaustive-deps
  return { row, shrinking, short };
}
