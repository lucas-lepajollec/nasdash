import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_WALLPAPERS, DEFAULT_WALLPAPER, isBundledWallpaper, resolveWallpaper, THEMED_WALLPAPERS, themeWallpaper } from './wallpapers';

describe('wallpapers', () => {
  it('draws a scene in the current theme', () => {
    expect(resolveWallpaper('/wallpapers/scenes/valley/', 'nord')).toBe('/wallpapers/scenes/valley/nord.webp');
    expect(resolveWallpaper('/wallpapers/scenes/valley/', 'nord', true)).toBe('/wallpapers/scenes/valley/nord-portrait.webp');
    expect(resolveWallpaper(DEFAULT_WALLPAPER, 'nasdash', false, true)).toBe('/wallpapers/scenes/pond/apple-light.webp');
    expect(resolveWallpaper(DEFAULT_WALLPAPER, 'unknown-theme')).toBe('/wallpapers/scenes/pond/nasdash.webp');
    expect(resolveWallpaper('https://images.example/a.jpg', 'nord')).toBe('https://images.example/a.jpg');
    expect(resolveWallpaper('', 'nord')).toBe('');
  });
  it('moves wallpapers of earlier versions to the default scene', () => {
    for (const old of ['/wallpapers/themes/', '/wallpapers/nasdash-dusk.jpg']) {
      expect(isBundledWallpaper(old)).toBe(true);
      expect(resolveWallpaper(old, 'nord')).toBe('/wallpapers/scenes/pond/nord.webp');
    }
  });
  it('ships every bundled picture', () => {
    const files = BUNDLED_WALLPAPERS.flatMap(item => THEMED_WALLPAPERS.flatMap(theme => [themeWallpaper(theme, false, false, item.src), themeWallpaper(theme, true, false, item.src)]));
    for (const file of files) expect(existsSync(join(process.cwd(), 'public', file)), file).toBe(true);
  });
});
