'use client';

import React, { useContext } from 'react';
import { WidgetIcon, WidgetTypeContext } from '@/components/shared/WidgetIcon';

/**
 * What a widget shows when it has nothing to show (docs/DESIGN_SYSTEM.md,
 * "Empty, unreachable, waiting"; look in src/app/parts.css).
 *
 * `WidgetState`: nothing yet, nothing found, unreachable. The widget's own icon
 * unless another says more, one sentence, a detail, and what to do about it.
 */
export function WidgetState({ icon, title, text, error, small, children }: {
  icon?: React.ReactNode;
  title: React.ReactNode;
  text?: React.ReactNode;
  /** Something is wrong, rather than empty. */
  error?: boolean;
  /** Under other content: one line, without the icon's tile. */
  small?: boolean;
  /** What to do: one small button. */
  children?: React.ReactNode;
}) {
  const type = useContext(WidgetTypeContext);
  const drawn = icon ?? (type && <WidgetIcon type={type} />);
  return (
    <div className={['nd-state', error && 'is-error', small && 'is-small'].filter(Boolean).join(' ')} role={error ? 'status' : undefined}>
      {drawn && <span className="nd-state-icon" aria-hidden="true">{drawn}</span>}
      <span className="nd-state-title">{title}</span>
      {text && <span className="nd-state-text">{text}</span>}
      {children && <span className="nd-state-action">{children}</span>}
    </div>
  );
}

/** Still loading: the outline of what comes, as rows of the given heights. */
export function WidgetLoading({ rows = [34, 34, 34] }: { rows?: readonly number[] }) {
  return <div className="ndw-skeleton" aria-hidden="true">{rows.map((height, index) => <span key={index} className="ndw-skeleton-row" style={{ height }} />)}</div>;
}
