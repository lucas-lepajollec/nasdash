import type { Category } from '@/lib/types';
import type { Page } from './types';

/**
 * A category taken off its page is kept aside, to be placed again. Meanwhile
 * nothing speaks of it: its services are neither counted, checked nor told
 * about. On a dashboard that places no category at all, every one counts.
 */
export function placedCategories<T extends Pick<Category, 'id'>>(categories: readonly T[], pages: readonly Pick<Page, 'widgets'>[]): T[] {
  const placed = new Set(pages.flatMap(page => page.widgets).filter(widget => widget.type === 'service-category' && !widget.hidden).map(widget => widget.settings.categoryId));
  const shown = categories.filter(category => placed.has(category.id));
  return shown.length ? shown : [...categories];
}
