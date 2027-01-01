import { contrast, fromOklch, hexToRgb, isHex, luminance, mix, readableOn, toOklch } from './color';
import { closestScene, THEMED_WALLPAPERS } from './wallpapers';
import { LIGHT_THEMES } from './themes';

/**
 * Themes made by the user. A few colours are chosen, everything else a theme
 * needs (secondary text, outlines, dialogs, hover) is worked out here. A theme
 * is a class on the body like the shipped ones (`theme-<id>`), so its rule is
 * the only thing to add to the page.
 */
export const THEME_COLORS = ['background', 'card', 'text', 'accent', 'green', 'yellow', 'orange', 'red', 'blue', 'purple'] as const;
export type ThemeColor = (typeof THEME_COLORS)[number];
export type ThemeColors = Record<ThemeColor, string>;

export interface CustomTheme {
  /** `custom-…`: also the value of `settings.theme` and the class on the body. */
  id: string;
  name: string;
  /** The shipped theme whose pictures the wallpapers that follow the theme take. */
  base: string;
  colors: ThemeColors;
}

export const CUSTOM_THEME_LIMIT = 40;
const ID = /^custom-[a-z0-9]{4,24}$/;
const BASE = /^[a-z0-9-]{1,40}$/;

export const isCustomThemeId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);
export const newThemeId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** One theme out of untrusted data (a request, an imported file), or null. */
export function readCustomTheme(value: unknown): CustomTheme | null {
  if (!value || typeof value !== 'object') return null;
  const theme = value as Record<string, unknown>;
  const colors = theme.colors as Record<string, unknown> | undefined;
  if (!isCustomThemeId(theme.id) || typeof theme.name !== 'string' || !theme.name.trim() || !colors || typeof colors !== 'object') return null;
  if (!THEME_COLORS.every(name => isHex(colors[name]))) return null;
  return {
    id: theme.id,
    name: theme.name.trim().slice(0, 60),
    base: typeof theme.base === 'string' && BASE.test(theme.base) && !isCustomThemeId(theme.base) ? theme.base : 'nasdash',
    colors: Object.fromEntries(THEME_COLORS.map(name => [name, (colors[name] as string).toLowerCase()])) as ThemeColors,
  };
}

/** The saved list: invalid entries and repeated ids are dropped. */
export function readCustomThemes(value: unknown): CustomTheme[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.map(readCustomTheme).filter((theme): theme is CustomTheme => {
    if (!theme || seen.has(theme.id)) return false;
    seen.add(theme.id);
    return true;
  }).slice(0, CUSTOM_THEME_LIMIT);
}

export const isLightColors = (colors: Pick<ThemeColors, 'background' | 'text'>) => luminance(colors.background) > luminance(colors.text);

/** Light or dark: decided by the theme, except NasDash's own, which has both. */
export function isLightTheme(theme: string | undefined, mode: string | null | undefined, custom: readonly CustomTheme[] | undefined): boolean {
  const own = custom?.find(item => item.id === theme);
  if (own) return isLightColors(own.colors);
  return !theme || theme === 'nasdash' ? mode === 'light' : LIGHT_THEMES.includes(theme);
}

/** The theme to show: a custom one that was deleted gives way to NasDash's. */
export function knownTheme(theme: string | undefined, custom: readonly CustomTheme[] | undefined): string {
  if (!theme) return 'nasdash';
  return isCustomThemeId(theme) && !custom?.some(item => item.id === theme) ? 'nasdash' : theme;
}

/**
 * The theme whose pictures the shipped wallpapers take: the one chosen for them (`wallpaperTheme` in the settings),
 * the theme's own, or the closest to a theme made by the user.
 */
export function wallpaperTheme(theme: string | undefined, custom: readonly CustomTheme[] | undefined, mode?: string | null, chosen?: string): string {
  if (chosen && THEMED_WALLPAPERS.includes(chosen)) return chosen;
  const own = custom?.find(item => item.id === theme);
  if (own) return closestScene(own.colors);
  return !theme || theme === 'nasdash' ? (mode === 'light' ? 'apple-light' : 'nasdash') : THEMED_WALLPAPERS.includes(theme) ? theme : LIGHT_THEMES.includes(theme) ? 'apple-light' : 'nasdash';
}

/** A theme being made, as far as the page behind it is concerned: its colours are drawn by the editor itself. */
export interface ThemeDraft { scene: string }

