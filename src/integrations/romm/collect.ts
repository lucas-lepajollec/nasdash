import type { IntegrationInstance } from '@/lib/types';
import type { RetroGame, RetroLibrarySummary } from '@/lib/widgetData/contracts';
import { array, date, number, object, serviceJson, string, ServiceError } from '@/lib/widgetData/services';
import { TtlCache } from '@/lib/widgetData/cache';
import { sniffIcon } from '@/lib/widgetData/favicon';
import type { KitServer } from '../kitServer';
import { coverBytes } from '../reading/shared';
import { demoArtId } from '@/lib/demo/library';

/**
 * RomM (`backend/endpoints`, docs.romm.app › API authentication, checked
 * 2026-11-26): a client API token (`rmm_…`) as `Authorization: Bearer`, or
 * HTTP Basic with the account. `GET /api/stats` (`PLATFORMS`, `ROMS`, `SAVES`,
 * `STATES`, `SCREENSHOTS`, `TOTAL_FILESIZE_BYTES`), `GET /api/platforms`
 * (`id`, `name`, `custom_name`, `rom_count`) and the latest games
 * `GET /api/roms?order_by=created_at&order_dir=desc&limit=` (`items[]`: `id`,
 * `name`, `fs_name`, `platform_display_name`, `path_cover_small`,
 * `created_at`); for the biggest platforms, their latest covers with the same
 * request filtered by platform (`platform_ids`, `platform_id` before RomM 4).
 * A shelf still short of covers looks at more games (`matched=true`, by name),
 * then takes screenshots (`merged_screenshots`); an empty one shows the logo
 * RomM ships for the platform (`/assets/platforms/<slug>.svg` or `.ico`).
 * Covers are files under `/assets/romm/resources/`, served by RomM's own web
 * server.
 */
/** Platforms whose latest covers are read, so any of them can be chosen as a shelf in the widget. */
const PICTURED = 24;
const LIGHT = 'with_provider_metadata=false&with_char_index=false&with_filter_values=false&with_rom_id_index=false';
const ROM_QUERY = `order_by=created_at&order_dir=desc&${LIGHT}`;
/** Games looked at when the newest ones have too few covers. */
const WIDER = 60;
const RESOURCES = '/assets/romm/resources/';
const headers = (instance: IntegrationInstance): Record<string, string> => instance.settings.auth === 'login'
  ? { Authorization: `Basic ${Buffer.from(`${instance.settings.username ?? ''}:${instance.secrets?.password ?? ''}`).toString('base64')}` }
  : { Authorization: `Bearer ${instance.secrets?.apiKey ?? ''}` };
export const rommRequest = <T = unknown>(instance: IntegrationInstance, path: string) => serviceJson<T>(instance, path, { headers: headers(instance) });

/** Cover ids → the RomM file each one is, for this connection: only covers RomM listed are served (a day, bounded). */
const covers = new Map<string, { paths: string[]; at: number }>();
const coverKey = (instance: IntegrationInstance, id: string) => `${instance.id}\u0000${id}`;
/** A resources path RomM gave (`roms/…/cover/small.png?ts=…`, or already under /assets/romm/resources/), kept inside that folder. */
export function coverPath(value: unknown): string | undefined {
  const raw = string(value).trim();
  if (!raw) return undefined;
  const path = raw.startsWith(RESOURCES) ? raw : raw.startsWith('/') ? undefined : `${RESOURCES}${raw}`;
  if (!path) return undefined;
  const [file] = path.split('?');
  if (file.includes('..') || file.includes('\\') || !/\.(png|jpe?g|webp|gif|avif)$/i.test(file)) return undefined;
  return path;
}

/** Lets the image route serve these files under this id, for this connection. */
function remember(instance: IntegrationInstance, id: string, paths: string[], now: number): string {
  covers.delete(coverKey(instance, id));
  covers.set(coverKey(instance, id), { paths, at: now });
  while (covers.size > 5000) covers.delete(covers.keys().next().value!);
  return id;
}

/** A rom's cover: the small file, else the large one. */
function rememberCover(instance: IntegrationInstance, rom: Record<string, unknown>, now: number): string | undefined {
  const id = number(rom.id);
  const paths = [coverPath(rom.path_cover_small), coverPath(rom.path_cover_large)].filter((path): path is string => !!path);
  return id && paths.length ? remember(instance, `romm-${id}`, paths, now) : undefined;
}

/** A rom's first screenshot, for the shelves of platforms without covers (arcade boards). */
function rememberShot(instance: IntegrationInstance, rom: Record<string, unknown>, now: number): string | undefined {
  const id = number(rom.id);
  const path = [...array(rom.merged_screenshots), ...array(rom.path_screenshots)].map(coverPath).find(found => !!found);
  return id && path ? remember(instance, `romm-shot-${id}`, [path], now) : undefined;
}

