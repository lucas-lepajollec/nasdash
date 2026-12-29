import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 4;
const MARGIN = 8;

/**
 * Places what a button opens (a menu, a few choices) next to it, above the
 * page, and closes it on a press elsewhere. A drop-down list opened from
 * inside is part of it.
 */
export function useAnchored(anchor: React.RefObject<HTMLElement | null>, onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  // Drawn once to be measured, unseen but able to take the focus.
  const [place, setPlace] = useState<React.CSSProperties>({ opacity: 0 });
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useLayoutEffect(() => {
    const measure = () => {
      const from = anchor.current?.getBoundingClientRect();
      const list = box.current;
      if (!from || !list) return;
      const height = list.offsetHeight;
      const below = window.innerHeight - from.bottom - GAP - MARGIN;
      const top = below >= height || below >= from.top ? from.bottom + GAP : Math.max(MARGIN, from.top - GAP - height);
      setPlace({ top, left: Math.max(MARGIN, Math.min(from.right, window.innerWidth - MARGIN) - list.offsetWidth) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [anchor]);

  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!box.current?.contains(target) && !anchor.current?.contains(target) && !target.closest?.('.nd-custom-select-menu')) close.current();
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [anchor]);

  return { box, place };
}
