import { expect, it } from 'vitest';
import type { WidgetInstance } from './types';
import { placedCategories } from './placed';

const widget = (categoryId: string, more: Partial<WidgetInstance> = {}) => ({ id: `w-${categoryId}`, type: 'service-category', settings: { categoryId }, x: 0, y: 0, w: 6, h: 20, ...more }) as WidgetInstance;
const categories = [{ id: 'media' }, { id: 'tools' }, { id: 'old' }];

it('leaves out a category taken off every page, or hidden there', () => {
  expect(placedCategories(categories, [{ widgets: [widget('media')] }, { widgets: [widget('tools'), widget('old', { hidden: true })] }]).map(item => item.id)).toEqual(['media', 'tools']);
});
it('counts them all where none is placed: the dashboard shows its services otherwise', () => {
  expect(placedCategories(categories, [{ widgets: [widget('media', { type: 'clock' })] }])).toHaveLength(3);
  expect(placedCategories(categories, [])).toHaveLength(3);
});
