# Integrations

Catalogue: **device metrics** — Glances, Netdata, Beszel, Prometheus
(node_exporter), Proxmox VE, Libre Hardware Monitor; **mesh VPN** (Tailscale
widget) — Tailscale, Headscale; **containers** — Docker Engine or Podman over
TCP/socket proxy, HTTPS, a mounted Unix socket, a Portainer environment
(relayed Docker API) or a Dockhand environment (translated by `src/lib/dockhand.ts`).
Any HTTPS source can accept a self-signed certificate, per device or host.

Everything that connects NasDash to an external monitoring system lives here.
The rest of the app only uses the registry, the collectors and the types.

| File | Role |
| --- | --- |
| `types.ts` | Contracts: `Metric` (numbers, no display text), `DeviceIntegrationManifest`, `DeviceCollector`, `CollectError`. |
| `registry.ts` | Browser-safe list of manifests: form fields and how they become a stored endpoint. Also drives validation of `api.type`. |
| `collectors.ts` | Server-only readers, by integration id. |
| `runtime.ts` | Background polling (every 10 s while a browser follows `/api/system`, every minute otherwise, started with the server), status cache read by `/api/devices/[id]`, which answers with the `Metric[]` (or the hand-written stats of devices without an integration). |
| `history.ts` | Server-side history of every device: each poll for the last hour, one averaged point with its peak per minute for 24 hours, saved to `<data>/metrics-history.json`. Read through `/api/devices/[id]/history` (`range=1h` or `24h`, optional `since=<ms>`) with the current metrics and vitals. |
| `instances.ts` | Saved service connections (`config.integrations`): legacy migration, masking, updates. |
| `<id>/manifest.ts` | Fields, defaults and `connect()` of one integration. |
| `<id>/collect.ts` | How that integration reads its endpoint and maps it to metrics. |
| `<id>/samples/*.json` | Real-looking answers of that API, used by the tests and by `npm run fake:integrations`. |

## Monitoring sources

The Glances collector recognizes CPU package/core labels and the unnamed
`k10temp` chip labels used by Synology DSM. Sensor values must be finite;
when type/unit metadata is present, fan speeds, battery percentages and
non-Celsius values are excluded from temperature selection. No temperature
is invented when a source supplies none.

A monitoring connection is saved once, on **Settings → Integrations**, in
`config.integrations` (like Tailscale): address, port, credentials (the
password in `secrets`, encrypted on disk) and the certificate choice. A device
only points to it with `source: { integrationId, values }`, where `values`
holds the fields marked `scope: 'machine'` in the manifest (Beszel system,
Prometheus instance, Proxmox node or VM). `sources.ts` resolves a device's
endpoint, lists the connections and migrates devices that still hold their
own `api` (one connection per address, shared per server for Beszel,
Prometheus and Proxmox; the previous file is kept as
`config.pre-sources.json`). `POST /api/integrations/test` tries a connection;
for servers it answers with their machines (`TARGET_LISTERS` in
`collectors.ts`), used by the device form's picker.

## Adding a monitoring integration

1. Create `src/integrations/<id>/manifest.ts` exporting a `DeviceIntegrationManifest`
   (`fields` describe the device form; `connect` turns them into `{ url, token }`,
   keeping the stored secret when the password is left empty).
2. Create `src/integrations/<id>/collect.ts` exporting a `DeviceCollector` that
   returns `Metric[]` (gauges in %) or `{ metrics, vitals }` (vitals: uptime, load,
   cores and network throughput in bytes/s, each optional) and throws `CollectError(message, reason)` on failure.
3. List the manifest in `registry.ts` and the collector in `collectors.ts`.
4. Add the id to `DeviceApiConfig['type']` in `src/lib/types.ts`, translate new
   form labels (`src/i18n`), and add tests next to `integrations.test.ts`.

The form, validation, API routes, poller and devices widget need no change: the
widget formats metrics itself (`src/components/widgets/deviceReadings.ts`:
units per language, colours per `kind`). Field labels are
French source strings passed to the translator, like other interface text.

