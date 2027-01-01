import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { clearInterruptedWrites, recoverInterruptedWrite, writeFileTransaction } from './fileTransaction';
const directories: string[] = [];
afterEach(() => { vi.restoreAllMocks(); directories.forEach(dir => fs.rmSync(dir, { recursive: true, force: true })); });
function fixture() { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nasdash-transaction-')); directories.push(dir); return [path.join(dir, 'config.json'), path.join(dir, 'services.json')]; }
describe('multi-file configuration writes', () => {
  it('does not replace config when another target is a directory', () => {
    const [config, services] = fixture(); fs.writeFileSync(config, 'original'); fs.mkdirSync(services);
    expect(() => writeFileTransaction([[config, 'new'], [services, 'new']])).toThrow();
    expect(fs.readFileSync(config, 'utf8')).toBe('original');
    expect(fs.readdirSync(path.dirname(config)).sort()).toEqual(['config.json', 'services.json']);
  });
  it('rolls back already committed files when a later rename fails', () => {
    const [config, services] = fixture(); fs.writeFileSync(config, 'original-config'); fs.writeFileSync(services, 'original-services');
    const rename = fs.renameSync;
    vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => { if (String(from).endsWith('.tmp') && to === services) throw new Error('Injected failure'); rename(from, to); });
    expect(() => writeFileTransaction([[config, 'new'], [services, 'new']])).toThrow('Injected failure');
    expect(fs.readFileSync(config, 'utf8')).toBe('original-config'); expect(fs.readFileSync(services, 'utf8')).toBe('original-services');
  });

  it('works where the file system has no links, and leaves nothing behind', () => {
    const [config, services] = fixture(); fs.writeFileSync(config, 'original');
    vi.spyOn(fs, 'linkSync').mockImplementation(() => { throw new Error('EPERM'); });
    writeFileTransaction([[config, 'new'], [services, 'new']]);
    expect([config, services].map(file => fs.readFileSync(file, 'utf8'))).toEqual(['new', 'new']);
    expect(fs.readdirSync(path.dirname(config)).sort()).toEqual(['config.json', 'services.json']);
  });
});

/** A real process, really killed after its nth change on the disk. */
function killedAfter(step: number, files: string[]) {
  const script = `import fs from 'node:fs';
    let left = ${step};
    for (const name of ['openSync', 'linkSync', 'renameSync', 'unlinkSync', 'rmSync']) { const real = fs[name]; fs[name] = (...args) => { const result = real(...args); if (--left === 0) process.kill(process.pid, 'SIGKILL'); return result; }; }
    const { writeFileTransaction } = await import(${JSON.stringify(new URL('./fileTransaction.ts', import.meta.url).href)});
    writeFileTransaction(${JSON.stringify(files)}.map(file => [file, '{"is":"new"}']));`;
  const { signal, status, stderr } = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', script], { encoding: 'utf8' });
  if (signal !== 'SIGKILL' && status !== 0) throw new Error(stderr);
  return signal === 'SIGKILL';
}
describe('a process killed while it saves', () => {
  it('leaves every file in place, whole, at whatever moment it happens', () => {
    let step = 0, killed = true;
    while (killed) {
      const files = fixture();
      files.forEach(file => fs.writeFileSync(file, '{"is":"old"}'));
      killed = killedAfter(++step, files);
      for (const file of files) {
        expect(['{"is":"old"}', '{"is":"new"}'], `${path.basename(file)} after step ${step}`).toContain(fs.readFileSync(file, 'utf8'));
        expect(recoverInterruptedWrite(file)).toBeNull();
        expect(clearInterruptedWrites(file, Date.now() + 1000)).toEqual([]);
      }
      expect(fs.readdirSync(path.dirname(files[0])).sort()).toEqual(['config.json', 'services.json']);
    }
    // Two files written, kept aside and put in place: fewer steps would mean the kill missed them.
    expect(step).toBeGreaterThan(6);
  }, 30_000);
});

describe('what an interrupted save of an older version left', () => {
  const ID = '.1.6f6c8a52-1111-4222-8333-944445555666';
  it('comes back from the file that was in place, or from the new one when that is all there is', () => {
    const [config, services] = fixture();
    fs.writeFileSync(`${config}${ID}.rollback`, '{"is":"old"}'); fs.writeFileSync(`${config}${ID}.tmp`, '{"is":"new"}');
    fs.writeFileSync(`${services}${ID}.rollback`, '{"half'); fs.writeFileSync(`${services}${ID}.tmp`, '["new"]');
    expect(recoverInterruptedWrite(config)).toBe(`config.json${ID}.rollback`);
    expect(recoverInterruptedWrite(services)).toBe(`services.json${ID}.tmp`);
    expect([config, services].map(file => fs.readFileSync(file, 'utf8'))).toEqual(['{"is":"old"}', '["new"]']);
  });
  it('is never used over a file that is there, nor an old copy removed', () => {
    const [config] = fixture();
    fs.writeFileSync(config, '{"is":"current"}'); fs.writeFileSync(`${config}${ID}.rollback`, '{"is":"old"}'); fs.writeFileSync(`${config}${ID}.tmp`, '{}');
    expect(recoverInterruptedWrite(config)).toBeNull();
    expect(clearInterruptedWrites(config, Date.now() + 1000)).toEqual([`config.json${ID}.rollback`]);
    expect(fs.readdirSync(path.dirname(config)).sort()).toEqual(['config.json', `config.json${ID}.rollback`]);
  });
  it('is not mistaken for a file of another name, nor for a save under way', () => {
    const [config] = fixture();
    fs.writeFileSync(`${config}.corrupt-2026-12-01T00-00-00-000Z`, '{"is":"damaged"}'); fs.writeFileSync(path.join(path.dirname(config), 'config.example.json'), '{}');
    expect(recoverInterruptedWrite(config)).toBeNull();
    fs.writeFileSync(config, '{}'); fs.writeFileSync(`${config}${ID}.tmp`, '{}');
    clearInterruptedWrites(config, 0);
    expect(fs.existsSync(`${config}${ID}.tmp`)).toBe(true);
  });
});
