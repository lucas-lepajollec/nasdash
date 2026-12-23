import React from 'react';

/** The square that shows the chosen icon and opens the icon window. `children` is the icon as it will appear. */
export function IconPickButton({ label, title = label, onClick, children }: { label: string; title?: string; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="nd-icon-pick" aria-label={label} title={title} onClick={onClick}>{children}</button>;
}
