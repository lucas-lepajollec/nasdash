'use client';

import { useCallback, useState } from 'react';
import { listShape } from './listShape';

/**
 * Exactly `lines` lines of `.nd-container-card`, measured: the next one starts
 * below the fold, not half visible. The ref goes on the list itself: edit mode
 * replaces the scrolling list with another one.
 */
export function useListShape(lines: number | 'all') {
  const [shape, setShape] = useState<{ height: number | null; columns: number }>({ height: null, columns: 1 });
  const list = useCallback((element: HTMLDivElement | null) => {
    if (!element || lines === 'all') return undefined;
    const measure = () => {
      // Out of sight (another page, a list just replaced), every line is at 0: that says nothing.
      if (!element.clientWidth) return;
      const cards = Array.from(element.querySelectorAll<HTMLElement>('.nd-container-card'), card => card.offsetTop);
      setShape(current => {
        const next = listShape(cards, lines);
        return current.height === next.height && current.columns === next.columns ? current : next;
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [lines]);
  return { list, shape };
}
