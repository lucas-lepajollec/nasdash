import { expect, it, vi } from 'vitest';
import { onWidth } from './keepSize';

it('keeps the last width of a page that is out of sight', () => {
  const set = vi.fn();
  const read = (width: number) => onWidth(set)([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver);
  read(480.4); read(0); read(320);
  expect(set.mock.calls).toEqual([[480], [320]]);
});
