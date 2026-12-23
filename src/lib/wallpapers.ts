import { LIGHT_THEMES } from './themes';

/** The themes each scene is drawn for (`nasdash` is the default theme; `apple-light` stands for any other light one). */
export const THEMED_WALLPAPERS = [
  'nasdash', 'apple-dark', 'apple-light', 'catppuccin-latte', 'catppuccin-macchiato', 'cyberpunk', 'dracula', 'everforest-dark', 'everforest-light',
  'github-dark', 'github-light', 'gruvbox-dark', 'gruvbox-light', 'kanagawa-wave', 'matrix-cyber', 'midnight', 'nord', 'nord-light', 'ocean',
  'one-dark-pro', 'rose-pine-dark', 'rose-pine-dawn', 'solarized-dark', 'solarized-light', 'tokyo-night', 'tokyo-night-day',
];

/**
 * The wallpapers shipped with NasDash: pixel-art scenes, each drawn once per theme in that theme's colours
 * (`public/wallpapers/scenes/<scene>/<theme>.webp`, and `-portrait` for phones; made for NasDash with an image
 * model, then tinted per theme). A scene is saved as its folder and drawn through `resolveWallpaper`.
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