/** The colours worked out from the chosen ones. */
export function derivedColors({ background, card, text: chosen }: Pick<ThemeColors, 'background' | 'card' | 'text'>) {
  const grounds = [background, card];
  // Never so faint that the way back to the settings is lost.
  const text = grounds.reduce((color, ground) => readableOn(color, ground, 3), chosen);
  // On whichever of the two it reads least well.
  const soft = (share: number, ratio: number) => grounds.reduce((color, ground) => readableOn(color, ground, Math.min(ratio, contrast(text, ground))), mix(text, card, share));
  return {
    text,
    surface: mix(card, background, 0.7),
    muted: soft(0.64, 4.5),
    dimmed: soft(0.46, 3.4),
    line: mix(text, card, 0.1),
    lineStrong: mix(text, card, 0.2),
  };
}

/** The rule of one theme. Every value is a checked hex colour. */
export function themeRule(theme: CustomTheme): string {
  const { colors } = theme;
  const more = derivedColors(colors);
  const tones = (['green', 'yellow', 'orange', 'red', 'blue', 'purple'] as const).map(name => `--nd-${name}:${colors[name]}`).join(';');
  const shadow = isLightColors(colors) ? '0 12px 32px rgb(15 23 42 / 0.14)' : '0 12px 32px rgb(0 0 0 / 0.45)';
  const body = 'body[data-design="calme"]';
  return `${body}.theme-${theme.id}{--nd-bg:${colors.background};--nd-bg-surface:${more.surface};--nd-bg-gradient:none;`
    + `--nd-card-bg-rgb:${hexToRgb(colors.card).join(', ')};--nd-card-bg-opacity:1;--nd-card-border:${more.line};--nd-card-hover-border:${more.lineStrong};--nd-card-shadow:none;`
    + `--nd-text:${more.text};--nd-accent:${colors.accent};--nd-accent-glow:color-mix(in srgb, ${colors.accent} 14%, transparent);--nd-accent-dim:color-mix(in srgb, ${colors.accent} 50%, transparent);`
    + `${tones};--nd-dropdown-shadow:${shadow}}`
    // Stronger than the rule that blends the secondary text of the shipped themes.
    + `${body}[class].theme-${theme.id}{--nd-text-muted:${more.muted};--nd-text-dimmed:${more.dimmed}}`;
}

