import React from 'react';

/**
 * Every button of the interface (docs/DESIGN_SYSTEM.md, "Buttons"; look in
 * src/app/buttons.css). Pick what the button is for, never how it looks:
 *
 *   <Button variant="primary" busy={saving} onClick={save}>{t('Enregistrer')}</Button>
 *   <Button size="s" onClick={add}><Plus />{t('Ajouter')}</Button>
 *   <IconButton label={t('Fermer')} onClick={close}><X /></IconButton>
 *
 * Icons are plain children, without a size: the button sets it. With `href`
 * the same look is a real link. `className` is for placement only.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'danger-quiet' | 'link';
export type ButtonSize = 's' | 'm' | 'l';
export type IconButtonVariant = 'plain' | 'soft' | 'surface' | 'solid' | 'on-image';
export type IconButtonSize = 'xs' | 's' | 'm' | 'l' | 'xl';

interface Shared {
  /** Something is under way: a spinner shows and the button cannot be pressed again. */
  busy?: boolean;
  /** Placement only (margins, position, showing on hover). */
  className?: string;
  children?: React.ReactNode;
}
type AsButton = Omit<React.ComponentPropsWithRef<'button'>, 'className' | 'children'> & { href?: undefined };
type AsLink = Omit<React.ComponentPropsWithRef<'a'>, 'className' | 'children'> & { href: string };

export type ButtonProps = Shared & (AsButton | AsLink) & {
  /** `secondary` by default. One `primary` at most in a dialog or a widget. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** As wide as its container. */
  block?: boolean;
};

export type IconButtonProps = Shared & (AsButton | AsLink) & {
  /** What the button does: read by screen readers, and its tooltip unless `title` says more. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /** Takes something away: red when pointed at. */
  tone?: 'danger';
  round?: boolean;
  /** A button that stays pressed (a mode, a filter). */
  pressed?: boolean;
};

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

function Element({ busy, className, ...props }: Shared & (AsButton | AsLink)) {
  if (props.href !== undefined) return <a {...props} className={className} aria-busy={busy || undefined} />;
  return <button type="button" {...props} className={className} disabled={props.disabled || busy} aria-busy={busy || undefined} />;
}

export function Button({ variant = 'secondary', size = 'm', block, busy, className, children, ...props }: ButtonProps) {
  return (
    <Element {...props} busy={busy} className={classes('nd-button', `nd-button--${variant}`, `nd-button--${size}`, block && 'is-block', busy && 'is-busy', className)}>
      {children}
      {/* Over the label, which keeps its place: the button does not change width. */}
      {busy && <span className="nd-spinner" aria-hidden="true" />}
    </Element>
  );
}

export function IconButton({ label, variant = 'plain', size = 's', tone, round, pressed, busy, className, children, title = label, ...props }: IconButtonProps) {
  return (
    <Element {...props} busy={busy} title={title} aria-label={label} aria-pressed={pressed}
      className={classes('nd-icon-button', `nd-icon-button--${variant}`, `nd-icon-button--${size}`, tone && `is-${tone}`, round && 'is-round', className)}>
      {busy ? <span className="nd-spinner" aria-hidden="true" /> : children}
    </Element>
  );
}
