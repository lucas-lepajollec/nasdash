'use client';

import React, { createContext } from 'react';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import { Emoji } from './Emoji';

/** The type of the widget around, given by the page: what is inside can draw its icon. */
export const WidgetTypeContext = createContext<string | null>(null);

/** A widget type's icon (`icon` of its definition): a line symbol, whatever the icon style of the dashboard. */
export function WidgetIcon({ type }: { type: string }) {
  return <Emoji emoji={getWidgetCatalogEntry(type)?.icon ?? 'lucide:Puzzle'} forcedTheme="lucide" />;
}
