import { expect, it } from 'vitest';
import { PingRound } from './pingRound';

it('counts a whole round sent in several requests, and forgets removed addresses', () => {
  const round = new PingRound();
  const batch = (from: number, count: number, status = 'online') => Array.from({ length: count }, (_, index) => ({ url: `http://a${from + index}`, status }));
  round.add(batch(0, 50), 45_000, 0);
  expect(round.add(batch(50, 1, 'offline'), 45_000, 1000)).toEqual({ online: 50, total: 51 });
  // The next round no longer asks for the last one.
  expect(round.add(batch(0, 50), 45_000, 30_000)).toEqual({ online: 50, total: 51 });
  expect(round.add(batch(0, 50), 45_000, 60_000)).toEqual({ online: 50, total: 50 });
});
