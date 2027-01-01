import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

/** Writes a new file and waits for the disk: renamed over the old one, it is never found half written after a power cut. */
export function writeNewFile(file: string, data: string | Buffer, mode?: number): void {
  const descriptor = fs.openSync(file, 'wx', mode);
  try {
    fs.writeFileSync(descriptor, data);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

/** The name of an unfinished write beside its file: `config.json.<process>.<id>.tmp`, or `.previous` for what it replaces. */
const LEFTOVER = /\.\d+\.[0-9a-f.-]+\.(tmp|previous|rollback)$/;

/** A second name for the same bytes, or a copy where the file system has no links. */
function keepAside(target: string, aside: string): void {
  try { fs.linkSync(target, aside); }
  catch { fs.copyFileSync(target, aside, fs.constants.COPYFILE_EXCL); }
}

/**
 * Stage every file before changing any target; restore original bytes if a
 * commit fails. Each new file takes the place of the old one in one step: a
 * process killed at any moment leaves every target there, old or new.
 */
export function writeFileTransaction(entries: ReadonlyArray<readonly [string, string]>): void {
  const suffix = `.${process.pid}.${crypto.randomUUID()}`;
  const staged: { target: string; temporary: string; previous: string; hadOriginal: boolean; committed: boolean }[] = [];
  let kept = false;
  try {
    for (const [target, data] of entries) {
      const hadOriginal = fs.existsSync(target);
      if (hadOriginal && !fs.lstatSync(target).isFile()) throw new Error('Configuration target must be a regular file');
      const item = { target, temporary: `${target}${suffix}.tmp`, previous: `${target}${suffix}.previous`, hadOriginal, committed: false };
      staged.push(item);
      const mode = hadOriginal ? fs.statSync(target).mode & 0o777 : 0o600;
      writeNewFile(item.temporary, data, mode);
      if (hadOriginal) keepAside(target, item.previous);
    }
    for (const item of staged) {
      fs.renameSync(item.temporary, item.target);
      item.committed = true;
    }
  } catch (error) {
    let rollbackError: unknown;
    for (const item of [...staged].reverse()) {
      if (!item.committed) continue;
      try {
        if (item.hadOriginal) fs.renameSync(item.previous, item.target);
        else fs.unlinkSync(item.target);
      } catch (failure) { rollbackError = failure; }
    }
    if (rollbackError) {
      kept = true;
      throw new AggregateError([error, rollbackError], 'Configuration rollback failed; the previous files are kept beside the new ones and require recovery');
    }
    throw error;
  } finally {
    for (const item of staged) {
      for (const file of kept ? [item.temporary] : [item.temporary, item.previous]) {
        try { fs.rmSync(file, { force: true }); }
        catch { console.warn(`[NASDASH] ${path.basename(file)} could not be removed.`); }
      }
    }
  }
}

function leftoversOf(target: string): { file: string; kind: string; at: number }[] {
  const directory = path.dirname(target), name = path.basename(target);
  let names: string[];
  try { names = fs.readdirSync(/* turbopackIgnore: true */ directory); } catch { return []; }
  return names.flatMap(entry => {
    const kind = entry.startsWith(`${name}.`) ? entry.slice(name.length).match(LEFTOVER)?.[1] : undefined;
    if (!kind) return [];
    const file = path.join(/* turbopackIgnore: true */ directory, entry);
    try { const stat = fs.lstatSync(file); return stat.isFile() ? [{ file, kind, at: stat.mtimeMs }] : []; } catch { return []; }
  }).sort((a, b) => b.at - a.at);
}

/**
 * Brings back a JSON file that an interrupted save left without its name:
 * versions before 0.5.2 moved the old file aside (`.rollback`) for an instant.
 * The version that was in place comes first, then the new one, which was
 * written whole before anything was moved. Says which file was used.
 */
export function recoverInterruptedWrite(target: string): string | null {
  if (fs.existsSync(target)) return null;
  const found = leftoversOf(target);
  for (const { file } of [...found.filter(item => item.kind !== 'tmp'), ...found.filter(item => item.kind === 'tmp')]) {
    try {
      const stored: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!stored || typeof stored !== 'object') continue;
      // Copied, then named: interrupted here, the next start finds the same files again.
      const temporary = `${target}.${process.pid}.${crypto.randomUUID()}.tmp`;
      writeNewFile(temporary, fs.readFileSync(file), fs.statSync(file).mode & 0o777);
      fs.renameSync(temporary, target);
      fs.rmSync(file, { force: true });
      return path.basename(file);
    } catch { /* Half written or unreadable: the next one. */ }
  }
  return null;
}

/**
 * Removes what an earlier process left behind once its file is there. A
 * `.rollback` of an older version may be the only copy of settings that were
 * replaced by default ones: it is never removed, its name is returned.
 */
export function clearInterruptedWrites(target: string, startedAt = Date.now() - process.uptime() * 1000): string[] {
  if (!fs.existsSync(target)) return [];
  const found = leftoversOf(target);
  for (const { file, kind, at } of found) {
    if (kind === 'rollback' || at >= startedAt) continue;
    try { fs.unlinkSync(file); } catch { /* It stays, harmless. */ }
  }
  return found.filter(item => item.kind === 'rollback').map(item => path.basename(item.file));
}