/** Folder names people use, where RomM's logos have another one. */
const LOGO_ALIASES: Record<string, string> = { neogeo: 'neogeoaes', 'neo-geo': 'neogeoaes', mame: 'arcade', fbneo: 'arcade', fba: 'arcade', ps1: 'psx', playstation: 'psx', megadrive: 'genesis', 'mega-drive': 'genesis', md: 'genesis', sfc: 'snes', famicom: 'nes', pce: 'tg16', pcengine: 'tg16', gc: 'ngc', gamecube: 'ngc' };
/** The logo RomM ships for a platform (kept out of its library files, so outside `coverPath`). */
function rememberLogo(instance: IntegrationInstance, platform: Record<string, unknown>, now: number): string | undefined {
  const names = [platform.slug, platform.fs_slug].map(value => string(value).toLowerCase()).filter(slug => /^[a-z0-9][a-z0-9-]{0,60}$/.test(slug));
  const slugs = [...new Set(names.flatMap(slug => [slug, LOGO_ALIASES[slug] ?? slug]))];
  if (!slugs.length) return undefined;
  return remember(instance, `romm-logo-${slugs[0]}`, slugs.flatMap(slug => [`/assets/platforms/${slug}.svg`, `/assets/platforms/${slug}.ico`]), now);
}

/** A platform's three pictures, read again every hour or when games are added to it. */
const shelfArt = new TtlCache<string[]>(3_600_000, 500, 86_400_000);
export const resetRommArt = () => { shelfArt.clear(); covers.clear(); };
/** RomM answers each of these from its whole library: a few at a time. */
const AT_ONCE = 5;
async function inTurn<T, R>(items: readonly T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, async () => { while (next < items.length) { const index = next++; results[index] = await work(items[index]); } }));
  return results;
}
async function platformArt(instance: IntegrationInstance, id: string, games: number): Promise<string[]> {
  return shelfArt.get([instance.id, instance.settings.url, id, games].join('\u0000'), async () => {
    const now = Date.now();
    const scope = `platform_ids=${encodeURIComponent(id)}&platform_id=${encodeURIComponent(id)}`;
    const roms = async (query: string) => array(object(await rommRequest(instance, `/api/roms?${query}&${scope}`)).items).map(object);
    const found = new Set<string>();
    const take = (items: Record<string, unknown>[], pick: typeof rememberCover) => {
      for (const rom of items) { if (found.size >= 3) return; const art = pick(instance, rom, now); if (art) found.add(art); }
    };
    const newest = await roms(`${ROM_QUERY}&limit=12`);
    take(newest, rememberCover);
    if (found.size < 3 && games > newest.length) {
      // The games a metadata source recognised are the ones that have pictures.
      const wider = await roms(`order_by=name&order_dir=asc&matched=true&${LIGHT}&limit=${WIDER}`).catch(() => []);
      take(wider, rememberCover);
      take([...newest, ...wider], rememberShot);
    } else if (found.size < 3) take(newest, rememberShot);
    return [...found];
  });
}

export function toRetroLibrary(instance: IntegrationInstance, stats: unknown, platforms: unknown, roms: unknown, now = Date.now(), art: Record<string, string[]> = {}): RetroLibrarySummary {
  const totals = object(stats), page = object(roms);
  if (!Array.isArray(platforms) || !Array.isArray(page.items)) throw new ServiceError('widgets.error.parse');
  const recent: RetroGame[] = [];
  for (const raw of array(page.items).slice(0, 24)) {
    const rom = object(raw), id = number(rom.id);
    if (!id) continue;
    const cover = rememberCover(instance, rom, now);
    recent.push({
      id: String(id), name: (string(rom.name) || string(rom.fs_name)).slice(0, 160) || `#${id}`,
      platform: string(rom.platform_display_name).slice(0, 80),
      ...(cover ? { cover } : {}),
      ...(date(rom.created_at) ? { addedAt: date(rom.created_at) } : {}),
    });
  }
  const list = array(platforms).map(object).filter(platform => number(platform.rom_count) > 0).sort((a, b) => number(b.rom_count) - number(a.rom_count))
    .map(platform => {
      const id = String(number(platform.id)), pictured = art[id] ?? [];
      const logo = pictured.length ? undefined : rememberLogo(instance, platform, now);
      return {
        id, name: (string(platform.custom_name) || string(platform.name)).slice(0, 80), games: number(platform.rom_count),
        ...(pictured.length ? { covers: pictured } : {}), ...(logo ? { logo } : {}),
      };
    });
  const optional = (key: string) => typeof totals[key] === 'number' ? { [key.toLowerCase()]: number(totals[key]) } : {};
  return {
    provider: 'romm', name: instance.name,
    totals: {
      platforms: typeof totals.PLATFORMS === 'number' ? number(totals.PLATFORMS) : list.length,
      games: typeof totals.ROMS === 'number' ? number(totals.ROMS) : list.reduce((sum, platform) => sum + platform.games, 0),
      ...optional('SAVES'), ...optional('STATES'), ...optional('SCREENSHOTS'),
      ...(typeof totals.TOTAL_FILESIZE_BYTES === 'number' ? { sizeBytes: number(totals.TOTAL_FILESIZE_BYTES) } : {}),
    },
    platforms: list.slice(0, 40), recent, fetchedAt: now,
  };
}

