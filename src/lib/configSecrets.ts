import { MASKED_SECRET } from '@/integrations/instances';
import { decrypt, encrypt, isEncrypted } from './crypto';
import type { DashboardConfig } from './types';

/**
 * The passwords, keys and tokens of a configuration: encrypted on disk,
 * readable in memory. One that cannot be decrypted (the encryption key
 * changed or was lost) is empty in memory, and its encrypted form is written
 * back unchanged: saving a setting never erases it, and it reads again once
 * the previous key is back.
 */
type SecretsConfig = Pick<DashboardConfig, 'integrations' | 'devices' | 'dockerHosts'>;

const store = globalThis as typeof globalThis & { __nasdashUnreadableSecrets?: Map<string, string> };
const unreadable = (store.__nasdashUnreadableSecrets ??= new Map());

/**
 * Calls `transform` for every secret with its place: what it belongs to and
 * the address it is for, so a kept secret never follows a connection that was
 * moved to another address.
 */
function mapSecrets(config: SecretsConfig, transform: (place: string, value: string) => string): void {
  for (const { id, type, settings, secrets } of config.integrations ?? []) {
    for (const [name, value] of Object.entries(secrets ?? {})) {
      secrets![name] = transform(JSON.stringify(['integration', id, type, name, settings?.url, settings?.ip, settings?.port]), value ?? '');
    }
  }
  for (const { id, api } of config.devices ?? []) {
    if (!api) continue;
    const token = transform(JSON.stringify(['device', id, api.type, api.url, api.ip, api.port]), api.token ?? '');
    if (token) api.token = token;
    else if (api.token !== undefined) api.token = '';
  }
  for (const host of config.dockerHosts ?? []) {
    const token = transform(JSON.stringify(['docker', host.id, host.type, host.url]), host.token ?? '');
    if (token) host.token = token;
    else if (host.token !== undefined) host.token = '';
  }
}

export function decryptConfigSecrets(config: SecretsConfig): void {
  const before = unreadable.size;
  mapSecrets(config, (place, value) => {
    const readable = decrypt(value);
    if (value && !readable && isEncrypted(value)) unreadable.set(place, value);
    else unreadable.delete(place);
    return readable;
  });
  if (unreadable.size > before) {
    console.error(`[NASDASH] ${unreadable.size} saved password(s) or key(s) cannot be decrypted: the encryption key changed (NASDASH_JWT_SECRET, or encryption.key in the data directory). They are kept as they are; restore the previous key and restart, or type them again in the settings.`);
  }
}

export function encryptConfigSecrets(config: SecretsConfig): void {
  mapSecrets(config, (place, value) => {
    if (value === MASKED_SECRET) return value;
    return value ? encrypt(value) : unreadable.get(place) ?? '';
  });
}
