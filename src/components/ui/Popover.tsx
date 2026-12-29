'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAnchored } from './anchored';

/**
 * A few choices opened by a button, next to it: what they change shows at once
 * behind. For actions use `Menu`. Escape and a press elsewhere close it; focus
 * goes back to the button.
 */
export function Popover({ anchor, title, onClose, children }: {
  anchor: React.RefObject<HTMLElement | null>;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { box, place } = useAnchored(anchor, onClose);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, [box]);
  return createPortal(
    <div ref={box} role="dialog" aria-label={title} tabIndex={-1} className="nd-popover" style={place} data-dialog-escape-boundary="true" data-no-widget-drag
      onClick={event => event.stopPropagation()}
      onKeyDown={event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
        anchor.current?.focus();
      }}>
      {children}
    </div>,
    document.body,
  );
}
