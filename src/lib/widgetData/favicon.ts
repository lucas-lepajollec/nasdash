import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { getDataDirectory } from '@/lib/dataDirectory';
import { TtlCache } from './cache';
import { decodeEntities } from './rss';
import { fetchBytes, fetchJson, httpUrl } from './outbound';

export interface Favicon { bytes: Uint8Array; contentType: string; ext: string }
/** Types servers give to icons they do not know (`.ico`, `.webp`, `.svg` files served as plain data). */
const VAGUE = ['', 'application/octet-stream', 'binary/octet-stream', 'application/ico', 'text/plain', 'text/xml', 'application/xml'];
const MAX_ICON = 1024 * 1024;
/** What the bytes are, whatever the server says, as long as it does not say "a page". */
export function sniffIcon(bytes: Uint8Array, contentType: string): Favicon | undefined {
  if (bytes.length > MAX_ICON || !(contentType.startsWith('image/') || VAGUE.includes(contentType))) return undefined;
  const starts = (...values: number[]) => values.every((v, i) => bytes[i] === v);
  const ascii = (start: number, end: number) => new TextDecoder().decode(bytes.slice(start, end));
  let ext: string | undefined, type: string | undefined;
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) { ext = 'png'; type = 'image/png'; }
  else if (starts(0, 0, 1, 0) && bytes.length >= 6) { ext = 'ico'; type = 'image/x-icon'; }
  else if (starts(255, 216, 255)) { ext = 'jpg'; type = 'image/jpeg'; }
  else if (/^GIF8[79]a$/.test(ascii(0, 6))) { ext = 'gif'; type = 'image/gif'; }
  else if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') { ext = 'webp'; type = 'image/webp'; }
  else {
    // The usual SVG doctype (drawing programs write it) says nothing and loads nothing: read without it.
    const svg = new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/^\uFEFF/, '').trim().replace(/<!DOCTYPE\s+svg(?:\s+PUBLIC\s+"[^"<>]*"\s+"[^"<>]*")?\s*>/i, '');
    // Entities/DTDs are unnecessary for icons and can hide external references.
    if (!/^<svg(?:\s|\/?>)/i.test(svgBody(svg)) || /<!DOCTYPE|<!ENTITY|<\s*(?:[\w.-]+:)?(?:script|foreignObject|iframe|object|embed)\b|\bon[\w:-]+\s*=/i.test(svg)) return undefined;
    // Pictures inside the file itself are fine; anything elsewhere is not.
    if (/\b(?:[\w.-]+:)?href\s*=\s*(?!["'](?:#|data:image\/(?:png|jpeg|webp|gif);))["'][^"']*["']/i.test(svg) || /\b(?:[\w.-]+:)?href\s*=\s*[^\s"'>]/i.test(svg)) return undefined;
    if (/@import|url\s*\(\s*(?!["']?#)/i.test(svg)) return undefined;
    ext = 'svg'; type = 'image/svg+xml';
  }
  return { bytes, ext, contentType: type! };
}
/** The SVG after an optional XML declaration and leading comments (a linear scan, no backtracking). */
function svgBody(text: string): string {
  let rest = text;
  if (/^<\?xml/i.test(rest)) {
    const end = rest.indexOf('?>');
    if (end < 0) return '';
    rest = rest.slice(end + 2).trimStart();
  }
  while (rest.startsWith('<!--')) {
    const end = rest.indexOf('-->', 4);
    if (end < 0) return '';
    rest = rest.slice(end + 3).trimStart();
  }
  return rest;
}

/** HTML without its comments; an unclosed comment hides the rest, as browsers do. */
export function withoutComments(html: string): string {
  let out = '';
  let from = 0;
  for (;;) {
    const start = html.indexOf('<!--', from);
    if (start < 0) return out + html.slice(from);
    out += html.slice(from, start);
    const end = html.indexOf('-->', start + 4);
    if (end < 0) return out;
    from = end + 3;
  }
}

function attributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) attrs[match[1].toLowerCase()] = decodeEntities(match[2] ?? match[3] ?? match[4]);
  return attrs;
}
/** An icon written in the page itself (`data:image/…`), as many small applications do. */
export function inlineIcon(value: string): Favicon | undefined {
  const match = /^data:(image\/[\w.+-]+)((?:;[\w=-]+)*),([\s\S]*)$/i.exec(value.trim());
  if (!match || value.length > MAX_ICON) return undefined;
  try {
    const bytes = /;base64/i.test(match[2]) ? new Uint8Array(Buffer.from(match[3], 'base64')) : new TextEncoder().encode(decodeURIComponent(match[3]));
    return sniffIcon(bytes, match[1].toLowerCase());
  } catch { return undefined; }
}

export function iconLinks(html: string, pageUrl: string): { icons: string[]; manifest?: string; sharp: number } {
  const candidates: { url: string; score: number }[] = [];
  let manifest: string | undefined;
  const baseTag = /<base\b[^>]*>/i.exec(html);
  let base = pageUrl;
  try { if (baseTag) base = httpUrl(attributes(baseTag[0]).href, pageUrl).href; } catch { /* invalid base */ }
  for (const match of withoutComments(html).matchAll(/<link\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const attrs = attributes(match[0]), rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
    if (!attrs.href) continue;
    try {
      const inline = /^data:/i.test(attrs.href);
      const url = inline ? attrs.href : httpUrl(attrs.href, base).href;
      if (rel.includes('manifest')) { if (!inline) manifest ??= url; continue; }
      if (!rel.includes('icon') && !rel.includes('apple-touch-icon')) continue;
      const sizes = [...(attrs.sizes ?? '').matchAll(/(\d+)x(\d+)/gi)].map(m => Math.min(Number(m[1]), Number(m[2])));
      const svg = attrs.type === 'image/svg+xml' || /\.svg(?:[?#]|$)|^data:image\/svg/i.test(url);
      // Apple touch icons are 180 px when their size is not given; plain icons, 16.
      const size = Math.max(0, ...sizes) || (rel.includes('apple-touch-icon') ? 180 : 16);
      candidates.push({ url, score: iconScore(size, svg) });
    } catch { /* Ignore unsafe protocols/userinfo. */ }
  }
  candidates.sort((a, b) => b.score - a.score);
  // How many of the first icons are sharp (vector, or 64 px and more).
  return { icons: candidates.map(c => c.url), manifest, sharp: candidates.filter(c => c.score >= 64).length };
}
/**
 * Sharp first: vector, then the smallest raster of at least 64 px (shown at
 * up to 32 px on high-density screens), then larger ones, then small ones.
 */
function iconScore(size: number, svg: boolean): number {
  if (svg) return 100000;
  if (size >= 64) return 50000 - Math.min(size, 1024);
  return size;
}
/** Bumped when the choice of icon improves: icons found by an older version are looked for again. */
const INDEX_VERSION = 3;
interface Index { fetchedAt: number; ext?: string; contentType?: string; version?: number }
const cachedIcons = new TtlCache<Favicon | null>(60000, 200);
const DAY = 86400000;
/** The dashboard-icons collection, where most self-hosted applications have their logo. */
const COLLECTION = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/';
/** Its list of files, read once a day: names are looked up here, so those of private sites are sent nowhere. */
const collectionFiles = new TtlCache<{ svg: Set<string>; png: Set<string> }>(DAY, 1, 30 * DAY);
async function collectionIcons(names: string[]): Promise<string[]> {
  if (!names.length) return [];
  try {
    const files = await collectionFiles.get('list', async () => {
      const list = await fetchJson(`${COLLECTION}tree.json`, 4 * 1024 * 1024) as { svg?: unknown; png?: unknown };
      const set = (value: unknown) => new Set(Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : []);
      return { svg: set(list.svg), png: set(list.png) };
    });
    return names.flatMap(name => files.svg.has(`${name}.svg`) ? [`${COLLECTION}svg/${name}.svg`] : files.png.has(`${name}.png`) ? [`${COLLECTION}png/${name}.png`] : []);
  } catch { return []; }
}
/** Names whose logo is filed under another one. */
const ALIASES: Record<string, string> = { pihole: 'pi-hole', adguard: 'adguard-home', adguardhome: 'adguard-home', homeassistant: 'home-assistant', npm: 'nginx-proxy-manager', qbit: 'qbittorrent', torrent: 'qbittorrent', pve: 'proxmox', paperless: 'paperless-ngx', uptime: 'uptime-kuma', kuma: 'uptime-kuma', wg: 'wireguard', wgeasy: 'wireguard', 'wg-easy': 'wireguard', audiobooks: 'audiobookshelf', abs: 'audiobookshelf', filebrowser: 'filebrowser', vault: 'vaultwarden', request: 'jellyseerr', requests: 'jellyseerr' };
/**
 * Names to look for in the collection: the link's title, then the first label of its
 * address (`jellyfin.example.com`). Only for links that have no icon of their own.
 */
export function collectionNames(url: string, title?: string): string[] {
  const slug = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  let label = '';
  try { const host = new URL(url).hostname; label = /^[\d.]+$|:/.test(host) ? '' : host.replace(/^www\./, '').split('.')[0]; } catch { /* No address. */ }
  return [...new Set([slug(title ?? ''), slug(label)].flatMap(name => ALIASES[name] ? [ALIASES[name]] : name ? [name] : []))].filter(name => name.length > 1 && name.length <= 60);
}

/**
 * The icon of a saved link: what its page declares, its web app manifest, the usual
 * addresses, then the logo of the application it is named after. An address under a
 * path is read first at that path (several applications behind one name).
 */
export async function loadFavicon(value: string, title?: string): Promise<Favicon | null> {
  const address = httpUrl(value);
  const origin = address.origin;
  const own = address.pathname !== '/' ? `${origin}${address.pathname}` : undefined;
  const names = collectionNames(value, title);
  const directory = path.join(getDataDirectory(), 'favicons');
  const key = createHash('sha256').update(own ? [origin, address.pathname, names.join()].join('\n') : [origin, names.join()].join('\n')).digest('hex');
  return cachedIcons.get(`${directory}:${key}`, async () => {
    const indexPath = path.join(directory, `${key}.json`);
    try {
      const index = JSON.parse(await readFile(indexPath, 'utf8')) as Index;
      if (index.version === INDEX_VERSION && Number.isFinite(index.fetchedAt) && Date.now() - index.fetchedAt < (index.ext ? 30 * DAY : DAY)) {
        if (!index.ext) return null;
        if (/^(png|ico|jpg|webp|gif|svg)$/.test(index.ext)) {
          const bytes = await readFile(path.join(directory, `${key}.${index.ext}`));
          const icon = sniffIcon(bytes, index.contentType ?? '');
          if (icon) return icon;
        }
      }
    } catch { /* First fetch or damaged index: refresh. */ }
    const tryIcons = async (urls: string[]) => {
      for (const url of [...new Set(urls)].slice(0, 8)) {
        try {
          const icon = /^data:/i.test(url) ? inlineIcon(url) : await fetchBytes(url, MAX_ICON, 3).then(result => sniffIcon(result.bytes, result.contentType));
          if (icon) return icon;
        } catch { /* Try next candidate. */ }
      }
      return null;
    };
    const manifestIcons = async (manifestUrl: string | undefined) => {
      if (!manifestUrl) return [];
      try {
        const manifest = await fetchJson(manifestUrl, 512 * 1024) as { icons?: { src?: string; sizes?: string; type?: string }[] };
        if (!Array.isArray(manifest.icons)) return [];
        const html = manifest.icons.slice(0, 30).map(icon => {
          // Reuse HTML ranking without interpolating untrusted markup.
          const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
          return typeof icon.src === 'string' ? `<link rel="icon" href="${escape(icon.src)}" sizes="${escape(icon.sizes ?? '')}" type="${escape(icon.type ?? '')}">` : '';
        }).join('');
        return iconLinks(html, manifestUrl).icons;
      } catch { return []; /* Missing/malformed manifest. */ }
    };
    /** A page's icons. Sent to another site (a sign-in portal), they are that site's: kept for last. */
    const read = async (url: string) => {
      try {
        // The icons are in the page's head: its first 512 KiB are enough, even for a heavy page.
        const page = await fetchBytes(url, 512 * 1024, 5, true);
        if (!['text/html', 'application/xhtml+xml'].includes(page.contentType)) return undefined;
        const host = (text: string) => new URL(text).hostname.replace(/^www\./, '');
        return { ...iconLinks(new TextDecoder().decode(page.bytes), page.url), elsewhere: host(page.url) !== host(origin) };
      } catch { return undefined; /* The page may require login; the usual addresses may not. */ }
    };
    // Small page icons (16–48 px) only when nothing sharper exists.
    const small: string[] = [], portal: string[] = [];
    const fromPage = async (url: string) => {
      const links = await read(url);
      if (!links) return null;
      if (links.elsewhere) { portal.push(...links.icons); return null; }
      small.push(...links.icons.slice(links.sharp));
      return await tryIcons(links.icons.slice(0, links.sharp)) ?? await tryIcons(await manifestIcons(links.manifest));
    };
    const found = (own ? await fromPage(own) : null)
      ?? await fromPage(`${origin}/`)
      ?? await tryIcons([`${origin}/apple-touch-icon.png`])
      ?? await tryIcons([...small, `${origin}/favicon.ico`, `${origin}/favicon.svg`, `${origin}/favicon.png`])
      ?? await tryIcons(await collectionIcons(names))
      ?? await tryIcons(portal);
    await mkdir(directory, { recursive: true });
    const atomicWrite = async (file: string, data: string | Uint8Array) => {
      const temp = `${file}.${randomUUID()}.tmp`;
      try { await writeFile(temp, data, { mode: 0o600 }); await rename(temp, file); }
      finally { await unlink(temp).catch(() => {}); }
    };
    if (found) await atomicWrite(path.join(directory, `${key}.${found.ext}`), found.bytes);
    await atomicWrite(indexPath, JSON.stringify({ fetchedAt: Date.now(), version: INDEX_VERSION, ...(found ? { ext: found.ext, contentType: found.contentType } : {}) } satisfies Index));
    return found;
  });
}
