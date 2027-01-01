import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_WALLPAPERS, closestScene, DEFAULT_WALLPAPER, isBundledWallpaper, resolveWallpaper, SCENE_COLORS, THEMED_WALLPAPERS, themeWallpaper } from './wallpapers';
import { luminance } from './color';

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

  it('knows the colours each picture is tinted after', () => {
    const css = ['globals.css', 'themes.css'].map(name => readFileSync(join(process.cwd(), 'src/app', name), 'utf8')).join('\n');
    const read = (theme: string) => [...css.matchAll(new RegExp(`\\.theme-${theme}(?![\\w-])[^{}]*\\{([^}]*)\\}`, 'g'))].map(match => match[1]).find(rule => rule.includes('--nd-accent:')) ?? '';
    const value = (rule: string, name: string) => new RegExp(`--nd-${name}:\\s*([^;]+)`).exec(rule)?.[1].trim().toLowerCase();
    for (const [theme, [ground, accent]] of Object.entries(SCENE_COLORS)) if (theme !== 'nasdash') expect([theme, value(read(theme), 'bg'), value(read(theme), 'accent')]).toEqual([theme, ground, accent]);
    // A theme like a shipped one takes its pictures.
    for (const [theme, [background, accent]] of Object.entries(SCENE_COLORS)) expect([theme, closestScene({ background, accent, text: luminance(background) > 0.4 ? '#000000' : '#ffffff' })]).toEqual([theme, theme]);
  });
});
