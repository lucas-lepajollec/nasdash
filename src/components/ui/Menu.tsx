'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAnchored } from './anchored';

/**
 * A short list of actions opened by a button. It is drawn above the page, next
 * to `anchor`, so no widget or dialog can cut it or show through it. Arrows
 * move, Escape and a click elsewhere close it; focus goes back to the anchor.
 */
export function Menu({ anchor, title, items, onClose }: {
  anchor: React.RefObject<HTMLElement | null>;
  title: string;
  items: { id: string; label: React.ReactNode; onSelect: () => void }[];
  onClose: () => void;
}) {
  const { box: menu, place } = useAnchored(anchor, onClose);
  useEffect(() => { menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true }); }, [menu]);

  const leave = () => { onClose(); anchor.current?.focus(); };
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      event.stopPropagation();
      leave();
      return;
    }
    const entries = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const index = entries.indexOf(document.activeElement as HTMLElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: entries.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    entries[(next + entries.length) % entries.length]?.focus();
  };

  return createPortal(
    <div ref={menu} role="menu" aria-label={title} className="nd-menu" style={place} data-dialog-escape-boundary="true" onKeyDown={onKeyDown} onClick={event => event.stopPropagation()}>
      <span className="nd-menu-title nd-type-label" aria-hidden="true">{title}</span>
      {items.map(item => (
        <button key={item.id} type="button" role="menuitem" className="nd-menu-item" onClick={() => { leave(); item.onSelect(); }}>{item.label}</button>
      ))}
    </div>,
    document.body,
  );
}
