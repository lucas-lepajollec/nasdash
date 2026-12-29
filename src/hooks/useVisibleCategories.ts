'use client';

import { useMemo } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { placedCategories } from '@/lib/pages/placed';
import type { Category } from '@/lib/types';
import { usePages } from '@/providers/PagesProvider';

/**
 * The categories the screen may show: secret ones only while secret
 * sections are revealed (the signature at the bottom of the page toggles
 * them). Visitors never receive secret categories from the server.
 */
export function useVisibleCategories(): Category[] {
  const { config, showSecretSections } = useConfig();
  return useMemo(
    () => (config?.categories ?? []).filter(category => showSecretSections || !category.isSecret),
    [config?.categories, showSecretSections],
  );
}

/** Those of them that are on a page: what the overview, the ports and the counts speak of. */
export function usePlacedCategories(): Category[] {
  const categories = useVisibleCategories();
  const { pages } = usePages();
  // Placed first, visible then: a secret category that is hidden for now is placed all the same.
  const { config } = useConfig();
  return useMemo(() => {
    const placed = new Set(placedCategories(config?.categories ?? [], pages).map(category => category.id));
    return categories.filter(category => placed.has(category.id));
  }, [categories, config?.categories, pages]);
}
