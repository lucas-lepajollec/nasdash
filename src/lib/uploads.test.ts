import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const auth = vi.hoisted(() => ({ admin: true }));
vi.mock('@/lib/auth', async original => ({
  ...await original<typeof import('./auth')>(),
  checkAdmin: () => auth.admin ? null : new Response(null, { status: 401 }),
}));

let directory = '';
const at = (...names: string[]) => path.join(directory, ...names);
const list = (folder: string) => fs.existsSync(at(folder)) ? fs.readdirSync(at(folder)).sort() : null;
const save = (file: string, value: unknown) => fs.writeFileSync(at(file), JSON.stringify(value));
const saved = (file: string) => JSON.parse(fs.readFileSync(at(file), 'utf8'));
/** The first bytes of a PNG of that size: all that is read to tell a wallpaper from a logo. */
function png(width: number, height: number) {
  const bytes = Buffer.alloc(40);
  bytes.writeUInt32BE(0x89504e47, 0);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-uploads-'));
  vi.stubEnv('NASDASH_DATA_DIR', directory);
  vi.stubEnv('NASDASH_DEMO_MODE', 'false');
  vi.resetModules();
  auth.admin = true;
  for (const key of ['__cachedConfig', '__cachedConfigMtime', '__cachedServices', '__cachedTopology', '__cachedCalendar', '__cachedUsers']) delete (globalThis as Record<string, unknown>)[key];
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  fs.mkdirSync(at('logos'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The data of a 0.5.0 installation: wallpapers and logos in one folder. */
function oldInstallation() {
  for (const name of ['bg_sea.png', 'bg_unused.png']) fs.writeFileSync(at('logos', name), png(1920, 1080));
  fs.writeFileSync(at('logos', 'before-prefix.png'), png(2560, 1440)); // used as the phone wallpaper
  fs.writeFileSync(at('logos', 'forgotten.png'), png(1920, 1080)); // nothing names it, large as a screen
  fs.writeFileSync(at('logos', 'banner.png'), png(1920, 1080)); // large, but a service shows it
  fs.writeFileSync(at('logos', 'jellyfin.png'), png(256, 256));
  fs.writeFileSync(at('logos', 'old.png'), png(256, 256));
  fs.writeFileSync(at('logos', 'page.png'), png(64, 64));
  save('config.json', {
    devices: [],
    settings: { title: 'Home', panels: [], securityMode: 'private', backgroundImage: '/api/logos/bg_sea.png', mobileWallpaper: '/api/logos/before-prefix.png', mobileAppearanceProfiles: [{ id: '2', name: 'Phone', settings: { mobileWallpaper: '/api/logos/before-prefix.png' } }] },
    appearanceProfiles: [{ id: '1', name: 'Sea', settings: { backgroundImage: '/api/logos/bg_sea.png' } }, { id: '3', name: 'Web', settings: { backgroundImage: 'https://images.example/a.jpg' } }],
  });
  save('services.json', [{ id: 'c', title: 'Media', services: [{ id: 's', name: 'Jellyfin', logo: '/api/logos/jellyfin.png' }, { id: 'b', name: 'Banner', logo: '/api/logos/banner.png' }] }]);
  save('pages.json', { pages: [{ id: 'home', icon: '/api/logos/page.png', widgets: [{ settings: { images: { movies: '/api/logos/bg_sea.png' } } }] }] });
}

describe('separating wallpapers from logos', () => {
  it('moves the wallpapers of an older version and updates the settings that name them', async () => {
    oldInstallation();
    const { readConfig } = await import('./config');
    const config = readConfig();
    expect(list('wallpapers')).toEqual(['before-prefix.png', 'bg_sea.png', 'bg_unused.png', 'forgotten.png']);
    expect(list('logos')).toEqual(['banner.png', 'jellyfin.png', 'old.png', 'page.png']);
    expect(config.settings.backgroundImage).toBe('/api/wallpapers/bg_sea.png');
    const file = saved('config.json');
    expect(file.settings.mobileWallpaper).toBe('/api/wallpapers/before-prefix.png');
    expect(file.settings.mobileAppearanceProfiles[0].settings.mobileWallpaper).toBe('/api/wallpapers/before-prefix.png');
    expect(file.appearanceProfiles.map((profile: { settings: { backgroundImage: string } }) => profile.settings.backgroundImage)).toEqual(['/api/wallpapers/bg_sea.png', 'https://images.example/a.jpg']);
    expect(file.settings.title).toBe('Home');
  });

  it('still answers the addresses saved before, in widgets and custom CSS', async () => {
    oldInstallation();
    (await import('./config')).readConfig();
    const { uploadFile } = await import('./uploads');
    expect(uploadFile('logos', 'bg_sea.png')).toBe(at('wallpapers', 'bg_sea.png'));
    expect(uploadFile('wallpapers', 'jellyfin.png')).toBe(at('logos', 'jellyfin.png'));
    expect(uploadFile('logos', '../config.json')).toBeNull();
    expect(uploadFile('wallpapers', '../../etc/passwd.png')).toBeNull();
  });

  it('finishes a move that was interrupted, and changes nothing the next times', async () => {
    oldInstallation();
    fs.mkdirSync(at('wallpapers'));
    fs.renameSync(at('logos', 'bg_sea.png'), at('wallpapers', 'bg_sea.png'));
    const { migrateWallpapers } = await import('./uploads');
    const config = saved('config.json');
    expect(migrateWallpapers(config)).toBe(true);
    expect(config.settings.backgroundImage).toBe('/api/wallpapers/bg_sea.png');
    // A large logo is only taken for a wallpaper the first time: here someone may have just imported it.
    expect(list('logos')).toContain('forgotten.png');
    const before = JSON.stringify(config);
    expect(migrateWallpapers(config)).toBe(false);
    expect(JSON.stringify(config)).toBe(before);
  });

  it('keeps everything where it was when the folder cannot be made', async () => {
    oldInstallation();
    fs.writeFileSync(at('wallpapers'), 'a file in the way');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { migrateWallpapers, uploadFile } = await import('./uploads');
    const config = saved('config.json');
    migrateWallpapers(config);
    expect(config.settings.backgroundImage).toBe('/api/logos/bg_sea.png');
    expect(uploadFile('wallpapers', 'bg_sea.png')).toBe(at('logos', 'bg_sea.png'));
  });
});

describe('unused logos', () => {
  const request = (method: string, body?: unknown) => new NextRequest('http://nasdash.example.com/api/logos', { method, ...(body ? { body: JSON.stringify(body) } : {}) });

  it('knows a logo used by a page as well as by a service', async () => {
    oldInstallation();
    (await import('./config')).readConfig();
    const { GET } = await import('../app/api/logos/route');
    const { files } = await (await GET(request('GET'))).json() as { files: { name: string; used: boolean }[] };
    expect(Object.fromEntries(files.map(file => [file.name, file.used]))).toEqual({ 'banner.png': true, 'jellyfin.png': true, 'old.png': false, 'page.png': true });
  });

  it('deletes the unused ones only, whatever is asked', async () => {
    oldInstallation();
    (await import('./config')).readConfig();
    const { DELETE } = await import('../app/api/logos/route');
    const answer = await DELETE(request('DELETE', { names: ['old.png', 'page.png', 'jellyfin.png', '../config.json'] }));
    expect(await answer.json()).toEqual({ deleted: ['old.png'] });
    expect(list('logos')).toEqual(['banner.png', 'jellyfin.png', 'page.png']);
    expect((await DELETE(request('DELETE', { names: 'old.png' }))).status).toBe(400);
    auth.admin = false;
    expect((await DELETE(request('DELETE', { names: ['page.png'] }))).status).toBe(401);
  });
});

describe('wallpaper previews', () => {
  it('serves the small version once it was drawn, and deletes it with the wallpaper', async () => {
    oldInstallation();
    (await import('./config')).readConfig();
    const { PUT, DELETE } = await import('../app/api/wallpapers/[filename]/route');
    const params = { params: Promise.resolve({ filename: 'bg_sea.png' }) };
    const put = (body: Uint8Array<ArrayBuffer>) => PUT(new NextRequest('http://nasdash.example.com/api/wallpapers/bg_sea.png', { method: 'PUT', body }), params);
    expect((await put(new Uint8Array([1, 2, 3, 4]))).status).toBe(400);
    expect((await put(new Uint8Array(400 * 1024))).status).toBe(413);
    expect((await put(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).status).toBe(200);
    expect(list('wallpapers/previews')).toEqual(['bg_sea.png.jpg']);
    expect((await DELETE(new NextRequest('http://nasdash.example.com/api/wallpapers/bg_sea.png', { method: 'DELETE' }), params)).status).toBe(200);
    expect(list('wallpapers/previews')).toEqual([]);
  });
});
