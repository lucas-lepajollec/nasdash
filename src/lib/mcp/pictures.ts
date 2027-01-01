import crypto from 'node:crypto';

/**
 * Pictures an assistant sends to have one chosen (`ask_person`). Kept in memory
 * for a day, shown to administrators only, and named by an id: the dashboard
 * never fetches an address an AI wrote.
 */
export const PICTURE_BYTES = 4 * 1024 * 1024;
const EACH = 12, ALL = 40 * 1024 * 1024, LIVES_MS = 86_400_000;
interface Picture { bytes: Buffer; type: string; access: string; at: number }
const memory = globalThis as typeof globalThis & { __nasdashMcpPictures?: Map<string, Picture> };
const kept = (memory.__nasdashMcpPictures ??= new Map());

/** What the bytes are, whatever was said of them; nothing else than these three is shown. */
function typeOf(bytes: Buffer): string | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : undefined;
}
/** Its id, or nothing when it is not a picture. The oldest make room. */
export function keepPicture(access: string, bytes: Buffer, now = Date.now()): string | null {
  const type = typeOf(bytes);
  if (!type || bytes.length > PICTURE_BYTES) return null;
  for (const [id, picture] of kept) if (picture.at + LIVES_MS < now) kept.delete(id);
  const mine = [...kept].filter(([, picture]) => picture.access === access);
  for (const [id] of mine.slice(0, Math.max(0, mine.length + 1 - EACH))) kept.delete(id);
  let size = [...kept.values()].reduce((sum, picture) => sum + picture.bytes.length, bytes.length);
  for (const [id, picture] of kept) { if (size <= ALL) break; kept.delete(id); size -= picture.bytes.length; }
  const id = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  kept.set(id, { bytes, type, access, at: now });
  return id;
}
export const pictureOf = (id: string): Pick<Picture, 'bytes' | 'type'> | undefined => kept.get(id);
export const ownsPicture = (access: string, id: string) => kept.get(id)?.access === access;
