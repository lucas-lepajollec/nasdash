'use client';

import React from 'react';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import { Emoji } from './Emoji';

/** A widget type's icon (`icon` of its definition): a line symbol, whatever the icon style of the dashboard. */
export function WidgetIcon({ type }: { type: string }) {
  return <Emoji emoji={getWidgetCatalogEntry(type)?.icon ?? 'lucide:Puzzle'} forcedTheme="lucide" />;
}
