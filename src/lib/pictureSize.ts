import fs from 'node:fs';

/** Width and height of a PNG, JPEG or WebP file, read from its first bytes; null for anything else. */
export function pictureSize(file: string): { width: number; height: number } | null {
  const bytes = Buffer.alloc(256 * 1024);
  let length = 0;
  const handle = fs.openSync(file, 'r');
  try { length = fs.readSync(handle, bytes, 0, bytes.length, 0); } finally { fs.closeSync(handle); }
  return sizeOf(bytes.subarray(0, length));
}

function sizeOf(data: Buffer): { width: number; height: number } | null {
  if (data.length < 30) return null;
  if (data.readUInt32BE(0) === 0x89504e47) return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') {
    const kind = data.toString('latin1', 12, 16);
    if (kind === 'VP8X') return { width: data.readUIntLE(24, 3) + 1, height: data.readUIntLE(27, 3) + 1 };
    if (kind === 'VP8L') { const bits = data.readUInt32LE(21); return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }; }
    return kind === 'VP8 ' ? { width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff } : null;
  }
  if (data.readUInt16BE(0) !== 0xffd8) return null;
  // JPEG: segment after segment, up to the one that starts the frame.
  for (let at = 2; at + 9 < data.length && data[at] === 0xff;) {
    const marker = data[at + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: data.readUInt16BE(at + 7), height: data.readUInt16BE(at + 5) };
    at += 2 + data.readUInt16BE(at + 2);
  }
  return null;
}
