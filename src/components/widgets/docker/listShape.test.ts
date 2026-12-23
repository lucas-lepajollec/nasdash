import { describe, expect, it } from 'vitest';
import { listShape } from './listShape';

describe('listShape', () => {
  it('counts the columns and measures the chosen number of lines', () => {
    expect(listShape([0, 0, 40, 40, 80, 80], 2)).toEqual({ height: 80, columns: 2 });
  });
  it('leaves a list shorter than that uncut', () => {
    expect(listShape([0, 40], 5)).toEqual({ height: null, columns: 1 });
    expect(listShape([], 5)).toEqual({ height: null, columns: 1 });
  });
});
