import React from 'react';

/**
 * What widgets show (docs/DESIGN_SYSTEM.md, "What a widget shows"; look in
 * src/app/parts.css): a number and what it is, a state, the key of a chart.
 */

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** A number over what it is. The number first, in every widget. */
export function Figure({ value, unit, label, tone, size = 'm', title }: {
  value: React.ReactNode;
  unit?: React.ReactNode;
  label?: React.ReactNode;
  tone?: 'muted' | 'warn' | 'bad';
  /** `l` for the one number the widget is about. */
  size?: 'm' | 'l';
  title?: string;
}) {
  return (
    <div className={classes('nd-figure', `nd-figure--${size}`, tone && `is-${tone}`)} title={title}>
      <span className="nd-figure-value">{value}{unit && <small>{unit}</small>}</span>
      {label && <span className="nd-figure-label">{label}</span>}
    </div>
  );
}

/** Numbers side by side, in equal columns. */
export function Figures({ children, className, ref }: { children: React.ReactNode; className?: string; ref?: React.Ref<HTMLDivElement> }) {
  return <div ref={ref} className={classes('nd-figures', className)}>{children}</div>;
}

/** Fine, wrong, waiting: one flat dot, always before the name. */
export function StatusDot({ state, title }: { state: 'ok' | 'bad' | 'warn' | 'off'; title?: string }) {
  return <span className={`nd-dot is-${state}`} title={title} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} aria-label={title} />;
}

/** The key of a chart or a ring. */
export function Legend({ items, children, className }: { items: readonly { id: string; label: React.ReactNode; color: string }[]; children?: React.ReactNode; className?: string }) {
  return (
    <div className={classes('ndc-legend', className)}>
      {items.map(item => <span key={item.id} className="ndc-legend-item"><span className="ndc-legend-mark" style={{ background: item.color }} />{item.label}</span>)}
      {children}
    </div>
  );
}
