import { describe, expect, it } from 'vitest';
import { contrast, fromOklch, luminance, toOklch } from './color';
import {
  NASDASH_COLORS, THEME_RULE, colorsOfPicture, derivedColors, isLightTheme, knownTheme, mendTheme, readCustomTheme, readCustomThemes, themeFromColor, themeProblems, themeRule, wallpaperTheme,
  type CustomTheme,
} from './customThemes';
import { parseThemeFile, themeFile } from '@/components/modals/settings/shared/themeFile';

const theme: CustomTheme = { id: 'custom-abcd12', name: 'Mine', base: 'nord', colors: NASDASH_COLORS.dark };

describe('custom themes', () => {
  it('come back from OKLCH as they were', () => {
    for (const color of ['#5fd3e6', '#c43c3c', '#101418', '#ffffff']) expect(fromOklch(toOklch(color))).toBe(color);
  });

  it('keep only whole, valid themes', () => {
    expect(readCustomTheme(theme)).toEqual(theme);
    expect(readCustomTheme({ ...theme, id: 'nord' })).toBeNull();
    expect(readCustomTheme({ ...theme, id: 'custom-x}body{' })).toBeNull();
    expect(readCustomTheme({ ...theme, colors: { ...theme.colors, text: 'red;}' } })).toBeNull();
    expect(readCustomTheme({ ...theme, colors: { ...theme.colors, text: undefined } })).toBeNull();
    expect(readCustomTheme({ ...theme, base: 'custom-abcd12' })?.base).toBe('nasdash');
    expect(readCustomThemes([theme, theme, null, 'x'])).toHaveLength(1);
    expect(readCustomThemes('x')).toEqual([]);
  });

  it('write a rule the first paint accepts, and nothing else', () => {
    expect(themeRule(theme)).toMatch(THEME_RULE);
    expect(`${themeRule(theme)}body{display:none}`).not.toMatch(THEME_RULE);
    expect('body[data-design="calme"].theme-custom-abcd12{background:url(https://x)}</style>').not.toMatch(THEME_RULE);
  });

  it('are light or dark by their colours, and fall back when deleted', () => {
    const light = { ...theme, id: 'custom-light1', colors: NASDASH_COLORS.light };
    expect(isLightTheme(light.id, 'dark', [theme, light])).toBe(true);
    expect(isLightTheme(theme.id, 'light', [theme, light])).toBe(false);
    expect(isLightTheme('nasdash', 'light', [])).toBe(true);
    expect(isLightTheme('github-light', 'dark', [])).toBe(true);
    expect(knownTheme('custom-gone12', [theme])).toBe('nasdash');
    expect(knownTheme('nord', [theme])).toBe('nord');
  });

  it('take the pictures of the closest shipped theme, or of the one chosen', () => {
    const made = (background: string, accent: string, light = false) => wallpaperTheme('custom-made12', [{ ...theme, id: 'custom-made12', colors: { ...NASDASH_COLORS[light ? 'light' : 'dark'], background, accent } }], 'dark');
    expect([made('#121a15', '#7fb58a'), made('#101411', '#4fbf7a'), made('#15100f', '#e8893a'), made('#16121a', '#ef86c4'), made('#0e1416', '#4fd0d8'), made('#fbf3f5', '#c8507a', true)]).toEqual(['everforest-dark', 'matrix-cyber', 'gruvbox-dark', 'dracula', 'nasdash', 'rose-pine-dawn']);
    expect(wallpaperTheme(theme.id, [theme], 'dark', 'ocean')).toBe('ocean');
    expect(wallpaperTheme('dracula', [], 'dark', 'nowhere')).toBe('dracula');
    expect([wallpaperTheme('nasdash', [], 'light'), wallpaperTheme(undefined, undefined), wallpaperTheme('nasdash', [], 'light', 'nasdash')]).toEqual(['apple-light', 'nasdash', 'nasdash']);
  });

  it('made from one colour always read well', () => {
    for (const color of ['#ff0000', '#ffff00', '#0000ff', '#00ff66', '#8a2be2', '#808080', '#000000', '#ffffff']) {
      for (const light of [true, false]) for (const tint of [0, 0.5, 1]) {
        const colors = themeFromColor(color, light, tint);
        expect(themeProblems(colors)).toEqual([]);
        expect(luminance(colors.background) > luminance(colors.text)).toBe(light);
        const more = derivedColors(colors);
        expect(contrast(more.muted, colors.card)).toBeGreaterThanOrEqual(4.4);
        expect(contrast(more.dimmed, colors.background)).toBeGreaterThanOrEqual(3.3);
      }
    }
  });

  it('say when they cannot be read, and mend it', () => {
    const bad = { ...NASDASH_COLORS.dark, text: '#30343a', accent: '#1a1c22' };
    expect(themeProblems(bad)).toEqual(['text', 'accent']);
    expect(themeProblems(mendTheme(bad))).toEqual([]);
  });

  it('take the colours of a picture', () => {
    const pixels = [...Array(90).fill([20, 40, 90, 255]).flat(), ...Array(10).fill([240, 120, 40, 255]).flat()];
    const { ground, accent, light } = colorsOfPicture(pixels);
    expect(light).toBe(false);
    expect(Math.abs(toOklch(ground).h - toOklch('#14285a').h)).toBeLessThan(12);
    expect(Math.abs(toOklch(accent).h - toOklch('#f07828').h)).toBeLessThan(12);
    expect(colorsOfPicture([10, 10, 10, 255]).light).toBe(false);
  });

  it('travel as a file', () => {
    const back = parseThemeFile(themeFile(theme));
    expect(back).toMatchObject({ name: 'Mine', base: 'nord', colors: theme.colors });
    expect(back?.id).not.toBe(theme.id);
    expect(parseThemeFile('{"name":"x"}')).toBeNull();
    expect(parseThemeFile('nope')).toBeNull();
  });
});