Legacy types (`homeassistant`, `custom`) stay registered so existing devices
remain valid; they are not selectable and show their static stats.

## Monitoring state and temperature identity

Collector discoveries and sessions belong to the resolved endpoint, credentials,
machine target and certificate choice. Reconfiguring a connection clears them;
Glances rediscovers supported API versions when its remembered endpoint disappears.
Filesystems are identified by their reported device, or by their mount path when
that identity is unavailable; equal capacities never identify a shared volume.

The existing `temperature` widget setting now denotes CPU temperature only.
`gpuTemperature` denotes separate reported GPU sensors, each with its own history
and manual-order identity. Device widgets offer it when a GPU is detected; the
existing temperature metrics widget can select CPU or GPU without changing its
widget type. Missing GPU sensors stay unreported. Sensor selection never falls
back to a hotter component of a different kind. Prometheus uses node_exporter's
`node_hwmon_chip_names` metadata to select recognized CPU chips; unidentified
chips stay unreported instead of substituting a GPU or disk temperature. Beszel
reads named temperatures and per-GPU data from its latest `system_stats` record;
its configurable dashboard temperature (`info.dt`) is never assumed to be CPU.
Older hubs or tokens without access to sensor records keep their usage metrics,
with temperatures unreported.

Collectors return stable diagnostic keys and optional translation parameters in
`CollectError`. The original `reason` remains available for canonical English
operational diagnostics. UI consumers translate the key and parameters together.
A failed refresh marks a device offline and suppresses stale readings while
retaining its history internally for recovery. Server polling and shared browser
readers serialize their requests so an older response cannot replace a newer one.

## Service integrations (VPN, DNS and photos)

Some integrations are a connection used by widgets rather than a device to
monitor. They are saved once in `config.integrations` (`id`, `type`, `name`,
`settings`, `secrets`). Their manifest (`ServiceIntegrationManifest`) lists the
fields; `ServiceConnectionDialog` (Integrations page) draws the form from it; the
request validator only accepts those fields, and secrets only in secret fields.
Secrets are encrypted on disk, shown masked to admins and never sent to other
users. Older configurations are migrated on read (`settings.tailscale*` →
`tailscale-main`, previous file kept as `config.pre-integrations.json`).

