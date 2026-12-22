import crypto from 'crypto';
import { getDataPath } from './dataDirectory';
import { readOrCreatePersistentSecret } from './persistentSecret';
import { isDemoMode } from './demoMode';

const KEY_FILE = getDataPath('encryption.key');
let demoEncryptionSecret: string | undefined;
/** The key derived last: scrypt is slow on purpose and blocks the server, once per secret is enough. */
let derived: { secret: string; key: Buffer } | null = null;

/**
 * Obtient ou génère une clé de chiffrement stable persistée sur le disque
 * (dans le volume monté /data) s'il n'y a pas de NASDASH_JWT_SECRET défini.
 */
function getEncryptionKey(): Buffer {
  let secret = process.env.NASDASH_JWT_SECRET?.trim();

  // The public showcase never persists credentials. When a deployment secret
  // is omitted, keep one process-local key for simulated configuration changes
  // instead of creating encryption.key alongside the bundled demo fixtures.
  if (!secret && isDemoMode()) {
    demoEncryptionSecret ||= crypto.randomBytes(32).toString('hex');
    secret = demoEncryptionSecret;
  }
  
  if (!secret) {
    try {
      secret = readOrCreatePersistentSecret(KEY_FILE);
    } catch (e) {
      console.error("⚠️ CRITICAL ERROR: Cannot read or write the persistent encryption key.", e);
      throw new Error(
        "Cannot access the persistent encryption key file (encryption.key) " +
        "and NASDASH_JWT_SECRET is not configured."
      );
    }
  }

  // Dérivation d'une clé de 32 octets (256 bits)
  if (derived?.secret !== secret) derived = { secret, key: crypto.scryptSync(secret, 'nasdash-salt-v1', 32) };
  return derived.key;
}

const ALGORITHM = 'aes-256-gcm';

const PREFIX = 'enc:aes256:';

/** True for a value `encrypt` produced. */
export const isEncrypted = (value: string): boolean => value.startsWith(PREFIX);

/**
 * Chiffre une chaîne de caractères en AES-256-GCM.
 */
export function encrypt(text: string): string {
  if (!text || isEncrypted(text)) return text;
  try {
    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    
    const tag = cipher.getAuthTag().toString('hex');
    
    // Format : enc:aes256:iv:tag:encrypted_text
    return `enc:aes256:${iv.toString('hex')}:${tag}:${encrypted}`;
  } catch (e) {
    console.error("Encryption failed:", e);
    // Ne jamais enregistrer silencieusement un secret en clair.
    throw e instanceof Error ? e : new Error('Cannot encrypt the sensitive value.');
  }
}

/**
 * Déchiffre une chaîne chiffrée en AES-256-GCM.
 */
export function decrypt(text: string): string {
  if (!text || !isEncrypted(text)) return text;
  try {
    const parts = text.split(':');
    if (parts.length !== 5) return text;
    
    const [, , ivHex, tagHex, encryptedText] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    if (iv.length !== 12 || tag.length !== 16 || !/^(?:[0-9a-f]{2})+$/i.test(encryptedText)) {
      return '';
    }
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch {
    // Another key, or a damaged value: the caller reports it and keeps the encrypted form.
    return ''; // Retourne vide pour masquer ou éviter l'affichage de valeurs corrompues
  }
}
