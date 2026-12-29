'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { ADDRESS } from '@/lib/addresses';

/**
 * The eye of the header hides what should not be seen on a screenshot or over a shoulder: addresses (and their ports),
 * places, people, what is said in a terminal or in logs. A widget that shows one of these passes it through `hide`
 * (the whole of it) or `hideIn` (the addresses inside a sentence), titles and labels included: `e2e/15-hidden-information`
 * goes through every page of the demo with the eye closed and fails on what is still readable.
 */
export const HIDDEN = '•••';
export const HiddenContext = createContext(false);

export function useHidden() {
  const hidden = useContext(HiddenContext);
  const hide = useCallback(<T extends string | undefined>(text: T): T => (hidden && text ? HIDDEN as T : text), [hidden]);
  const hideIn = useCallback((text: string) => (hidden ? text.replace(ADDRESS, HIDDEN) : text), [hidden]);
  return { hidden, hide, hideIn };
}

/** Whether it is on, kept for the next visits of this browser: a reload must not show everything again. */
const KEY = 'nd-hide-info';
export function useHiddenChoice(): [boolean, () => void] {
  const [hidden, setHidden] = useState(() => { try { return typeof window !== 'undefined' && localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const toggle = useCallback(() => setHidden(current => {
    try { if (current) localStorage.removeItem(KEY); else localStorage.setItem(KEY, '1'); } catch { /* For this visit only. */ }
    return !current;
  }), []);
  return [hidden, toggle];
}
