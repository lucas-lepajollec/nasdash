import fs from 'node:fs';
import path from 'node:path';
import type { AppearanceProfile, DashboardConfig } from './types';
import { getDataDirectory } from './dataDirectory';
import { pictureSize } from './pictureSize';

/**
 * The pictures uploaded to NasDash: logos and icons in `data/logos/` (`/api/logos/<file>`), wallpapers in
 * `data/wallpapers/` (`/api/wallpapers/<file>`). Before 0.5.1 both shared `data/logos/`, wallpapers with a `bg_`
 * prefix: `migrateWallpapers` separates them once. An address of either kind finds its file in both folders, so
 * nothing saved elsewhere (a widget, a backup, custom CSS) breaks.
 */
export type UploadKind = 'logos' | 'wallpapers';

const PICTURES = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.ico'];
/** Small versions of wallpapers, drawn by the browser of the administrator who opens the gallery. */
const PREVIEWS = 'previews';
const LEGACY_PREFIX = 'bg_';

export const uploadsDirectory = (kind: UploadKind): string => path.join(/* turbopackIgnore: true */ getDataDirectory(), kind);

export function ensureUploadsDirectory(kind: UploadKind): string {
  const directory = uploadsDirectory(kind);
  fs.mkdirSync(directory, { recursive: true });
  return directory;
}

/** The file behind an upload's name, in its own folder first; null when there is none. Never outside the two folders. */
export function uploadFile(kind: UploadKind, name: string): string | null {
  const safe = path.basename(name);
  if (!PICTURES.includes(path.extname(safe).toLowerCase())) return null;
  for (const folder of kind === 'logos' ? ['logos', 'wallpapers'] as const : ['wallpapers', 'logos'] as const) {
    const file = path.join(/* turbopackIgnore: true */ uploadsDirectory(folder), safe);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

export const previewFile = (name: string): string => path.join(/* turbopackIgnore: true */ uploadsDirectory('wallpapers'), PREVIEWS, `${path.basename(name)}.jpg`);

export interface UploadedPicture { name: string; url: string; mtime: number }

/** The pictures of one kind, newest first. */
export function listUploads(kind: UploadKind): UploadedPicture[] {
  const read = (folder: UploadKind, keep: (name: string) => boolean) => {
    const directory = uploadsDirectory(folder);
    if (!fs.existsSync(directory)) return [];
    return fs.readdirSync(directory)
      .filter(name => PICTURES.includes(path.extname(name).toLowerCase()) && keep(name))
      .map(name => ({ name, url: `/api/${kind}/${encodeURIComponent(name)}`, mtime: fs.statSync(path.join(/* turbopackIgnore: true */ directory, name)).mtimeMs }));
  };
  // Wallpapers that could not be moved (a read-only folder) still show as wallpapers.
  const legacy = (name: string) => name.startsWith(LEGACY_PREFIX);
  const files = kind === 'logos' ? read('logos', name => !legacy(name)) : [...read('wallpapers', () => true), ...read('logos', legacy)];
  return files.sort((a, b) => b.mtime - a.mtime);
}

export function deleteUpload(kind: UploadKind, name: string): boolean {
  const file = uploadFile(kind, name);
  if (!file) return false;
  fs.unlinkSync(file);
  fs.rmSync(previewFile(name), { force: true });
  return true;
}

/** Everything saved, as text: the data files (services, pages, icons, bookmarks, custom CSS…) but not their copies. */
function savedText(): string {
  const directory = getDataDirectory();
  if (!fs.existsSync(directory)) return '';
  return fs.readdirSync(directory)
    .filter(name => name.endsWith('.json') && !/\.(example|previous|pre-[a-z]+)\.json$/.test(name))
    .map(name => fs.readFileSync(path.join(/* turbopackIgnore: true */ directory, name), 'utf8'))
    .join('\n');
}

/**
 * Which of these pictures something saved still names. Read from the data itself rather than from a list of places:
 * a logo may be the icon of a page, a widget, a bookmark… and a place forgotten here would let a used one be deleted.
 */
export function usedUploads(names: readonly string[], config?: DashboardConfig): Set<string> {
  const text = savedText() + (config ? JSON.stringify(config) : '');
  return new Set(names.filter(name => text.includes(name) || text.includes(encodeURIComponent(name))));
}

type Look = AppearanceProfile['settings'] | undefined;
const WALLPAPER_KEYS = ['backgroundImage', 'mobileWallpaper'] as const;
const LEGACY_URL = /^\/api\/logos\/([^/?#]+)$/;

/** The wallpaper settings of a configuration and of its saved appearances. */
function looksOf(config: Partial<DashboardConfig>): Record<string, unknown>[] {
  const profiles = [...(config.appearanceProfiles ?? []), ...(config.settings?.mobileAppearanceProfiles ?? [])];
  return [config.settings as Look, ...profiles.map(profile => profile.settings)].filter(Boolean) as Record<string, unknown>[];
}

/** A picture nothing names, as large as a screen: a wallpaper uploaded before they had a name of their own. */
function looksLikeWallpaper(file: string): boolean {
  const size = pictureSize(file);
  if (!size) return false;
  const ratio = size.width / size.height;
  return (size.width >= 1000 && ratio >= 1.3) || (size.height >= 1000 && ratio <= 0.7 && size.width >= 600);
}

/**
 * Moves the wallpapers out of `data/logos/` and updates the settings that name them (the caller saves them). Safe to
 * run again: after an interrupted start, or on the data of an older backup. Returns whether settings changed.
 */
export function migrateWallpapers(config: Partial<DashboardConfig>): boolean {
  const logos = uploadsDirectory('logos'), wallpapers = uploadsDirectory('wallpapers');
  const looks = looksOf(config);
  const named = new Set(looks.flatMap(look => WALLPAPER_KEYS.map(key => typeof look[key] === 'string' ? LEGACY_URL.exec(look[key])?.[1] : undefined)).filter(name => name !== undefined));
  try {
    const first = !fs.existsSync(wallpapers);
    const files = fs.existsSync(logos) ? fs.readdirSync(logos).filter(name => PICTURES.includes(path.extname(name).toLowerCase())) : [];
    // Only once: later, a large picture among the logos is there because someone put it there.
    const used = first && files.length ? usedUploads(files) : null;
    const moving = files.filter(name => name.startsWith(LEGACY_PREFIX) || named.has(name) || (used && !used.has(name) && looksLikeWallpaper(path.join(/* turbopackIgnore: true */ logos, name))));
    if (first || moving.length) fs.mkdirSync(wallpapers, { recursive: true });
    for (const name of moving) {
      const target = path.join(/* turbopackIgnore: true */ wallpapers, name);
      if (!fs.existsSync(target)) fs.renameSync(path.join(/* turbopackIgnore: true */ logos, name), target);
    }
    if (moving.length) console.info(`[NASDASH] ${moving.length} wallpaper(s) moved from data/logos to data/wallpapers.`);
  } catch (error) {
    // Nothing is lost: what stayed in data/logos is still found and shown.
    console.error('[NASDASH] Wallpapers could not be moved to data/wallpapers; they stay in data/logos.', error);
  }
  let changed = false;
  for (const look of looks) {
    for (const key of WALLPAPER_KEYS) {
      const name = typeof look[key] === 'string' ? LEGACY_URL.exec(look[key])?.[1] : undefined;
      if (!name || !fs.existsSync(path.join(/* turbopackIgnore: true */ wallpapers, path.basename(name)))) continue;
      look[key] = `/api/wallpapers/${name}`;
      changed = true;
    }
  }
  return changed;
}
