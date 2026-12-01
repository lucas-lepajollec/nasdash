import { describe, expect, it } from 'vitest';
import { orderedPlatforms } from './CalmeRetroLibrary';

const platforms = [{ id: 'a', name: 'A', games: 9 }, { id: 'b', name: 'B', games: 5 }, { id: 'c', name: 'C', games: 2 }];

describe('retro library platform order', () => {
  it('keeps the chosen order, puts new platforms after and leaves hidden ones out', () => {
    expect(orderedPlatforms(platforms, {}).map(p => p.id)).toEqual(['a', 'b', 'c']);
    expect(orderedPlatforms(platforms, { platformOrder: ['c', 'a'] }).map(p => p.id)).toEqual(['c', 'a', 'b']);
    expect(orderedPlatforms(platforms, { platformOrder: ['c', 'a'], hiddenPlatforms: ['a'] }).map(p => p.id)).toEqual(['c', 'b']);
    expect(orderedPlatforms(platforms, { hiddenPlatforms: ['a'] }, true).map(p => p.id)).toEqual(['a', 'b', 'c']);
  });
});
