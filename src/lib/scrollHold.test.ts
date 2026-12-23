import { expect, it } from 'vitest';
import { canScroll } from './scrollHold';

it('knows which way a list can still scroll', () => {
  const list = (scrollTop: number) => ({ scrollTop, scrollHeight: 500, clientHeight: 200 });
  expect([canScroll(list(0), -10), canScroll(list(0), 10)]).toEqual([false, true]);
  expect([canScroll(list(300), -10), canScroll(list(300), 10)]).toEqual([true, false]);
  expect(canScroll(list(100), 0)).toBe(false);
});