DNS widgets use Pi-hole v6 (`pihole`) or AdGuard Home (`adguard`); photo
widgets use Immich (`immich`) or PhotoPrism (`photoprism`). Multiple connections
of the same type have distinct instance IDs. Each widget selects one through
`settings.integrationId`; the server never selects the first connection by type.
New connections must be saved with a fresh explicit ID (the legacy upsert fallback
without an ID still edits that type's existing connection).
`ServiceField.kind: 'toggle'` stores `'true'` / `'false'` strings, including Pi-hole's
`allowSelfSigned`. Photo settings read `mode` (random/recent/favorites/album/memories),
`albumId` and `count` (default 12, maximum 60). GET previews accept an admin-only
JSON `draft`; the corresponding proxy image URLs carry the sanitized draft.

Collectors and proxy routes use bounded responses and requests with deadlines
of at most 6 seconds. Custom SID/API-key headers and binary image requests use
`widgetData/services.ts` with redirects disabled; other JSON requests use
`httpRequest`, with its per-host certificate option. DNS summaries cache for 15 s
with up to 5 minutes stale fallback; photo selections cache for 5 minutes, with
random `seed` included in the cache key. Only assets returned by an instance
are admitted to its in-memory image allowlist (24 h, bounded); refreshing the
photo widget repopulates it after a restart. Demo handlers never call providers.

API contracts checked against upstream documentation/source (2026-10-14):

- [Pi-hole API](https://docs.pi-hole.net/api/), and FTL's
  [route table](https://github.com/pi-hole/FTL/blob/master/src/api/api.c),
  [DNS](https://github.com/pi-hole/FTL/blob/master/src/api/dns.c),
  [history](https://github.com/pi-hole/FTL/blob/master/src/api/history.c) and
  [statistics](https://github.com/pi-hole/FTL/blob/master/src/api/stats.c): v6
  `/api/auth`, `/api/stats/summary`, `/api/history`, top domains/clients and
  `/api/dns/blocking`; blocking responses use an enum, toggle bodies a boolean,
  and timers/validity seconds. Prefer an application password. The hosted FTL
  OpenAPI document was unavailable during this check; the implementation was
  verified directly against FTL source instead.
- [AdGuard Home OpenAPI](https://github.com/AdguardTeam/AdGuardHome/blob/master/openapi/openapi.yaml):
  Basic auth, `/control/status`, `/control/stats?recent=86400000` for hourly
  24 h history, filtering rules, and protection duration in milliseconds.
- [Immich OpenAPI](https://github.com/immich-app/immich/blob/main/open-api/immich-openapi-specs.json):
  `x-api-key`, random/metadata search, albums, `/api/memories?for=YYYY-MM-DD`
  returning memory groups with assets, thumbnail/preview sizes, and optional
  admin-only statistics. Legacy search fields remain supported in the current
  schema (deprecated in v3.2); memories fall back to bounded date searches over
  ten previous years. Connection tests use authenticated `/api/users/me`.
- [PhotoPrism API](https://docs.photoprism.app/developer-guide/api/),
  [search](https://docs.photoprism.app/developer-guide/api/search/) and
  [thumbnails](https://docs.photoprism.app/developer-guide/api/thumbnails/):
  app passwords work directly as Bearer tokens, merged image searches support
  newest/random, favorites and album scope; thumbnails require a file SHA1 hash
  and the server-only config preview token, using `fit_720` / `fit_1920`.
  Memories filter the current month/day in previous years.

Manifest label keys for the UI are `integrations.<type>.url`,
`integrations.pihole.password`, `integrations.adguard.username`,
`integrations.adguard.password`, `integrations.immich.apiKey`,
`integrations.photoprism.token` and the existing `integrations.allowSelfSigned`.
Provider errors reuse `widgets.error.network`, `parse`, `http`, `timeout`,
`tooLarge`, widget lookup/validation keys, and `integrations.error.authentication`;
TLS/URL errors add `integrations.error.certificate` and `integrations.error.invalidUrl`.
The UI owner maintains these keys in all five interface languages.

## The integration kit

A service integration read by one widget, with nothing special to show
before it is saved, uses the kit instead of its own route and settings code.
`src/integrations/kit.ts` (browser-safe) lists the **families**: a Settings →
Integrations section, the widget reading it, the service types it accepts and
the first-start family it joins. `src/integrations/kitServer.ts` (server) maps
each type to its `KitServer`: `collect` (the summary, shared for `ttlMs` by
every widget on the same connection), `test` (what the connection test reads),
`demo` (fictional data, never a request) and optional admin `actions`. When a widget of the family needs more than the
others, `reading` keeps its reading apart; `detail` answers one item the
reader opened (`GET …&detail=<id>`).

Everything else is shared:

| Shared piece | Where |
| --- | --- |
| Data route: `GET /api/widgets/kit?widget=<type>&widgetId=…`, `POST { widget, widgetId, action }` (administrators) | `src/app/api/widgets/kit/route.ts` |
| Widget shell: connection picker, setup guide, loading, errors, actions | `src/components/widgets/content/KitWidget.tsx` |
| Settings → Integrations section, connection dialog, connection test, address hidden from visitors, first-start guide | read from `KIT_FAMILIES` |
| Logo | `logo` in the manifest (`svg/<name>.svg` of the dashboard-icons collection) |
| Contracts | `KitSummaryBase` and each summary in `src/lib/widgetData/contracts.ts` |
| Consistency test (manifest, server, widget, view, texts in five languages) | `src/integrations/kit.test.ts` |

`npm run new:integration -- <id> --name "Name" --section <section> --widget <type> --guide machines|docker|network`
writes a new family: manifest, collector with its sample and test, widget, and
the lines in the registry, `kit.ts`, `kitServer.ts`, `definitions.ts` and
`views.ts`. `--into <section>` adds another provider to an existing family.
The generator also writes the interface texts to translate; add them with
`node scripts/i18n-add.mjs <file>`, which writes the five dictionaries at once.

Kit services, checked against their documentation and source (2026-11-08):

- [Syncthing REST API](https://docs.syncthing.net/dev/rest.html): `X-API-Key`;
  `/rest/system/status`, `/rest/system/version`, `/rest/config/folders`,
  `/rest/config/devices`, `/rest/system/connections` and `/rest/db/status`
  per folder (documented as expensive: at most 24 folders, one reading shared
  for 30 s). The transfer rate is the difference between two readings.
- [Speedtest Tracker API](https://docs.speedtest-tracker.dev/api/): Bearer
  token, `Accept: application/json`; `GET /api/v1/results?sort=-created_at`
  (the latest 25) and `POST /api/v1/speedtests/run` for the admin button.
  `download` and `upload` are bytes per second (`ResultResource`); NasDash
  keeps bits per second. Dates without a zone are read as UTC.
- [What's Up Docker](https://github.com/getwud/wud) `GET /api/containers`
  (`app/model/container.ts`): `updateAvailable`, `updateKind` (`tag` or
  `digest`, `semverDiff`), `result.link`; basic authentication when enabled.
  Only http(s) links reach the widget. An update (`update` / `updateAll`
  actions, administrators) runs the container's `dockercompose` or `docker`
  trigger (`POST /api/containers/:id/triggers/:type/:name`, role `rw`), then
  `POST /api/containers/:id/watch`, in the background with up to 15 minutes
  (`ServiceOptions.longRequest`); only ids WUD lists as updatable are accepted.
  Its state is added to every answer (`KitServer.decorate`) and a finished
  update renews the shared reading (`KitServer.revision`).
- [Uptime Kuma](https://github.com/louislam/uptime-kuma) status pages, no account:
  `GET /api/status-page/{slug}` and `/api/status-page/heartbeat/{slug}`
  (`server/routers/status-page-router.js`); beat 0 down, 1 up, 2 pending,
  3 maintenance; the 24-hour uptime is a fraction on current versions.
- Seerr / Overseerr / Jellyseerr (`overseerr-api.yml`): `X-Api-Key`,
  `/api/v1/request/count`, `/api/v1/request?take=20&sort=added`, titles from
  `/api/v1/movie|tv/{tmdbId}` (cached a day), posters from TMDB's public CDN;
  `approve` / `decline` actions only for an id listed as pending.
- [ntfy](https://docs.ntfy.sh/subscribe/api/): `/{topics}/json?poll=1&since=24h`,
  Bearer access token; [Gotify](https://github.com/gotify/server): client token
  (`X-Gotify-Key`), `/message`, `/application`; priorities 0–10 mapped to 1–5.
- Audiobookshelf (Bearer: `/api/me`, `/api/me/items-in-progress`,
  `/api/libraries/{id}/personalized`), Kavita (`/api/Plugin/authenticate` then
  Bearer: `/api/Series/on-deck`, `/api/Series/recently-added-v2`, source
  `Kavita.Server/Controllers`) and Komga (`X-API-Key`: `/api/v1/books`,
  `/books/ondeck`, `/books/latest`). Covers go through
  `GET /api/widgets/kit/image` (`KitServer.image`), which serves only ids the
  integration listed in its own answers (`reading/shared.ts`).
- Crafty Controller 4 (OpenAPI spec and `app/classes/web/routes/api/servers`,
  checked 2026-11-26): an API key or login token as `Authorization: Bearer`;
  `GET /api/v2/servers`, `GET /api/v2/servers/{id}/stats` (`data`: `running`,
  `crashed`, `updating`, `waiting_start`, `cpu`, `mem`, `mem_percent`,
  `online`, `max`, `players` as text, `desc`, `version`) and
  `POST /api/v2/servers/{id}/action/{start_server|stop_server|restart_server}`
  (Commands permission) for an id it listed.
- Proxmox VE (`proxmox/kit.ts`, API viewer of PVE 9, checked 2026-12-24): the
  four Proxmox widgets read the **monitoring** connection of the machines
  (`monitoring: true` in `kit.ts`: no section of its own), an API token as
  `Authorization: PVEAPIToken=…`. `/cluster/resources`, `/cluster/status`,
  `/cluster/tasks`; for the backups `/nodes/{node}/storage/{storage}/content?content=backup`,
  `/cluster/backup`, `/cluster/backup-info/not-backed-up` and the failed
  `vzdump` tasks of seven days (kept five minutes); for one guest `rrddata`,
  `config`, `snapshot` and its interfaces. Reading takes `PVEAuditor` on `/`;
  `start`, `shutdown`, `reboot` and `stop` take `VM.PowerMgmt` and are followed
  through their task. A refused part is left out, never guessed.
- Minecraft Java Server List Ping (minecraft.wiki › Java Edition protocol):
  handshake and status request over TCP (`ups/socket.ts`, 6 s, 256 KiB), the
  JSON status (`version.name`, `players`, `description`); the
  `_minecraft._tcp` SRV record when no port is saved; no answer = offline.
- RomM (`backend/endpoints`, docs.romm.app): a client API token (`rmm_…`,
  Bearer) or Basic; `GET /api/stats`, `/api/platforms` (`rom_count`),
  `/api/roms?order_by=created_at&order_dir=desc&limit=` (`items[]`); covers are
  files under `/assets/romm/resources/` served by RomM's nginx, only those its
  answers listed.
- Forges (`forges/`): Forgejo and Gitea API v1 (their `swagger.v1.json`,
  Forgejo 15 and Gitea 1.25+) with `Authorization: token`: `/api/v1/user`,
  `/repos/search?uid=&sort=updated`, `…/actions/tasks?limit=1`,
  `…/releases/latest`, `/repos/issues/search` (`review_requested`, `assigned`,
  `x-total-count`), `/notifications/new`. GitHub (`Bearer`,
  `X-GitHub-Api-Version: 2022-11-28`): `/user/repos?sort=pushed`, per
  repository `pulls?per_page=1` (`Link` last page), `actions/runs?per_page=1`,
  `releases/latest`, the search `review-requested:@me` / `assignee:@me` and
  `/notifications` (classic tokens). GitLab v4 (`PRIVATE-TOKEN`):
  `/projects?membership=true&order_by=last_activity_at`, per project
  `merge_requests` (`x-total`), `pipelines?per_page=1`, `releases?per_page=1`,
  then `merge_requests?scope=reviews_for_me`, `issues?scope=assigned_to_me`,
  `todos?state=pending`. Twelve repositories, read every five minutes. Per
  repository the latest commit (`commits?limit=1` on Forgejo / Gitea,
  `commits?per_page=1` on GitHub, `repository/commits?per_page=1` on GitLab);
  the account's activity from `/api/v1/users/{login}/heatmap` (Forgejo, Gitea),
  the GraphQL `viewer.contributionsCollection.contributionCalendar` (GitHub) or
  the profile page `/users/{username}/calendar.json` (GitLab). Both are extras:
  a forge that refuses them only hides them.

## Trying an integration without installing it

`npm run fake:integrations` starts local fake servers answering from the
`samples/` files (values move a little on each request):

| Address | Answers like |
| --- | --- |
| `127.0.0.1:2611` | Glances (a NAS) |
| `127.0.0.1:2612` | Libre Hardware Monitor (a gaming PC) |
| `https://127.0.0.1:2613` | Glances over HTTPS with a self-signed certificate (needs "Accept a self-signed certificate") |
| `127.0.0.1:2614` | Docker Engine with 2 containers (Docker host: address `127.0.0.1`, port 2614) |
| printed socket path | The same Docker Engine on a Unix socket (Docker host: "Unix socket") |
| `127.0.0.1:2615` | Netdata |
| `127.0.0.1:2616` | Beszel, system `nas`, login `nasdash@example.com` / `fake-password` |
| `127.0.0.1:2617` | Prometheus, instance `192.0.2.10:9100` |
| `http://127.0.0.1:2620` | Headscale, API key `fake-headscale-key` (Tailscale widget settings) |
| `http://127.0.0.1:2625` | Portainer, environment `1`, API key `fake-portainer-key` (Docker host) |
| `http://127.0.0.1:2626` | Dockhand, three environments (only `1` answers), token `dh_fake-dockhand-token` (Docker host); `dh_fake-limited-token` may not list them |
| `http://127.0.0.1:2621` | Pi-hole v6, password `fake-password` |
| `http://127.0.0.1:2622` | AdGuard Home, username `admin`, password `fake-password` |
| `http://127.0.0.1:2623` | Immich, API key `fake-immich-key` |
| `http://127.0.0.1:2624` | PhotoPrism, token `fake-photoprism-token` |
| `127.0.0.1:2627` | Syncthing, API key `fake-syncthing-key` |
| `127.0.0.1:2628` | Speedtest Tracker, API token `fake-speedtest-token` |
| `127.0.0.1:2629` | What's Up Docker, basic authentication `admin` / `fake-password` |
| `https://127.0.0.1:2630` | Proxmox VE, token `nasdash@pve!nasdash`, secret `fake-secret` (needs "Accept a self-signed certificate"); its machines start and stop, `old-wiki` always fails |
| `127.0.0.1:2619` | A server answering HTML (error case) |
| `127.0.0.1:2618` | Nothing (unreachable case) |

Add a device (or Docker host) with that address in NasDash (not in the demo,
which never polls). To support a new integration, save one real answer of its API as a
sample (remove private data), write the collector against it, add a fake
server line here, then check it once against the real service.


## *arr and download widget data

`arr/collect.ts` shares Sonarr/Radarr v3 and Lidarr/Prowlarr v1 mapping;
per-app folders contain manifests, collector entry points and fictional samples.
`widgetData/arrRoutes.ts` resolves visible saved widgets and admin drafts, selects
saved instance IDs of the allowed types, and fetches sources in parallel. A failed
calendar, queue or client is listed by name and a translated error key; a failed
status source remains in the list with `online: false`. Indexers select one Prowlarr.

The server caches upcoming items for 300 seconds, queues for 10, app status for 60,
indexers for 120 and downloads for 3. Cache and session identities hash the full
connection configuration and credentials. Responses use `private, no-store`.
Artwork membership includes widget/preview scope, instance identity and upstream
path; only a selected instance can serve its listed raster images. Links are
removed for viewers after reading the shared cache. Demo handlers use invented
fixtures and generated local artwork without network calls.

All download transports reject redirects, including login bodies, cookies,
Transmission session headers and basic authentication. *arr keys are headers;
SABnzbd's API requires a server-only query key that is never part of a response.
qBittorrent caches cookie sessions and retries one 403 after login; Transmission
negotiates its session ID with one 409 retry. Optional free-space calls do not
prevent reporting transfer activity.


## Public release catalogues

`catalog/` maps TVMaze, Kitsu, AniList and TMDB into the contracts in
`widgetData/contracts.ts`. Upcoming settings accept ordered `sources` (`arr`,
`library`, `external`); the legacy library source still works. Each source fails
independently. External watchlists contain only provider/id/kind/title; titles
are fallback display text and are never sent to a catalogue. Administrator-only
`GET /api/widgets/arr/catalog` sends the explicit search query, validates optional
widget membership, deduplicates anime titles and returns at most 24 hits.

TVMaze uses the existing collector's global pacing and manual lookup redirect
handling; next/previous episode links must name its exact episode endpoint.
Other providers use fixed HTTPS API bases and reject redirects. Minimum request
spacing is TVMaze 550 ms, Kitsu 250 ms, AniList 700 ms and TMDB 100 ms. Requests
have 10-second timeouts and retry a 429 once after two seconds. Entries cache for
six hours, searches ten minutes and discovery lists one hour. AniList errors,
including GraphQL failures and HTTP 403, do not discard other catalogue results.

TMDB is a registered service connection in the media category, with one required
secret (`apiKey`) and no configurable address. JWT-shaped read tokens use bearer
authentication; v3 keys use TMDB's server-side `api_key` query parameter. Its
credentials never reach another catalogue or a response. Only public HTTPS
artwork on the provider's exact CDN hosts reaches clients directly; library and
arr art retains the scoped image proxy. Demo catalogue art is generated locally.

Fictional provider samples and fetch-mocked tests live in `catalog/samples` and
`catalog/*.test.ts`. Live Kitsu `nextRelease` availability and AniList service
availability are not guaranteed; missing release dates remain announced.
TMDB movie release dates use the provider's default date, without a regional
release-date override. A released movie maps to the current (`airing`) state.

## Music protocol contracts

The music collectors map provider objects to the Music section in
`src/lib/widgetData/contracts.ts`. Routes resolve saved-widget visibility on
every request, replace covers with membership-protected image URLs, and
register every returned track ID in a separate widget/connection/draft-scoped
24-hour membership. Album and playlist IDs alone never grant stream access.
Search is limited to 20 results per category; ordered album/playlist expansion
is limited to 300 tracks. Playlist owner names follow the session-name opt-in.

Subsonic `getAlbumList2` with `type=recent` is album history, not track history.
The tracks mode returns HTTP 422 with `widgets.music.error.noTrackHistory`
rather than claiming every track of a recent album was played. `getPlayQueue`
is a client-saved queue: it is attached only for the configured account, a
single unambiguous active session, and a matching current track. Clients that
do not save queues (common with Navidrome clients) therefore have no `next`.
Subsonic search3 does not search playlists; accessible playlist names are
filtered locally. Plex playlist search also filters accessible playlist names
(up to the first 1000); track/album search is scoped to music sections.

Plex playback history uses numeric item type 10 (track), ordered by viewedAt;
recent albums are deduplicated from at most 300 history tracks. Plex's next
queue is omitted. A stream resolves the listed track's metadata and accepts
only a local `/library/parts/…` path. Jellyfin/Emby queue IDs are resolved via
Items and restored to queue order, using PlaylistItemId when available to
identify repeated tracks. Per-user last-play dates are merged by latest date.
Jellyfin/Emby stream and playlist expansion use the first account returned by
Users, since an integration API key has no NasDash-user-to-media-user mapping.

Audio transport never follows redirects. Provider authentication stays in
headers (or the server-only Subsonic token query). The response body streams
with backpressure and no byte cap, a six-second header deadline and a
30-second socket inactivity timeout. Only audio MIME types and validated
length/range headers leave the server. Browser cancellation closes upstream.
The fictional demo generates a small PCM WAV locally and never contacts a
provider, including for control actions.

These mappings are fixture-tested; live compatibility still needs verification
against the deployed Jellyfin/Emby versions (playlist visibility, queue fields,
universal-audio codec/container negotiation), Plex history/part/composite paths,
and Subsonic server/client queue support. Source references:
[Subsonic API](https://subsonic.org/pages/api.jsp),
[Jellyfin audio API](https://kotlin-sdk.jellyfin.org/dokka/jellyfin-api/org.jellyfin.sdk.api.operations/-audio-api/get-universal-audio-stream.html),
[Plex Media Server API](https://developer.plex.tv/pms/).
