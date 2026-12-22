'use client';

import React, { useEffect, useRef } from 'react';

/**
 * Yes or no (docs/DESIGN_SYSTEM.md, "Tabs and choices"; look in
 * src/app/choices.css). A Switch acts at once; a Checkbox picks things in a
 * list, before something is done with them.
 */

type SwitchProps = {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** Under way: it cannot be pressed again. */
  busy?: boolean;
  title?: string;
  /** Placement only. */
  className?: string;
  ref?: React.Ref<HTMLButtonElement>;
} & (
  /** What it turns on, when a row already says it. */
  | { label: string; children?: undefined }
  /** What it turns on, written beside it. */
  | { label?: undefined; children: React.ReactNode }
);

export function Switch({ checked, onChange, label, disabled, busy, title, className, children, ref }: SwitchProps) {
  return (
    <button ref={ref} type="button" role="switch" aria-checked={checked} aria-label={label} aria-busy={busy || undefined} title={title} disabled={disabled || busy}
      className={['nd-switch', children !== undefined && 'has-text', className].filter(Boolean).join(' ')} onClick={() => onChange(!checked)}>
      {children !== undefined && <span className="nd-switch-text">{children}</span>}
      <span className="nd-switch-track" aria-hidden="true" />
    </button>
  );
}

type BoxProps = Omit<React.ComponentPropsWithoutRef<'input'>, 'type' | 'className' | 'onChange' | 'checked'> & {
  checked: boolean;
  onChange: () => void;
  /** Some of what it stands for is chosen, not all. */
  partial?: boolean;
};

/** A box alone: give it an `aria-label`, or a <label> around it. */
export function Checkbox({ checked, partial = false, onChange, ...props }: BoxProps) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => { if (box.current) box.current.indeterminate = partial; }, [partial]);
  return <input {...props} ref={box} type="checkbox" className="nd-check" checked={checked} onChange={onChange} />;
}

/** A box and what it picks, on a line of a list. */
export function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: () => void; children: React.ReactNode }) {
  return <label className="nd-check-row"><Checkbox checked={checked} onChange={onChange} />{children}</label>;
}

/** One line out of several: `name` ties them together. */
export function Radio({ name, checked, onSelect, children }: { name: string; checked: boolean; onSelect: () => void; children: React.ReactNode }) {
  return <label className="nd-radio"><input type="radio" name={name} className="nd-check is-round" checked={checked} onChange={onSelect} />{children}</label>;
}
