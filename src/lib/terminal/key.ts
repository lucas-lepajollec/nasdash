import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { utils } from 'ssh2';
import { getDataPath } from '@/lib/dataDirectory';
import { decrypt, encrypt } from '@/lib/crypto';

/**
 * NasDash's own SSH key, used by the terminal widget to sign in to machines.
 * Created on first use; the private half is stored encrypted (like saved
 * credentials) in the data directory, so backups carry it and a restore keeps
 * the machines' access. Its public half is what goes in `authorized_keys`.
 */
export interface TerminalKey {
  privateKey: string;
  /** One `authorized_keys` line: `ssh-ed25519 AAAA… nasdash`. */
  publicKey: string;
}

const COMMENT = 'nasdash';
let cached: { file: string; key: TerminalKey } | null = null;

function keyFile(): string {
  return getDataPath('terminal-key.json');
}

function store(file: string, key: TerminalKey): void {
  fs.mkdirSync(path.dirname(/* turbopackIgnore: true */ file), { recursive: true });
  const temporary = `${file}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(/* turbopackIgnore: true */ temporary, JSON.stringify({ publicKey: key.publicKey, privateKey: encrypt(key.privateKey) }), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(/* turbopackIgnore: true */ temporary, /* turbopackIgnore: true */ file);
  } catch (error) {
    try { fs.rmSync(/* turbopackIgnore: true */ temporary, { force: true }); } catch { /* ignore */ }
    throw error;
  }
}

function read(file: string): TerminalKey | null {
  if (!fs.existsSync(/* turbopackIgnore: true */ file)) return null;
  try {
    const stored = JSON.parse(fs.readFileSync(/* turbopackIgnore: true */ file, 'utf8')) as { publicKey?: unknown; privateKey?: unknown };
    if (typeof stored.publicKey !== 'string' || typeof stored.privateKey !== 'string' || !stored.privateKey.startsWith('enc:')) throw new Error('unexpected content');
    const privateKey = decrypt(stored.privateKey);
    if (!privateKey.includes('PRIVATE KEY')) throw new Error('not decrypted');
    return { publicKey: stored.publicKey.trim(), privateKey };
  } catch {
    // Unreadable (another encryption key, damaged file): it is set aside, not
    // overwritten, and a new key replaces it; machines need its public half again.
    const aside = `${file}.unreadable-${Date.now()}`;
    try { fs.renameSync(/* turbopackIgnore: true */ file, /* turbopackIgnore: true */ aside); } catch { /* ignore */ }
    console.warn(`[terminal] The stored SSH key could not be read (kept as ${path.basename(aside)}); a new one is created.`);
    return null;
  }
}

export function terminalKey(): TerminalKey {
  const file = keyFile();
  if (cached?.file === file) return cached.key;
  let key = read(file);
  if (!key) {
    const pair = utils.generateKeyPairSync('ed25519', { comment: COMMENT });
    key = { privateKey: pair.private, publicKey: pair.public.trim() };
    store(file, key);
  }
  cached = { file, key };
  return key;
}

/** Forgets the key read in memory (tests, data directory switches). */
export function resetTerminalKeyCache(): void {
  cached = null;
}
