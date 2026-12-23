'use client';

import React from 'react';
import { StatusDot } from '@/components/ui/Parts';
import { useI18n } from '@/i18n/I18nProvider';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';

/**
 * What a widget says when something is missing (docs/DESIGN_SYSTEM.md, "Empty,
 * unreachable, waiting"; look in src/app/parts.css). A widget first keeps its
 * own shape: these are one or two lines inside it, never a screen of their own.
 */

/** Nothing here yet (a quiet line), or what to do about it: a detail and one small button at the end. */
export function WidgetState({ title, text, error, children }: {
  title: React.ReactNode;
  text?: React.ReactNode;
  /** Something is wrong, rather than empty. */
  error?: boolean;
  /** What to do: one small button. */
  children?: React.ReactNode;
}) {
  return (
    <div className={['nd-state', error && 'is-error', !text && !children && !error && 'is-line'].filter(Boolean).join(' ')} role={error ? 'status' : undefined}>
      {error && <StatusDot state="bad" />}
      <span className="nd-state-words">
        <span className="nd-state-title">{title}</span>
        {text && <span className="nd-state-text">{text}</span>}
      </span>
      {children && <span className="nd-state-action">{children}</span>}
    </div>
  );
}

/**
 * The source stopped answering while its data is on screen: over the data,
 * which stays in place without colour (`is-offline` on its box).
 */
export function OfflineLine({ since, reason }: { since?: number; /** Why, when it is known; "unreachable" otherwise. */ reason?: string }) {
  const { t } = useI18n();
  const relative = useRelativeTime();
  return <p className="nd-offline" role="status"><StatusDot state="bad" />{[(reason || t('docker.hosts.unreachable')).replace(/\.$/, ''), relative(since)].filter(Boolean).join(' · ')}</p>;
}

/** Still loading: the outline of what comes, as rows of the given heights. */
export function WidgetLoading({ rows = [34, 34, 34] }: { rows?: readonly number[] }) {
  return <div className="ndw-skeleton" aria-hidden="true">{rows.map((height, index) => <span key={index} className="ndw-skeleton-row" style={{ height }} />)}</div>;
}
