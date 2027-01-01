'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '@/i18n/I18nProvider';
import { WIDGET_CATALOG } from '@/lib/widgets/catalog';
import '../../app/tour.css';
import { Button } from '@/components/ui/Button';

/**
 * The guided tour: it opens the real screens one after the other (edit mode, the library, a page of the settings)
 * and says in a card, always in the same place, what they are for. Nothing is pointed at from afar, so nothing can
 * be missed, and nothing it opens is changed. Shown once after the first-run guide, and again from Settings → Help.
 */

/** What the dashboard shows during a step (`src/app/page.tsx` opens it). */
export type TourPlace = { edit?: boolean; library?: string; settings?: string };
interface TourStep {
  id: string;
  place?: TourPlace;
  /** `[data-tour="…"]` lit on the dashboard itself; the menu instead when it is in there (phones). */
  light?: string | readonly string[];
}

/** Add a step for what is worth showing to a newcomer: its two texts, `tour.<id>.title` and `.text`, and where it is. */
export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'welcome' },
  { id: 'pages', light: 'pages' },
  { id: 'edit', place: { edit: true }, light: ['edit', 'edit-bar'] },
  { id: 'library', place: { edit: true, library: 'all' } },
  { id: 'settings', light: 'settings' },
  { id: 'integrations', place: { settings: 'integrations' } },
  { id: 'servers', place: { edit: true, library: 'docker' } },
  { id: 'media', place: { edit: true, library: 'media' } },
  { id: 'look', place: { settings: 'apparence' } },
  { id: 'notifications', place: { settings: 'notifications' } },
  { id: 'agents', place: { settings: 'ai-access' } },
  { id: 'access', place: { settings: 'security' } },
  { id: 'backups', place: { settings: 'tasks' } },
  { id: 'privacy', light: 'privacy' },
  { id: 'end', place: { settings: 'help' } },
];

const SPOT_PADDING = 6;

/** The first one on screen: the header is drawn for computers and for phones. */
const onScreen = (name: string) => Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find(element => {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
});

export function ProductTour({ onGo, onClose }: { onGo: (place: TourPlace) => void; onClose: () => void }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [spots, setSpots] = useState<readonly DOMRect[]>([]);
  const card = useRef<HTMLDivElement>(null);
  const step = TOUR_STEPS[index], last = index === TOUR_STEPS.length - 1;

  const go = useRef(onGo);
  useEffect(() => { go.current = onGo; });
  useEffect(() => { go.current(step.place ?? {}); }, [step]);
  // Whatever the way out, the dashboard is left as it was.
  useEffect(() => {
    // The settings open next time where they were left, not where the tour was.
    const KEY = 'nd_settings_last_tab', left = localStorage.getItem(KEY);
    document.body.classList.add('is-touring');
    return () => {
      document.body.classList.remove('is-touring');
      go.current({});
      if (left) localStorage.setItem(KEY, left); else localStorage.removeItem(KEY);
    };
  }, []);

  // What is lit may be drawn a moment later, or move with the window: followed while its step lasts.
  useLayoutEffect(() => {
    if (!step.light) { setSpots([]); return; }
    const wanted = [step.light].flat();
    let frame = 0, before = '';
    const follow = () => {
      const boxes = [...new Set(wanted.flatMap(name => onScreen(name) ?? onScreen('menu') ?? []))].map(element => element.getBoundingClientRect()), now = boxes.map(box => [box.top, box.left, box.width, box.height].join()).join(';');
      if (now !== before) { before = now; setSpots(boxes); }
      frame = window.requestAnimationFrame(follow);
    };
    follow();
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  const move = useCallback((by: number) => {
    if (index + by >= TOUR_STEPS.length) onClose();
    else setIndex(Math.max(0, index + by));
  }, [index, onClose]);
  useEffect(() => {
    const own = card.current;
    own?.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true });
    // Before the dialogs it opens: they would close on Escape, and keep the focus for themselves.
    const onKey = (event: KeyboardEvent) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (event.key === 'Escape') onClose();
      else if (by) move(by);
      else if (event.key === 'Tab') {
        const buttons = Array.from(own?.querySelectorAll<HTMLElement>('button') ?? []), at = buttons.indexOf(document.activeElement as HTMLElement);
        buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      } else if ((event.key === 'Enter' || event.key === ' ') && own?.contains(document.activeElement)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    // A dialog takes the focus as it opens: given back to the card.
    const onFocus = (event: FocusEvent) => { if (own && event.target instanceof Node && !own.contains(event.target)) own.querySelector<HTMLElement>('[data-next]')?.focus({ preventScroll: true }); };
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus);
    return () => { window.removeEventListener('keydown', onKey, true); document.removeEventListener('focusin', onFocus); };
  }, [move, onClose]);

  // Over what is lit at the bottom of the screen (the edit bar, the page dots).
  const low = spots.find(spot => spot.top > window.innerHeight / 2);
  const pad = (value: number) => value - SPOT_PADDING;
  return createPortal(
    <div className="nd-tour" role="presentation">
      {/* The page waits while it is shown: a click would leave the tour behind. */}
      <div className={`nd-tour-blocker ${step.place && !spots.length ? '' : 'is-dim'}`} />
      {spots.map((spot, at) => <div key={at} className="nd-tour-spot" aria-hidden="true" style={{ top: pad(spot.top), left: pad(spot.left), width: spot.width + SPOT_PADDING * 2, height: spot.height + SPOT_PADDING * 2 }} />)}
      <div ref={card} className={`nd-tour-card ${low ? 'is-raised' : ''}`} role="dialog" aria-modal="true" aria-labelledby="nd-tour-title" aria-describedby="nd-tour-text" style={low ? { bottom: window.innerHeight - low.top + 20 } : undefined}>
        <div className="nd-tour-words" aria-live="polite">
          <h2 id="nd-tour-title">{t(`tour.${step.id}.title`)}</h2>
          <p id="nd-tour-text">{t(`tour.${step.id}.text`, { count: WIDGET_CATALOG.filter(entry => !entry.internal).length, done: t('pages.editor.done') })}</p>
        </div>
        <div className="nd-tour-foot">
          <span className="nd-tour-progress" role="img" aria-label={t('tour.position', { current: index + 1, total: TOUR_STEPS.length })}>{TOUR_STEPS.map((item, at) => <i key={item.id} className={at <= index ? 'is-on' : ''} />)}</span>
          {!last && <Button variant="link" onClick={onClose}>{t('tour.skip')}</Button>}
          {index > 0 && <Button onClick={() => move(-1)}>{t('tour.back')}</Button>}
          <Button variant="primary" data-next onClick={() => move(1)}>{t(index === 0 ? 'tour.start' : last ? 'tour.done' : 'tour.next')}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Starts the tour on the dashboard (Settings → Help). */
export function requestProductTour() {
  window.dispatchEvent(new Event('nasdash:tour'));
}
