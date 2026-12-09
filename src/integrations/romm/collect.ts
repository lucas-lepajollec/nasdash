import type { IntegrationInstance } from '@/lib/types';
import type { RetroGame, RetroLibrarySummary } from '@/lib/widgetData/contracts';
import { array, date, number, object, serviceJson, string, ServiceError } from '@/lib/widgetData/services';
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
 * Covers are files under `/assets/romm/resources/`, served by RomM's own web
 * server.
 */
/** Platforms whose latest covers are read, so any of them can be chosen as a shelf in the widget. */
const PICTURED = 24;
const ROM_QUERY = 'order_by=created_at&order_dir=desc&with_provider_metadata=false&with_char_index=false&with_filter_values=false&with_rom_id_index=false';
const RESOURCES = '/assets/romm/resources/';
const headers = (instance: IntegrationInstance): Record<string, string> => instance.settings.auth === 'login'
  ? { Authorization: `Basic ${Buffer.from(`${instance.settings.username ?? ''}:${instance.secrets?.password ?? ''}`).toString('base64')}` }
  : { Authorization: `Bearer ${instance.secrets?.apiKey ?? ''}` };
export const rommRequest = <T = unknown>(instance: IntegrationInstance, path: string) => serviceJson<T>(instance, path, { headers: headers(instance) });

/** Cover ids → the RomM file each one is, for this connection: only covers RomM listed are served (a day, bounded). */
const covers = new Map<string, { path: string; at: number }>();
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

/** A rom's cover, remembered for this connection so the image route may serve it. */
function rememberCover(instance: IntegrationInstance, rom: Record<string, unknown>, now: number): string | undefined {
  const id = number(rom.id);
  const path = coverPath(rom.path_cover_small) ?? coverPath(rom.path_cover_large);
  if (!id || !path) return undefined;
  const cover = `romm-${id}`;
  covers.delete(coverKey(instance, cover));
  covers.set(coverKey(instance, cover), { path, at: now });
  return cover;
}

export function toRetroLibrary(instance: IntegrationInstance, stats: unknown, platforms: unknown, roms: unknown, now = Date.now(), platformRoms: Record<string, unknown> = {}): RetroLibrarySummary {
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
  const list = array(platforms).map(object).map(platform => ({ id: String(number(platform.id)), name: (string(platform.custom_name) || string(platform.name)).slice(0, 80), games: number(platform.rom_count) }))
    .filter(platform => platform.games > 0).sort((a, b) => b.games - a.games)
    .map(platform => {
      const pictured = array(object(platformRoms[platform.id]).items).map(object).map(rom => rememberCover(instance, rom, now)).filter((cover): cover is string => !!cover).slice(0, 3);
      return pictured.length ? { ...platform, covers: pictured } : platform;
    });
  while (covers.size > 5000) covers.delete(covers.keys().next().value!);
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
  // The biggest platforms' latest covers, for their shelves (the last twelve games, so three with a cover are found
  // even when the newest have none); a refusal only leaves a shelf without pictures.
  const biggest = Array.isArray(platforms) ? array(platforms).map(object).filter(platform => number(platform.rom_count) > 0).sort((a, b) => number(b.rom_count) - number(a.rom_count)).slice(0, PICTURED).map(platform => String(number(platform.id))) : [];
  const platformRoms = Object.fromEntries(await Promise.all(biggest.map(async id => [id, await rommRequest(instance, `/api/roms?${ROM_QUERY}&limit=12&platform_ids=${encodeURIComponent(id)}&platform_id=${encodeURIComponent(id)}`).catch(() => undefined)] as const)));
  return toRetroLibrary(instance, stats, platforms, roms, Date.now(), platformRoms);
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
    return coverBytes(instance, known.path, headers(instance));
  },
};