export async function collectRomm(instance: IntegrationInstance): Promise<RetroLibrarySummary> {
  const [stats, platforms, roms] = await Promise.all([
    rommRequest(instance, '/api/stats').catch(() => ({})),
    rommRequest(instance, '/api/platforms'),
    rommRequest(instance, `/api/roms?${ROM_QUERY}&limit=24`),
  ]);
  // The biggest platforms' pictures, for their shelves; a refusal only leaves a shelf with its logo.
  const biggest = Array.isArray(platforms) ? array(platforms).map(object).filter(platform => number(platform.rom_count) > 0).sort((a, b) => number(b.rom_count) - number(a.rom_count)).slice(0, PICTURED) : [];
  const art = Object.fromEntries(await inTurn(biggest, async platform => {
    const id = String(number(platform.id));
    return [id, await platformArt(instance, id, number(platform.rom_count)).catch(() => [])] as const;
  }));
  return toRetroLibrary(instance, stats, platforms, roms, Date.now(), art);
}

/** The public demo: made-up games with covers drawn for NasDash (`public/demo/art/retro-*.webp`). */
const DEMO_SHELVES: [string, string, number, [string, string][]][] = [
  ['1', 'Game Boy', 61, [['lantern-moth', 'Lantern Moth'], ['pocket-comet', 'Pocket Comet'], ['tidepool-tales', 'Tidepool Tales']]],
  ['2', 'NES', 54, [['brick-knight', 'Brick Knight'], ['star-ferry', 'Star Ferry'], ['mole-patrol', 'Mole Patrol']]],
  ['3', 'Super Nintendo', 41, [['sky-harbor', 'Sky Harbor'], ['rune-racer', 'Rune Racer'], ['frost-hollow', 'Frost Hollow']]],
  ['4', 'Game Boy Advance', 33, [['clockwork-fox', 'Clockwork Fox'], ['coral-kingdom', 'Coral Kingdom'], ['ember-quest', 'Ember Quest']]],
];
export function demoRetro(instance: IntegrationInstance): RetroLibrarySummary {
  const day = 86_400_000, now = Date.now();
  const cover = (slug: string) => demoArtId(`retro-${slug}`);
  // Newest first, taking turns between the shelves.
  const games = [0, 1, 2].flatMap(step => DEMO_SHELVES.map(([, platform, , list]) => ({ platform, slug: list[step][0], name: list[step][1] }))).slice(0, 8);
  return {
    provider: 'romm', name: instance.name,
    totals: { platforms: 6, games: 214, saves: 38, states: 12, screenshots: 57, sizeBytes: 18.4 * 1024 ** 3 },
    platforms: [
      ...DEMO_SHELVES.map(([id, name, games, list]) => ({ id, name, games, covers: list.map(([slug]) => cover(slug)) })),
      { id: '5', name: 'PICO-8', games: 17 }, { id: '6', name: 'Mega Drive', games: 8 },
    ],
    recent: games.map((game, index) => ({ id: String(index + 1), name: game.name, platform: game.platform, cover: cover(game.slug), addedAt: now - (index + 1) * day })),
    fetchedAt: now,
  };
}

export const rommKit: KitServer<RetroLibrarySummary> = {
  ttlMs: 120_000,
  collect: collectRomm,
  test: async instance => { const platforms = await rommRequest(instance, '/api/platforms'); if (!Array.isArray(platforms)) throw new ServiceError('widgets.error.parse'); },
  demo: demoRetro,
  image: async (instance, id) => {
    const known = covers.get(coverKey(instance, id));
    if (!known || Date.now() - known.at > 86_400_000) throw new ServiceError('widgets.error.notFound', 404);
    let failure: unknown;
    for (const path of known.paths) {
      try {
        const file = await coverBytes(instance, path, headers(instance));
        if (path.startsWith(RESOURCES)) return file;
        // A logo: checked as an icon (a vector one may carry nothing active).
        const icon = sniffIcon(file.bytes, file.contentType);
        if (icon) return { bytes: file.bytes, contentType: icon.contentType };
      } catch (error) { failure = error; }
    }
    throw failure ?? new ServiceError('widgets.error.notFound', 404);
  },
};
