import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let directory: string;
const file = (name: string) => path.join(directory, name);
const write = (name: string, value: unknown) => fs.writeFileSync(file(name), typeof value === 'string' ? value : JSON.stringify(value));
const read = (name: string) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
const baseConfig = (extra: object = {}) => ({ version: 1, settings: { title: 'Lab', panels: {}, securityMode: 'private' }, devices: [], ...extra });

/** What a restart forgets: modules and the caches kept on `globalThis`. */
function restart() {
  vi.resetModules();
  for (const key of Object.keys(globalThis)) if (/^__(cached|nasdashUnreadable)/.test(key)) delete (globalThis as Record<string, unknown>)[key];
}
const load = () => import('./config');

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-safety-'));
  vi.stubEnv('NASDASH_DATA_DIR', directory);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  restart();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  restart();
  fs.rmSync(directory, { recursive: true, force: true });
});

describe('damaged data files', () => {
  it.each([
    ['services.json', '[{"id":"media","title":"Me', []],
    ['services.json', '{}', []],
    ['topology.json', '{"nodes":[{"id"', { nodes: [], groups: [], connections: [] }],
    ['calendar.json', '', []],
  ])('keeps a copy of %s (%s) before anything is written', async (name, content, empty) => {
    write('config.json', baseConfig());
    write(name, content);
    const { readConfig, writeConfig } = await load();
    const config = readConfig();
    config.settings.title = 'Renamed';
    expect(writeConfig(config)).toBe(true);
    const copies = fs.readdirSync(directory).filter(entry => entry.startsWith(`${name}.corrupt-`));
    expect(copies).toHaveLength(1);
    expect(fs.readFileSync(file(copies[0]), 'utf8')).toBe(content);
    expect(read(name)).toEqual(empty);
    // The copy is made once, not at every read.
    restart();
    (await load()).readConfig();
    expect(fs.readdirSync(directory).filter(entry => entry.startsWith(`${name}.corrupt-`))).toHaveLength(1);
  });

  it('refuses to save over a file it can neither read nor copy', async () => {
    write('config.json', baseConfig());
    write('services.json', 'broken');
    vi.spyOn(fs, 'copyFileSync').mockImplementation(() => { throw new Error('EACCES'); });
    const { readConfig, writeConfig, writeServices } = await load();
    const config = readConfig();
    expect(config.categories).toEqual([]);
    expect(writeConfig(config)).toBe(false);
    expect(writeServices([])).toBe(false);
    expect(fs.readFileSync(file('services.json'), 'utf8')).toBe('broken');
  });
});

describe('secrets of a changed encryption key', () => {
  const secrets = {
    integrations: [{ id: 's', type: 'sonarr', name: 'Sonarr', settings: { url: 'http://sonarr.invalid' }, secrets: { apiKey: 'sonarr-key' } }],
    dockerHosts: [{ id: 'd', name: 'Relay', icon: '🐳', type: 'portainer', url: 'http://relay.invalid', target: '1', token: 'relay-token' }],
  };
  const useKey = (key: string) => { vi.stubEnv('NASDASH_JWT_SECRET', key); restart(); return load(); };

  it('are kept through a save and read again with the previous key', async () => {
    write('config.json', baseConfig(secrets));
    const first = await useKey('first-key');
    first.writeConfig(first.readConfig());

    const second = await useKey('second-key');
    const config = second.readConfig();
    expect(config.integrations?.[0].secrets?.apiKey).toBe('');
    config.settings.title = 'Renamed';
    expect(second.writeConfig(config)).toBe(true);
    expect(second.readConfig().settings.title).toBe('Renamed');

    const back = (await useKey('first-key')).readConfig();
    expect(back.settings.title).toBe('Renamed');
    expect(back.integrations?.[0].secrets?.apiKey).toBe('sonarr-key');
    expect(back.dockerHosts?.[0].token).toBe('relay-token');
  });

  it('give way to a secret typed again, and never follow a connection to another address', async () => {
    write('config.json', baseConfig(secrets));
    const first = await useKey('first-key');
    first.writeConfig(first.readConfig());

    const second = await useKey('second-key');
    const config = second.readConfig();
    config.integrations![0].secrets!.apiKey = 'typed-again';
    config.dockerHosts![0].url = 'http://elsewhere.invalid';
    second.writeConfig(config);
    const saved = second.readConfig();
    expect(saved.integrations?.[0].secrets?.apiKey).toBe('typed-again');
    expect(read('config.json').dockerHosts[0].token).toBe('');
  });
});

it('derives the encryption key once, however many secrets are saved', async () => {
  const crypto = (await import('crypto')).default;
  const derive = vi.spyOn(crypto, 'scryptSync');
  write('config.json', baseConfig({ integrations: Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, type: 'sonarr', name: 's', settings: {}, secrets: { apiKey: `k${i}` } })) }));
  const { readConfig, writeConfig } = await load();
  writeConfig(readConfig());
  expect(readConfig().integrations?.[19].secrets?.apiKey).toBe('k19');
  expect(derive).toHaveBeenCalledTimes(1);
});
