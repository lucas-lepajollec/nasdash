import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { safeWriteFileSync } from './config';

function withTemporaryDirectory(run: (directory: string) => void) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-persistence-'));
  try {
    run(directory);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

describe('atomic JSON persistence', () => {
  it('replaces an existing file without leaving a temporary file', () => {
    withTemporaryDirectory(directory => {
      const target = path.join(directory, 'config.json');
      fs.writeFileSync(target, 'old', 'utf8');

      safeWriteFileSync(target, 'new');

      expect(fs.readFileSync(target, 'utf8')).toBe('new');
      expect(fs.readdirSync(directory)).toEqual(['config.json']);
    });
  });

  it('cleans its temporary file when the final rename fails', () => {
    withTemporaryDirectory(directory => {
      const targetDirectory = path.join(directory, 'occupied');
      fs.mkdirSync(targetDirectory);

      expect(() => safeWriteFileSync(targetDirectory, 'data')).toThrow();
      expect(fs.readdirSync(directory)).toEqual(['occupied']);
    });
  });
});

describe('a start after an interrupted save', () => {
  it('finds the settings and the services again instead of starting over', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-interrupted-')), id = '.1.6f6c8a52-1111-4222-8333-944445555666';
    vi.stubEnv('NASDASH_DATA_DIR', directory);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const clean = globalThis as Record<string, unknown>;
    for (const name of ['Config', 'Services', 'Topology', 'Calendar']) delete clean[`__cached${name}`];
    try {
      fs.writeFileSync(path.join(directory, 'config.example.json'), JSON.stringify({ version: 1, settings: { title: 'Default', panels: {} }, devices: [] }));
      fs.writeFileSync(path.join(directory, `config.json${id}.rollback`), JSON.stringify({ version: 1, settings: { title: 'Mine', panels: {} }, devices: [] }));
      fs.writeFileSync(path.join(directory, `services.json${id}.rollback`), JSON.stringify([{ id: 'one', title: 'Media', services: [] }]));
      vi.resetModules();
      const { readConfig } = await import('./config'), config = readConfig();
      expect(config.settings.title).toBe('Mine');
      expect(config.categories.map(category => category.title)).toEqual(['Media']);
      expect(fs.readdirSync(directory).filter(name => name.includes(id))).toEqual([]);
    } finally {
      for (const name of ['Config', 'Services', 'Topology', 'Calendar']) delete clean[`__cached${name}`];
      vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules();
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
