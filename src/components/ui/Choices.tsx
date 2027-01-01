'use client';

import React from 'react';
import { Check, X } from 'lucide-react';
import { IconButton } from './Button';

/**
 * Tabs and choices (docs/DESIGN_SYSTEM.md, "Tabs and choices"; look in
 * src/app/choices.css). Pick by what is chosen, never by how it looks:
 *
 *   Tabs        another content, in the same place
 *   Segmented   a setting with two to five short values
 *   Chip        some of many, or one of a list that varies
 *   Choices     what is better seen than named: a theme, a picture, a style
 *   ChoiceList  one of a few that each need a sentence
 *   OptionCard  what needs an icon and a sentence
 *   Swatch      a colour
 */

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** The entry the Tab key reaches: the chosen one, or the first when none is. */
const reachable = (index: number, chosen: number) => (index === Math.max(0, chosen) ? 0 : -1);

/**
 * Arrow keys inside a group of tabs or radios, as screen readers announce them.
 * `follow` chooses the entry reached; without it Enter or Space does.
 */
export function moveChoice(event: React.KeyboardEvent<HTMLElement>, follow = true) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
  const entries = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not(:disabled), [role="radio"]:not(:disabled)'));
  const index = entries.indexOf(event.target as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const next = entries[step === undefined ? (event.key === 'Home' ? 0 : entries.length - 1) : (index + step + entries.length) % entries.length];
  next.focus();
  if (follow) next.click();
}

const intoView = (element: HTMLElement) => element.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

export interface TabOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: React.ReactNode;
  count?: number;
}

/** The contents that share one place. Never a setting: nothing is saved. */
export function Tabs<T extends string>({ label, value, options, onChange, size = 'm', variant = 'line', block, end, className }: {
  label: string;
  value: T;
  options: readonly TabOption<T>[];
  onChange: (value: T) => void;
  /** `m` splits a whole widget; `s` one part of it, or a list the user makes longer. */
  size?: 's' | 'm';
  /** `surface` when there is no card behind, only the page and its wallpaper. */
  variant?: 'line' | 'surface';
  /** As wide as its container. */
  block?: boolean;
  /** Beside the tabs, on the same line (a refresh button, a note). */
  end?: React.ReactNode;
  className?: string;
}) {
  const chosen = options.findIndex(option => option.value === value);
  const list = (
    <div role="tablist" aria-label={label} className={classes('nd-tabs', `nd-tabs--${variant}`, `nd-tabs--${size}`, block && 'is-block', end === undefined && className)} onKeyDown={event => moveChoice(event)}>
      {options.map((option, index) => (
        <button key={option.value} type="button" role="tab" aria-selected={index === chosen} tabIndex={reachable(index, chosen)} className="nd-tab"
          onClick={event => { intoView(event.currentTarget); onChange(option.value); }}>
          {option.icon}
          {option.label}
          {option.count !== undefined && <span className="nd-tab-count">{option.count}</span>}
        </button>
      ))}
    </div>
  );
  // Given but empty for one tab only: the same box, so that the tabs are not drawn anew when it comes and goes.
  return end !== undefined ? <div className={classes('nd-tabs-line', className)}>{list}{end}</div> : list;
}

