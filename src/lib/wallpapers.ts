import { luminance, toOklch } from './color';
import { LIGHT_THEMES } from './themes';

/**
 * The themes each scene is drawn for (`nasdash` is the default theme; `apple-light` stands for any other light one),
 * with the ground and the accent their pictures are tinted after: a theme made by the user takes the pictures of the
 * closest one. `wallpapers.test.ts` checks them against the stylesheet.
 */
export const SCENE_COLORS: Readonly<Record<string, readonly [ground: string, accent: string]>> = {
  nasdash: ['#121417', '#5fd3e6'], 'apple-dark': ['#000000', '#2997ff'], 'apple-light': ['#f5f5f7', '#0071e3'], 'catppuccin-latte': ['#e6e9ef', '#8839ef'], 'catppuccin-macchiato': ['#181926', '#8aadf4'],
  cyberpunk: ['#090112', '#ff007f'], dracula: ['#1a1b24', '#ff79c6'], 'everforest-dark': ['#2b3339', '#a7c080'], 'everforest-light': ['#f2efdf', '#657400'], 'github-dark': ['#0d1117', '#58a6ff'], 'github-light': ['#f6f8fa', '#0969da'],
  'gruvbox-dark': ['#282828', '#fe8019'], 'gruvbox-light': ['#f2e5bc', '#af3a03'], 'kanagawa-wave': ['#1f1f28', '#7e9cd8'], 'matrix-cyber': ['#070c0a', '#00ff88'], midnight: ['#000000', '#ffffff'], nord: ['#20242c', '#88c0d0'], 'nord-light': ['#e5e9f0', '#4a6f9f'],
  ocean: ['#070b12', '#38bdf8'], 'one-dark-pro': ['#21252b', '#61afef'], 'rose-pine-dark': ['#191724', '#eb6f92'], 'rose-pine-dawn': ['#f2e9e1', '#b4637a'], 'solarized-dark': ['#002b36', '#268bd2'], 'solarized-light': ['#eee8d5', '#1f78b8'],
  'tokyo-night': ['#1a1b26', '#7aa2f7'], 'tokyo-night-day': ['#e1e2e7', '#2468cf'],
};
export const THEMED_WALLPAPERS = Object.keys(SCENE_COLORS);

/** The theme whose pictures go best with these colours: light with light, then the accent, which is what the scenes glow with. */
export function closestScene({ background, accent, text }: { background: string; accent: string; text: string }): string {
  const parts = (hex: string) => { const { l, c, h } = toOklch(hex), angle = h * Math.PI / 180; return { l, a: c * Math.cos(angle), b: c * Math.sin(angle) }; };
  const light = luminance(background) > luminance(text), ground = parts(background), glow = parts(accent);
  const far = ([otherGround, otherGlow]: readonly [string, string]) => {
    const under = parts(otherGround), lit = parts(otherGlow);
    return Math.hypot(glow.a - lit.a, glow.b - lit.b) + 0.15 * Math.abs(glow.l - lit.l) + 1.2 * Math.hypot(ground.a - under.a, ground.b - under.b) + 0.35 * Math.abs(ground.l - under.l);
  };
  return Object.entries(SCENE_COLORS).filter(([, [other]]) => luminance(other) > 0.4 === light).reduce((best, next) => (far(next[1]) < far(best[1]) ? next : best))[0];
}

/**
 * The wallpapers shipped with NasDash: pixel-art scenes, each drawn once per theme in that theme's colours
 * (`public/wallpapers/scenes/<scene>/<theme>.webp`, and `-portrait` for phones; made for NasDash with an image
 * model, then tinted per theme). By night in the dark themes, by day in the light ones. A scene is saved as its folder and drawn through `resolveWallpaper`.
 */
export const SCENE_WALLPAPERS = ['pond', 'valley', 'bridge', 'grotto'] as const;
const sceneFolder = (scene: string) => `/wallpapers/scenes/${scene}/`;
const isSceneFolder = (value: string | null | undefined): value is string => SCENE_WALLPAPERS.some(scene => value === sceneFolder(scene));
/** Wallpapers earlier versions shipped (the tinted folds, then five drawn landscapes): saved values now draw the first scene. */
const RETIRED_WALLPAPERS = ['/wallpapers/themes/', ...['aurora', 'dusk', 'mist', 'waves', 'dawn'].map(name => `/wallpapers/nasdash-${name}.jpg`)];
const current = (value: string | null | undefined) => (value && RETIRED_WALLPAPERS.includes(value) ? sceneFolder(SCENE_WALLPAPERS[0]) : value);
export function themeWallpaper(theme: string | undefined, phone = false, light = false, folder: string = sceneFolder(SCENE_WALLPAPERS[0])): string {
  // NasDash's own theme in light mode takes the light picture.
  const known = (!theme || theme === 'nasdash') && light ? 'apple-light' : THEMED_WALLPAPERS.includes(theme ?? '') ? theme! : LIGHT_THEMES.includes(theme ?? '') ? 'apple-light' : 'nasdash';
  return `${folder}${known}${phone ? '-portrait' : ''}.webp`;
}
/** The picture a saved wallpaper value draws, for this theme and screen. */
export function resolveWallpaper(value: string | null | undefined, theme: string | undefined, phone = false, light = false): string {
  const saved = current(value);
  return isSceneFolder(saved) ? themeWallpaper(theme, phone, light, saved) : saved ?? '';
}

/** The wallpapers offered in Appearance; the first is the default. */
export const BUNDLED_WALLPAPERS = SCENE_WALLPAPERS.map(scene => ({ id: scene, src: sceneFolder(scene) }));
export const DEFAULT_WALLPAPER = BUNDLED_WALLPAPERS[0].src;
export const isBundledWallpaper = (value: unknown): value is string => typeof value === 'string' && (BUNDLED_WALLPAPERS.some(item => item.src === value) || RETIRED_WALLPAPERS.includes(value));

/** An uploaded image: `/api/wallpapers/<file>`, or `/api/logos/<file>` as versions before 0.5.1 saved it. */
const UPLOADED = /^\/api\/(?:wallpapers|logos)\/([A-Za-z0-9._-]+)$/;
export function uploadedWallpaperFile(value: unknown): string | null {
  return typeof value === 'string' ? UPLOADED.exec(value)?.[1] ?? null : null;
}

/**
 * The wallpaper the sign-in screen shows: the dashboard's own one. A bundled image as is, an uploaded one through
 * `/api/setup/wallpaper` (which serves that single file before signing in), an external address as is; none when
 * the dashboard has none (the theme's background then shows).
 */
export function signInWallpaper(value: unknown, which: 'desktop' | 'mobile' = 'desktop'): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  if (isBundledWallpaper(value)) return value;
  if (uploadedWallpaperFile(value)) return which === 'mobile' ? '/api/setup/wallpaper?screen=mobile' : '/api/setup/wallpaper';
  return /^https?:\/\//i.test(value) ? value : null;
}
