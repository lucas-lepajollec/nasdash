import { NextRequest, NextResponse } from 'next/server';
import { resolveWidgetSettings } from '@/lib/widgetData/resolve';
import { httpUrl } from '@/lib/widgetData/outbound';
import { loadFavicon } from '@/lib/widgetData/favicon';
import { isDemoMode } from '@/lib/demoMode';
import { demoSiteIcon } from '@/lib/demo/siteIcons';
import { resolveAccessPrincipal } from '@/lib/access';
import { readConfig } from '@/lib/config';
import { widgetFeeds } from '@/lib/widgetData/sources';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  // Bookmarks show their links' icons, RSS its feeds' sites.
  const type = params.get('type') === 'rss' ? 'rss' : 'bookmarks';
  // Administrators see the bookmarks library itself (settings, a widget not
  // saved yet); others only through a bookmarks widget they can see.
  const library = type === 'bookmarks' && resolveAccessPrincipal(request)?.role === 'admin';
  const resolved = library ? null : resolveWidgetSettings(request, params.get('widgetId'), type, undefined);
  if (resolved && !resolved.ok) return NextResponse.json({ error: resolved.error }, { status: resolved.status, headers });
  if (isDemoMode()) {
    // The demo's bookmarks are real sites whose icons ship with it (relative
    // address: the demo may sit behind any host).
    const bundled = demoSiteIcon(params.get('url'));
    return bundled
      ? new NextResponse(null, { status: 307, headers: { ...headers, Location: bundled } })
      : new NextResponse(null, { status: 404, headers });
  }
  // Only the links of sources an admin saved, for everyone: the address fetched is the
  // saved one, read from the config, never the text of this request.
  let requested: string, origin: string;
  try { const url = httpUrl(params.get('url') ?? ''); requested = `${url.origin}${url.pathname}`; origin = url.origin; }
  catch { return NextResponse.json({ error: 'widgets.error.parse' }, { status: 400, headers }); }
  const saved = (type === 'rss'
    ? widgetFeeds(resolved?.ok ? resolved.settings : {}, readConfig()).map(feed => ({ url: feed.url, title: undefined as string | undefined }))
    : (readConfig().settings?.bookmarks ?? []).flatMap(item => item.kind === 'link' && typeof item.url === 'string' ? [{ url: item.url, title: item.title }] : []))
    .flatMap(link => { try { const url = httpUrl(link.url); return [{ ...link, origin: url.origin, page: `${url.origin}${url.pathname}` }]; } catch { return []; } });
  const link = saved.find(candidate => candidate.page === requested) ?? saved.find(candidate => candidate.origin === origin);
  if (!link) return NextResponse.json({ error: 'widgets.error.notFound' }, { status: 404, headers });
  try {
    const icon = await (type === 'rss' ? loadFavicon(link.origin) : loadFavicon(link.page, link.title));
    if (!icon) return new NextResponse(null, { status: 404, headers });
    return new NextResponse(new Uint8Array(icon.bytes), { headers: {
      'Cache-Control': 'private, max-age=604800, immutable', 'Content-Type': icon.contentType, 'X-Content-Type-Options': 'nosniff',
      ...(icon.ext === 'svg' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } : {}),
    } });
  } catch { return new NextResponse(null, { status: 404, headers }); }
}
