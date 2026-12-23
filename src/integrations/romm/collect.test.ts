import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IntegrationInstance } from '@/lib/types';
vi.mock('@/lib/widgetData/services', async original => ({ ...await original<typeof import('@/lib/widgetData/services')>(), serviceJson: vi.fn(), serviceBytes: vi.fn() }));
import { serviceBytes, serviceJson, ServiceError } from '@/lib/widgetData/services';
import { coverPath, resetRommArt, rommKit, toRetroLibrary } from './collect';
import sample from './samples/service.json';

const json = vi.mocked(serviceJson);
const source: IntegrationInstance = { id: 'romm-1', type: 'romm', name: 'RomM', settings: { url: 'https://romm.example.com' }, secrets: { apiKey: 'rmm_fake' } };
beforeEach(() => {
  vi.resetAllMocks();
  resetRommArt();
  // A platform's own page (`platform_ids=`) holds its games only; the NES has the one cover of the sample.
  json.mockImplementation(async (_instance, path) => (path === '/api/stats' ? sample.stats : path === '/api/platforms' ? sample.platforms : path.includes('platform_ids=2&') ? { items: sample.roms.items.filter(rom => rom.platform_display_name === 'NES') } : path.includes('platform_ids=') ? { items: [] } : sample.roms) as never);
});

describe('RomM', () => {
  it('maps the library, its platforms and the latest games', async () => {
    const summary = await rommKit.collect(source);
    expect(summary.totals).toEqual({ platforms: 3, games: 128, saves: 14, states: 5, screenshots: 22, sizeBytes: 9126805504 });
    expect(summary.platforms).toEqual([{ id: '2', name: 'NES', games: 70, covers: ['romm-812'] }, { id: '1', name: 'Game Boy', games: 54, logo: 'romm-logo-gb' }, { id: '3', name: 'Nintendo 64', games: 4, logo: 'romm-logo-n64' }]);
    expect(json.mock.calls.map(([, path]) => path).filter(path => path.includes('platform_ids=') && path.includes('created_at'))).toHaveLength(3);
    expect(summary.recent.map(game => [game.name, game.platform, game.cover])).toEqual([['Micro Mages', 'NES', 'romm-812'], ['Tobu Tobu Girl.gb', 'Game Boy', undefined], ['Odd path', 'NES', undefined]]);
    expect(json.mock.calls[0][2]?.headers).toEqual({ Authorization: 'Bearer rmm_fake' });
  });
  it('signs in with the account when chosen', async () => {
    await rommKit.collect({ ...source, settings: { ...source.settings, auth: 'login', username: 'player' }, secrets: { password: 'fake-password' } });
    expect(json.mock.calls[0][2]?.headers).toEqual({ Authorization: `Basic ${Buffer.from('player:fake-password').toString('base64')}` });
  });
  it('serves only the covers it listed, from RomM resources', async () => {
    await rommKit.collect(source);
    vi.mocked(serviceBytes).mockResolvedValue({ bytes: Buffer.from('img'), contentType: 'image/png', status: 200 });
    await rommKit.image!(source, 'romm-812');
    expect(vi.mocked(serviceBytes).mock.calls[0][1]).toBe('/assets/romm/resources/roms/2/812/cover/small.png?ts=2026-11-20 10:11:12');
    await expect(rommKit.image!(source, 'romm-999')).rejects.toThrow(ServiceError);
    expect(coverPath('../../etc/passwd')).toBeUndefined();
    expect(coverPath('/api/token')).toBeUndefined();
  });
  it('looks further than the newest games, then at screenshots, for a shelf without covers', async () => {
    const game = (id: number, extra: object) => ({ id, name: `Game ${id}`, ...extra });
    json.mockImplementation(async (_instance, path) => (path === '/api/stats' ? {} : path === '/api/platforms' ? [{ id: 9, slug: 'arcade', name: 'Arcade', rom_count: 435 }]
      : path.includes('matched=true') ? { items: [game(20, { path_cover_large: 'roms/9/20/cover/big.png' }), game(21, { merged_screenshots: ['/assets/romm/resources/roms/9/21/screenshots/0.jpg'] })] }
        : { items: Array.from({ length: 12 }, (_, index) => game(index + 1, {})) }) as never);
    expect((await rommKit.collect(source)).platforms).toEqual([{ id: '9', name: 'Arcade', games: 435, covers: ['romm-20', 'romm-shot-21'] }]);
    const calls = json.mock.calls.length;
    await rommKit.collect(source);
    // The shelves' pictures are kept: only the totals, the platforms and the latest games are read again.
    expect(json.mock.calls.length - calls).toBe(3);
  });
  it('falls back from a missing vector logo to the other file, and refuses what is not an image', async () => {
    await rommKit.collect(source);
    vi.mocked(serviceBytes).mockImplementation(async (_instance, path) => path.endsWith('.svg') ? { bytes: Buffer.from('<html>'), contentType: 'text/html', status: 200 } : { bytes: Buffer.from([0, 0, 1, 0, 1, 0]), contentType: 'image/x-icon', status: 200 });
    expect((await rommKit.image!(source, 'romm-logo-n64')).contentType).toBe('image/x-icon');
    vi.mocked(serviceBytes).mockResolvedValue({ bytes: Buffer.from('<html>'), contentType: 'text/html', status: 200 });
    await expect(rommKit.image!(source, 'romm-logo-n64')).rejects.toThrow(ServiceError);
  });
  it('fails clearly on an answer that is not RomM', () => {
    expect(() => toRetroLibrary(source, {}, { detail: 'Not found' }, {})).toThrow(ServiceError);
  });
});
