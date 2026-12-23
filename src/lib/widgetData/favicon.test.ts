import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/dataDirectory', () => ({ getDataDirectory: vi.fn() }));
import { getDataDirectory } from '@/lib/dataDirectory';
import { collectionNames, iconLinks, inlineIcon, loadFavicon, sniffIcon, withoutComments } from './favicon';
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const svg = (text: string) => new TextEncoder().encode(text);
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
it('ranks SVG then large PNG and resolves base and manifest links', () => {
  const links = iconLinks(`<base href="/assets/"><link rel="shortcut icon" href="small.ico"><link rel="apple-touch-icon" href="small.png" sizes="32x32"><link rel="icon" href="big.png" sizes="128x128"><link rel="icon" href="vector.svg"><link rel="manifest" href="site.webmanifest"><link rel="icon" href="javascript:bad">`, 'https://example.com/');
  expect(links.icons).toEqual(['https://example.com/assets/vector.svg', 'https://example.com/assets/big.png', 'https://example.com/assets/small.png', 'https://example.com/assets/small.ico']);
  expect(links.manifest).toBe('https://example.com/assets/site.webmanifest');
});
it('sniffs supported formats, enforces type and size and rejects active/external SVG', () => {
  expect(sniffIcon(png, 'image/png')?.ext).toBe('png');
  expect(sniffIcon(new Uint8Array([0, 0, 1, 0, 1, 0]), 'image/vnd.microsoft.icon')?.ext).toBe('ico');
  expect(sniffIcon(new Uint8Array([255, 216, 255]), 'image/jpeg')?.ext).toBe('jpg');
  expect(sniffIcon(svg('GIF89a'), 'image/gif')?.ext).toBe('gif');
  expect(sniffIcon(svg('RIFFxxxxWEBP'), 'image/webp')?.ext).toBe('webp');
  expect(sniffIcon(png, 'text/html')).toBeUndefined();
  expect(sniffIcon(new Uint8Array(1024 * 1024 + 1), 'image/png')).toBeUndefined();
  expect(sniffIcon(svg('<svg xmlns="http://www.w3.org/2000/svg"><use href="#icon"/></svg>'), 'image/svg+xml')?.ext).toBe('svg');
  for (const text of ['<svg><script>alert(1)</script></svg>', '<svg onload="x"/>', '<svg><image href="https://example.com/x"/></svg>', '<svg><use xlink:href="//example.com/x"/></svg>', '<svg><style>@import "x"</style></svg>', '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///x">]><svg/>', '<svg><foreignObject/></svg>']) expect(sniffIcon(svg(text), 'image/svg+xml')).toBeUndefined();
});
it('stores a validated icon and a JSON index, uses disk cache and refreshes after 30 days', async () => {
  const directory = await mkdtemp('/tmp/nasdash-favicon-test-');
  vi.mocked(getDataDirectory).mockReturnValue(directory);
  vi.useFakeTimers(); vi.setSystemTime(2000000000);
  const fetch = vi.fn(async (url: URL) => url.pathname === '/' ? new Response('<link rel="icon" href="/icon.png">', { headers: { 'content-type': 'text/html' } }) : new Response(png, { headers: { 'content-type': 'image/png' } }));
  vi.stubGlobal('fetch', fetch);
  try {
    expect((await loadFavicon('https://example.com/some/path'))?.ext).toBe('png');
    const files = await readdir(path.join(directory, 'favicons'));
    const index = JSON.parse(await readFile(path.join(directory, 'favicons', files.find(f => f.endsWith('.json'))!), 'utf8'));
    expect(index).toMatchObject({ contentType: 'image/png', fetchedAt: 2000000000 });
    vi.advanceTimersByTime(61000);
    const calls = fetch.mock.calls.length;
    await loadFavicon('https://example.com/some/path'); expect(fetch).toHaveBeenCalledTimes(calls);
    vi.advanceTimersByTime(30 * 86400000);
    await loadFavicon('https://example.com/some/path'); expect(fetch.mock.calls.length).toBeGreaterThan(calls);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
it('falls back through manifest and conventional icons, caches misses for one day', async () => {
  const directory = await mkdtemp('/tmp/nasdash-favicon-negative-');
  vi.mocked(getDataDirectory).mockReturnValue(directory);
  vi.useFakeTimers(); vi.setSystemTime(2000000000);
  const fetch = vi.fn(async (url: URL) => url.pathname === '/' ? new Response('<link rel="manifest" href="/manifest.json">', { headers: { 'content-type': 'text/html' } }) : url.pathname === '/manifest.json' ? new Response('{"icons":[{"src":"/missing.png","sizes":"64x64"}]}') : new Response('', { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  try {
    expect(await loadFavicon('http://example.com/')).toBeNull();
    const calls = fetch.mock.calls.length;
    expect(calls).toBeGreaterThan(4);
    vi.advanceTimersByTime(61000); expect(await loadFavicon('http://example.com/')).toBeNull(); expect(fetch).toHaveBeenCalledTimes(calls);
    vi.advanceTimersByTime(86400000); await loadFavicon('http://example.com/'); expect(fetch.mock.calls.length).toBeGreaterThan(calls);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

it('prefers a sharp icon from the head of a heavy page over a small one', async () => {
  const directory = await mkdtemp('/tmp/nasdash-favicon-sharp-');
  vi.mocked(getDataDirectory).mockReturnValue(directory);
  const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]);
  const head = '<link rel="icon" href="/16.png" sizes="16x16"><link rel="icon" href="/144.png" sizes="144x144"><link rel="icon" href="/32.png" sizes="32x32">';
  // Over 512 KiB: only its beginning is read, which holds the icons.
  const page = head + ' '.repeat(700 * 1024);
  const fetch = vi.fn(async (url: URL) => url.pathname === '/' ? new Response(page, { headers: { 'content-type': 'text/html' } })
    : url.pathname === '/144.png' ? new Response(png, { headers: { 'content-type': 'image/png' } }) : new Response('', { status: 404 }));
  vi.stubGlobal('fetch', fetch);
  try {
    expect(await loadFavicon('http://heavy.example/')).not.toBeNull();
    expect(fetch.mock.calls.map(([url]) => (url as URL).pathname)).toEqual(['/', '/144.png']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

describe('HTML comment handling', () => {
  it('drops every comment, and an unclosed one hides the rest', () => {
    expect(withoutComments('a<!-- x -->b<!--y-->c')).toBe('abc');
    expect(withoutComments('a<!--<!-- x -->--><link rel="icon" href="/x.png">')).toBe('a--><link rel="icon" href="/x.png">');
    expect(withoutComments('a<!-- never closed <link rel="icon">')).toBe('a');
  });
  it('stays linear on hostile comment runs', () => {
    const hostile = '<!--' + '--><!--'.repeat(50_000);
    const started = Date.now();
    withoutComments(hostile);
    expect(sniffIcon(new TextEncoder().encode(hostile), 'image/svg+xml')).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

it('reads icons servers mislabel, drawing-program SVG and icons written in the page', () => {
  expect(sniffIcon(png, 'application/octet-stream')?.ext).toBe('png');
  expect(sniffIcon(svg('<html></html>'), 'text/plain')).toBeUndefined();
  expect(sniffIcon(svg('<?xml version="1.0"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg/>'), 'image/svg+xml')?.ext).toBe('svg');
  expect(sniffIcon(svg('<svg><image href="data:image/png;base64,AAAA"/></svg>'), 'image/svg+xml')?.ext).toBe('svg');
  expect(inlineIcon(`data:image/png;base64,${Buffer.from(png).toString('base64')}`)?.ext).toBe('png');
  expect(inlineIcon("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E")?.ext).toBe('svg');
  expect(inlineIcon('data:image/svg+xml,%3Csvg%3E%3Cscript/%3E%3C/svg%3E')).toBeUndefined();
});
it('looks for an application by its title, then by its address', () => {
  expect(collectionNames('https://films.example.com/', 'Jellyfin')).toEqual(['jellyfin', 'films']);
  expect(collectionNames('http://pihole.lan/admin', 'Pi hole')).toEqual(['pi-hole']);
  expect(collectionNames('http://192.0.2.4:8096/', '')).toEqual([]);
});
it('takes the logo of the application rather than the icon of the sign-in page in front of it', async () => {
  const directory = await mkdtemp('/tmp/nasdash-favicon-portal-');
  vi.mocked(getDataDirectory).mockReturnValue(directory);
  const fetch = vi.fn(async (url: URL) => url.hostname === 'sonarr.example.com' ? new Response(null, { status: 302, headers: { location: 'https://auth.example.com/login' } })
    : url.pathname.endsWith('tree.json') ? new Response('{"svg":["sonarr.svg"],"png":[]}')
      : url.pathname.endsWith('/svg/sonarr.svg') ? new Response('<svg id="sonarr"/>', { headers: { 'content-type': 'image/svg+xml' } })
        : url.pathname.endsWith('.png') ? new Response(png, { headers: { 'content-type': 'image/png' } })
          : new Response('<link rel="icon" sizes="128x128" href="/portal.png">', { headers: { 'content-type': 'text/html' } }));
  vi.stubGlobal('fetch', fetch);
  try { expect((await loadFavicon('https://sonarr.example.com/', 'Series'))?.ext).toBe('svg'); } finally { await rm(directory, { recursive: true, force: true }); }
});
