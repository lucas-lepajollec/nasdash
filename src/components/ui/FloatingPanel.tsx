'use client';

import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';

/**
 * A panel beside the page, which stays in sight and usable: what is chosen
 * here shows there at once (a widget's look, a theme). Moved by its title on
 * a computer, a sheet at the bottom on phones. Escape closes it.
 */
export function FloatingPanel({ title, note, onClose, footer, className = '', children }: {
  title: string;
  /** One line under the title. */
  note?: React.ReactNode;
  onClose: () => void;
  footer?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('.nd-modal-overlay')) return;
      if (event.target instanceof Element && event.target.closest('[data-dialog-escape-boundary="true"]')) return;
      close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const grab = (event: React.PointerEvent) => {
    const box = panel.current?.getBoundingClientRect();
    if (!box || event.button !== 0 || (event.target as HTMLElement).closest('button') || window.innerWidth <= 960) return;
    const from = { x: event.clientX - box.left, y: event.clientY - box.top };
    const move = (next: PointerEvent) => setPlace({
      left: Math.max(8, Math.min(window.innerWidth - box.width - 8, next.clientX - from.x)),
      top: Math.max(8, Math.min(window.innerHeight - 120, next.clientY - from.y)),
    });
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <div ref={panel} className={`nd-look-panel ${className}`} role="dialog" aria-label={title} style={place && window.innerWidth > 960 ? { left: place.left, top: place.top, right: 'auto' } : undefined}>
      <header className="nd-look-head" onPointerDown={grab}>
        <div>
          <h2>{title}</h2>
          {note && <p aria-live="polite">{note}</p>}
        </div>
        <IconButton label={t('Fermer')} size="m" onClick={onClose}><X /></IconButton>
      </header>
      <div className="nd-look-body">{children}</div>
      {footer && <footer className="nd-look-foot">{footer}</footer>}
    </div>
  );
}