/** What the first paint and the sign-in screen read back before the settings are there. */
export const THEME_RULE = /^(?:body\[data-design="calme"\](?:\[class\])?\.theme-custom-[a-z0-9]{4,24}\{[-a-z0-9#:;,.()% /]*\})+$/;

const STYLE_ID = 'nd-custom-themes';
/** Puts the rules of these themes on the page (all of them: choosing one is then a class away). */
export function applyThemeRules(themes: readonly CustomTheme[]) {
  let style = document.getElementById(STYLE_ID);
  const css = themes.map(themeRule).join('\n');
  if (!css) { style?.remove(); return; }
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  if (style.textContent !== css) style.textContent = css;
}

/** Shows a theme now: its class, light or dark, and both kept for the next visit's first paint. */
export function applyThemeClass(theme: string, light: boolean) {
  const { classList } = document.body;
  Array.from(classList).filter(name => name.startsWith('theme-') && name !== `theme-${theme}`).forEach(name => classList.remove(name));
  if (theme !== 'nasdash') classList.add(`theme-${theme}`);
  classList.toggle('light', light);
}

// ---------- Making one ----------

const TONES = {
  dark: { green: '#76c893', yellow: '#e0bb6b', orange: '#e59a6a', red: '#e27878', blue: '#74b2e6', purple: '#a99bf0' },
  light: { green: '#2e8b57', yellow: '#9a6b00', orange: '#b8561b', red: '#c43c3c', blue: '#1f73b7', purple: '#6f55c9' },
} as const;

/**
 * A whole theme from one colour: surfaces barely tinted with it (`tint`, 0–1),
 * text that reads on them, and the colour itself brought to a lightness that
 * works as an accent there. `ground` gives the surfaces another hue.
 */
export function themeFromColor(color: string, light: boolean, tint: number, ground?: string): ThemeColors {
  const accent = toOklch(color);
  const { h, c } = toOklch(ground ?? color);
  // A grey gives grey surfaces, whatever the tint.
  const chroma = (most: number) => most * tint * Math.min(1, c / 0.05);
  const background = fromOklch({ l: light ? 0.965 : 0.175, c: chroma(light ? 0.035 : 0.05), h });
  const card = fromOklch({ l: light ? 0.992 : 0.222, c: chroma(light ? 0.014 : 0.055), h });
  const text = fromOklch({ l: light ? 0.25 : 0.93, c: chroma(0.03), h });
  const range = light ? [0.42, 0.6] : [0.68, 0.86];
  return {
    background, card, text,
    accent: readableOn(fromOklch({ ...accent, l: Math.min(range[1], Math.max(range[0], accent.l)) }), card, 3),
    ...TONES[light ? 'light' : 'dark'],
  };
}

/** The colours of NasDash's own theme, which has no class to read them from. */
export const NASDASH_COLORS: Record<'dark' | 'light', ThemeColors> = {
  dark: { background: '#121417', card: '#15171c', text: '#e2e4e9', accent: '#5fd3e6', green: '#72cb9f', yellow: '#e7be6a', orange: '#e59c61', red: '#e27979', blue: '#72c3e9', purple: '#a896ee' },
  light: { background: '#f7f5f2', card: '#fdfcfa', text: '#1d212a', accent: '#0e7490', green: '#2f855a', yellow: '#9a6b00', orange: '#b8561b', red: '#c43c3c', blue: '#1f73b7', purple: '#6f55c9' },
};

/** The colours of a shipped theme, read from its stylesheet. */
export function colorsOfTheme(theme: string, light: boolean): ThemeColors {
  const fallback = NASDASH_COLORS[light ? 'light' : 'dark'];
  if (theme === 'nasdash' || typeof document === 'undefined') return fallback;
  const probe = document.createElement('i');
  probe.className = `theme-${theme}`;
  probe.hidden = true;
  document.body.appendChild(probe);
  const style = getComputedStyle(probe);
  const read = (name: string) => style.getPropertyValue(name).trim().toLowerCase();
  const card = read('--nd-card-bg-rgb').split(',').map(Number);
  const colors = Object.fromEntries(THEME_COLORS.map(name => {
    const value = name === 'card'
      ? (card.length === 3 && card.every(Number.isFinite) ? `#${card.map(part => part.toString(16).padStart(2, '0')).join('')}` : '')
      : read(`--nd-${name === 'background' ? 'bg' : name}`);
    return [name, isHex(value) ? value : fallback[name]];
  })) as ThemeColors;
  probe.remove();
  return colors;
}

/**
 * The two colours that make a picture: the hue that covers most of it, for the
 * surfaces, and its liveliest one, for the accent. `pixels` is RGBA.
 */
export function colorsOfPicture(pixels: Uint8ClampedArray | readonly number[]): { ground: string; accent: string; light: boolean } {
  const bins = Array.from({ length: 24 }, () => ({ pixels: 0, count: 0, vivid: 0, sum: [0, 0, 0] }));
  let lightness = 0, seen = 0;
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;
    const rgb = [pixels[index], pixels[index + 1], pixels[index + 2]];
    const { l, c, h } = toOklch(`#${rgb.map(part => part.toString(16).padStart(2, '0')).join('')}`);
    lightness += l; seen += 1;
    if (c < 0.02) continue;
    const bin = bins[Math.floor(h / 15) % 24];
    // Near black and near white carry little colour, however saturated.
    const weight = c * (1 - Math.abs(l - 0.6));
    bin.pixels += 1; bin.count += c; bin.vivid += weight;
    rgb.forEach((part, channel) => { bin.sum[channel] += part * weight; });
  }
  const colored = bins.filter(bin => bin.pixels > 0);
  const light = seen > 0 && lightness / seen > 0.6;
  if (!colored.length) return { ground: '#808080', accent: light ? '#3b5bdb' : '#9db4ff', light };
  const colorOf = (bin: (typeof colored)[number]) => {
    const top = Math.max(...bin.sum) || 1;
    return `#${bin.sum.map(part => Math.round(part / top * 200).toString(16).padStart(2, '0')).join('')}`;
  };
  const ground = colored.reduce((best, bin) => (bin.count > best.count ? bin : best));
  // The liveliest on average, unless it is only a few specks.
  const lively = (bin: (typeof colored)[number]) => bin.vivid / bin.pixels * Math.min(1, bin.pixels / (seen * 0.02));
  const accent = colored.reduce((best, bin) => (lively(bin) > lively(best) ? bin : best));
  return { ground: colorOf(ground), accent: colorOf(accent), light };
}

/** What makes a theme hard to read, to warn about and mend. */
export function themeProblems(colors: ThemeColors): ThemeColor[] {
  const problems: ThemeColor[] = [];
  if (Math.min(contrast(colors.text, colors.card), contrast(colors.text, colors.background)) < 4.5) problems.push('text');
  if (contrast(colors.accent, colors.card) < 2) problems.push('accent');
  return problems;
}
export function mendTheme(colors: ThemeColors): ThemeColors {
  const text = readableOn(readableOn(colors.text, colors.card, 7), colors.background, 4.5);
  return { ...colors, text, accent: readableOn(colors.accent, colors.card, 3) };
}
