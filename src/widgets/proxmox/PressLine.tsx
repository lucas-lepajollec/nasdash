'use client';

import React from 'react';
import { ChevronRight } from 'lucide-react';

/** One line of a list; it opens something when it can. */
export function PressLine({ label, onOpen, children }: { label: string; onOpen?: () => void; children: React.ReactNode }) {
  if (!onOpen) return <li className="ndw-pve-task">{children}</li>;
  return <li><button type="button" className="ndw-pve-history-line is-opener" aria-label={label} onClick={onOpen}>{children}<ChevronRight aria-hidden="true" /></button></li>;
}
