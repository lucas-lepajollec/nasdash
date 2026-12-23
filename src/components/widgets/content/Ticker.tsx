'use client';

import React, { useCallback, useState } from 'react';

/** Pixels a second: slow enough to read. */
const SPEED = 32;

/**
 * A tape that passes sideways, always full whatever the width: its items are
 * repeated as many times as it takes, measured. Still under the pointer, and
 * scrolled by hand when the system asks for less motion.
 */
export function Ticker<T>({ items, keyOf, render, label, className = '' }: {
  items: readonly T[];
  keyOf: (item: T) => string;
  render: (item: T) => React.ReactNode;
  /** What it says, for assistive technology. */
  label: string;
  className?: string;
}) {
  const [size, setSize] = useState({ copies: 1, seconds: 0 });
  const measure = useCallback((run: HTMLDivElement | null) => {
    const frame = run?.parentElement?.parentElement;
    if (!run || !frame) return undefined;
    const read = () => {
      const copies = Number(run.dataset.copies) || 1, one = run.scrollWidth / copies;
      if (!one || !frame.clientWidth) return;
      const next = Math.max(1, Math.ceil(frame.clientWidth / one));
      const seconds = Math.round((next * one) / SPEED);
      setSize(current => (current.copies === next && current.seconds === seconds ? current : { copies: next, seconds }));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(frame);
    observer.observe(run);
    return () => observer.disconnect();
  }, []);
  const filled = Array.from({ length: size.copies }, (_, copy) => items.map(item => <React.Fragment key={`${copy}:${keyOf(item)}`}>{render(item)}</React.Fragment>));
  // Two runs make the loop seamless; the second is hidden from assistive technology.
  return (
    <div className={`ndw-ticker ${className}`} role="marquee" aria-label={label}>
      <div className="ndw-ticker-track" style={{ animationDuration: `${size.seconds || 60}s` }}>
        <div ref={measure} data-copies={size.copies} className="ndw-ticker-run">{filled}</div>
        <div className="ndw-ticker-run" aria-hidden="true">{filled}</div>
      </div>
    </div>
  );
}