/** One value out of a few short ones, all in sight. */
export function Segmented<T extends string>({ label, value, options, onChange, size = 'm', className }: {
  label: string;
  value: T;
  options: readonly { value: T; label: React.ReactNode }[];
  onChange: (value: T) => void;
  /** `m` in dialogs and settings, `s` inside a widget. */
  size?: 's' | 'm';
  className?: string;
}) {
  const chosen = options.findIndex(option => option.value === value);
  return (
    <div role="radiogroup" aria-label={label} className={classes('nd-segmented', `nd-segmented--${size}`, className)} onKeyDown={event => moveChoice(event)}>
      {options.map((option, index) => (
        <button key={option.value} type="button" role="radio" aria-checked={index === chosen} tabIndex={reachable(index, chosen)} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export type ChipProps = Omit<React.ComponentPropsWithRef<'button'>, 'className'> & {
  /** Chosen or not. Left out, the chip is a shortcut that does something at once. */
  pressed?: boolean;
  /** Taken out of the list, with what the cross says. */
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
};

/** A short name to pick among many. */
export function Chip({ pressed, onRemove, removeLabel, className, children, ...props }: ChipProps) {
  const chip = (
    <button type="button" {...props} aria-pressed={pressed} className={classes('nd-chip', onRemove && 'has-remove', !onRemove && className)}>
      {children}
    </button>
  );
  if (!onRemove) return chip;
  return <span className={classes('nd-chip-box', className)}>{chip}<IconButton label={removeLabel ?? ''} size="xs" tone="danger" round className="nd-chip-remove" onClick={onRemove}><X /></IconButton></span>;
}

/** Chips on as many lines as needed. */
export function Chips({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return <div role="group" aria-label={label} className={classes('nd-chips', className)}>{children}</div>;
}

export interface Choice<T extends string> {
  value: T;
  /** Written under the picture. Without it, `label` names the choice. */
  name?: React.ReactNode;
  label?: string;
  title?: string;
  /** What is chosen, drawn small. */
  preview: React.ReactNode;
  /** The corners of the picture, when they are part of what is chosen. */
  radius?: number;
  /** Beside the name, outside the button (an explanation). */
  aside?: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
}

/** One out of several pictures or samples, each in its own frame. */
export function Choices<T extends string>({ label, value, options, onChange, frame = 'sample', min = 150, follow = true, className }: {
  label: string;
  value: T | undefined;
  options: readonly Choice<T>[];
  onChange: (value: T) => void;
  /** `sample` centres a sample on a quiet ground; `picture` fills the frame. */
  frame?: 'sample' | 'picture';
  /** The narrowest a choice gets, in pixels: sets the number of columns. */
  min?: number;
  /** Off when choosing closes the dialog: arrows then only move. */
  follow?: boolean;
  className?: string;
}) {
  const chosen = options.findIndex(option => option.value === value);
  return (
    <div role="radiogroup" aria-label={label} className={classes('nd-choices', className)} style={{ '--min': `${min}px` } as React.CSSProperties} onKeyDown={event => moveChoice(event, follow)}>
      {options.map((option, index) => (
        <div key={option.value} className="nd-choice-cell">
          <button type="button" role="radio" aria-checked={index === chosen} aria-label={option.label} title={option.title ?? option.label} tabIndex={reachable(index, chosen)} className="nd-choice" onClick={() => onChange(option.value)}>
            <span className={`nd-choice-frame is-${frame}`} style={option.radius === undefined ? undefined : { borderRadius: option.radius }} aria-hidden="true">{option.preview}</span>
            {option.name && <span className="nd-choice-name">{option.name}</span>}
          </button>
          {option.aside && <span className="nd-choice-aside">{option.aside}</span>}
          {option.onRemove && <IconButton label={option.removeLabel ?? ''} variant="on-image" size="xs" tone="danger" round className="nd-choice-remove" onClick={option.onRemove}><X /></IconButton>}
        </div>
      ))}
    </div>
  );
}

export type OptionCardProps = Omit<React.ComponentPropsWithRef<'button'>, 'className' | 'title'> & {
  icon: React.ReactNode;
  title: React.ReactNode;
  detail: React.ReactNode;
  /** Chosen or not. Left out, the card does something at once. */
  picked?: boolean;
  /** One card only: put them in a `radiogroup` with `onKeyDown={moveChoice}`. */
  radio?: boolean;
  /** Makes a new one instead of choosing. */
  dashed?: boolean;
};

/** A choice that needs an icon, a name and a sentence. Lay them out in `nd-option-cards`. */
export function OptionCard({ icon, title, detail, picked, radio, dashed, ...props }: OptionCardProps) {
  return (
    <button type="button" {...props} {...(radio ? { role: 'radio', 'aria-checked': !!picked, tabIndex: picked ? 0 : -1 } : { 'aria-pressed': picked })}
      className={classes('nd-option-card', picked && 'is-picked', dashed && 'is-dashed')}>
      <span className="nd-option-card-icon">{icon}</span>
      {picked && <span className="nd-option-card-check" aria-hidden="true"><Check /></span>}
      <span className="nd-option-card-text"><strong>{title}</strong><span>{detail}</span></span>
    </button>
  );
}

export interface ListedChoice<T extends string> { value: T; title: React.ReactNode; detail: React.ReactNode; /** One word beside the title ("Recommended"). */ tag?: React.ReactNode }

/** One of a few that each need a sentence, and no picture: rows in one frame, the chosen one marked. */
export function ChoiceList<T extends string>({ label, value, options, onChange, className }: { label: string; value: T | undefined; options: readonly ListedChoice<T>[]; onChange: (value: T) => void; className?: string }) {
  const name = React.useId();
  return (
    <div role="radiogroup" aria-label={label} className={classes('nd-choice-list', className)}>
      {options.map(option => (
        <label key={option.value} className="nd-choice-row">
          <input type="radio" name={name} className="nd-check is-round" checked={option.value === value} onChange={() => onChange(option.value)} />
          <span className="nd-choice-row-text"><strong>{option.title}{option.tag && <span className="ndc-tag">{option.tag}</span>}</strong><span>{option.detail}</span></span>
        </label>
      ))}
    </div>
  );
}

/** One colour among several, in a `radiogroup`. */
export function Swatch({ color, label, checked, square, reachable: tabStop = checked, onSelect }: {
  color: string;
  label: string;
  checked: boolean;
  /** In a palette, where the colours touch each other. */
  square?: boolean;
  /** The entry the Tab key reaches, when none is chosen. */
  reachable?: boolean;
  onSelect: () => void;
}) {
  return <button type="button" role="radio" aria-checked={checked} aria-label={label} title={label} tabIndex={tabStop ? 0 : -1} className={classes('nd-swatch', square && 'is-square')} style={{ background: color }} onClick={onSelect} />;
}
