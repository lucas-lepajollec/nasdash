import type { NextRequest } from 'next/server';
import { KIT_FAMILIES } from '@/integrations/kit';
import type { McpAreaId, McpPrivate } from './areas';
import type { Sight } from './sight';

/**
 * What an AI can read of the services NasDash is connected to: one entry per
 * reading, taken from the route its widgets already use. A new service of an
 * existing family is read by itself; a new family needs an entry here
 * (`readings.test.ts` says so).
 */
export interface Reading {
  area: McpAreaId;
  /** Told to the AI: what it holds. */
  about: string;
  /** The integrations it comes from: one answer each, or one for all (`together`). */
  types: readonly string[];
  together?: true;
  /** Nothing is left of it without this private kind: refused, with the reason, rather than given empty. */
  needs?: McpPrivate;
  route: () => Promise<{ GET: (request: NextRequest) => Promise<Response> | Response }>;
  /** `connection` is absent for a reading of them all. */
  path: (connection?: string) => string;
  sight: Sight;
}

const draft = (settings: Record<string, unknown>) => `widgetId=ai&draft=${encodeURIComponent(JSON.stringify(settings))}`;
const one = (path: string, settings: Record<string, unknown> = {}) => (connection?: string) => `${path}?${draft({ ...settings, integrationId: connection })}`;
const all = (path: string, settings: Record<string, unknown> = {}) => () => `${path}?${draft(settings)}`;
const kitRoute = () => import('@/app/api/widgets/kit/route');
const typesOf = (widget: string) => KIT_FAMILIES.find(family => family.widget === widget || family.also?.includes(widget))!.types;
const kit = (widget: string) => ({ types: typesOf(widget), route: kitRoute, path: (connection?: string) => `/api/widgets/kit?widget=${widget}&${draft({ integrationId: connection })}` });

const HEAD = 'provider name fetchedAt offline error';
const UI = 'canControl parameters cover covers poster backdrop icon link';
const PROXMOX: Sight = {
  plain: `${HEAD} cluster quorate nodes guests storages tasks backups id online cores cpuPercent memoryTotal memoryBytes diskTotal diskBytes uptimeSeconds running total vmid kind node state tags ha shared usedBytes totalBytes type startedAt endedAt guest message scheduled count storage verified lastAt sizeBytes nextAt jobs failures unreadable updates`,
  addresses: 'address', drop: UI,
};

export const READINGS = {
  power: { area: 'machines', about: 'The UPS: mains or battery, charge, time left, load.', types: ['nut', 'apcupsd'], route: () => import('@/app/api/widgets/ups/route'), path: one('/api/widgets/ups'),
    sight: { plain: `${HEAD} model manufacturer power charging batteryPercent runtimeSeconds shutdownPercent shutdownRuntimeSeconds loadPercent loadWatts nominalWatts inputVoltage outputVoltage batteryVoltage inputFrequency replaceBattery alarm status`, drop: `${UI} ups devices` } },
  container_updates: { area: 'docker', about: 'Docker images with a newer version, and how big a step it is.', ...kit('container-updates'),
    sight: { plain: `${HEAD} total hosts errors updates image current latest kind level updatable host`, drop: `${UI} id updating failed` } },
  proxmox: { area: 'proxmox', about: 'Proxmox VE: nodes, virtual machines and containers with their load, storages, latest tasks, backups and what is not backed up.', ...kit('proxmox-guests'), sight: PROXMOX },
  dns_blocking: { area: 'network', about: 'Ad and tracker blocking: on or off, how many requests, how many blocked. Names asked for and who asked are private.', types: ['pihole', 'adguard', 'technitium'], route: () => import('@/app/api/widgets/dns/route'), path: one('/api/widgets/dns'),
    sight: { plain: `${HEAD} blocking blockingResumesAt queries blocked blockedPercent listedDomains clients averageMs cached recursive topBlocked topQueried count nodes`, addresses: 'topBlocked.name topQueried.name', people: 'topClients topClients.name', drop: `${UI} history` } },
  vpn_tunnel: { area: 'network', about: 'The VPN tunnel (Gluetun): running or not, its country, what goes through it.', types: ['gluetun'], route: () => import('@/app/api/widgets/vpn/route'), path: one('/api/widgets/vpn'),
    sight: { plain: `${HEAD} status country services running`, addresses: 'publicIp region city organization forwardedPorts', drop: UI } },
  private_network: { area: 'network', about: 'The private network (Tailscale, Headscale): its devices, connected or not.', types: ['tailscale', 'headscale'], route: () => import('@/app/api/tailscale/route'), path: one('/api/tailscale'),
    sight: { plain: 'provider devices hostname os online isSelf lastSeen unconfigured gone', addresses: 'ip tailnet', drop: `${UI} id clientId simulated name user` } },
  internet_speed: { area: 'network', about: 'The latest speed tests of the internet line.', ...kit('speedtest'),
    sight: { plain: `${HEAD} latest history at downloadBps uploadBps pingMs jitterMs running`, addresses: 'server isp', drop: UI } },
  uptime: { area: 'network', about: 'Uptime Kuma monitors: up or down, uptime over a day, response time.', ...kit('uptime'),
    sight: { plain: `${HEAD} title groups monitors id status uptime ping incident`, drop: `${UI} beats` } },
  domains: { area: 'network', about: 'The names served by the reverse proxy, where they lead, and their certificates.', needs: 'addresses', ...kit('proxy-domains'),
    sight: { plain: `${HEAD} routes kind state certificate notAfter notBefore trusted total`, addresses: 'host targets issuer', drop: `${UI} id` } },
  watching: { area: 'media', about: 'What is being watched now, and what was lately, on Jellyfin, Emby or Plex.', needs: 'people', types: ['jellyfin', 'emby', 'plex'], route: () => import('@/app/api/widgets/media/now-playing/route'), path: one('/api/widgets/media/now-playing', { showUsers: true }),
    sight: { plain: `${HEAD} sessions history recent state positionMs method quality bitrateKbps item kind title subtitle season episode year durationMs watchedAt progress remainingMs`, people: 'user player', drop: `${UI} server id addedAt count` } },
  recently_added: { area: 'media', about: 'The newest films, episodes and albums on Jellyfin, Emby or Plex.', types: ['jellyfin', 'emby', 'plex'], route: () => import('@/app/api/widgets/media/recent/route'), path: one('/api/widgets/media/recent'),
    sight: { plain: `${HEAD} items kind addedAt title subtitle year season episode durationMs count`, drop: `${UI} server id` } },
  media_library: { area: 'media', about: 'How many films, series, episodes and albums a media server holds.', types: ['jellyfin', 'emby', 'plex'], route: () => import('@/app/api/widgets/media/library/route'), path: one('/api/widgets/media/library'),
    sight: { plain: `${HEAD} counts movies series episodes artists albums tracks libraries kind count added`, drop: `${UI} server id` } },
  listening: { area: 'media', about: 'The music playing now.', needs: 'people', types: ['navidrome', 'jellyfin', 'emby', 'plex'], route: () => import('@/app/api/widgets/music/now-playing/route'), path: one('/api/widgets/music/now-playing', { showUsers: true }),
    sight: { plain: `${HEAD} sessions recent state positionMs quality track next title artist album durationMs year trackCount addedAt playedAt plays`, people: 'user player', drop: `${UI} server id albumId` } },
  music_library: { area: 'media', about: 'How many artists, albums and tracks a music server holds, its genres, what is new this week.', types: ['navidrome', 'jellyfin', 'emby', 'plex'], route: () => import('@/app/api/widgets/music/library/route'), path: one('/api/widgets/music/library'),
    sight: { plain: `${HEAD} artists albums tracks durationMs genres count week weekCount title artist year trackCount addedAt`, people: 'playedAt plays', drop: `${UI} server id` } },
  upcoming_releases: { area: 'media', about: 'The next episodes, films and albums expected by Sonarr, Radarr and Lidarr.', types: ['sonarr', 'radarr', 'lidarr', 'tmdb'], together: true, route: () => import('@/app/api/widgets/arr/upcoming/route'), path: all('/api/widgets/arr/upcoming'),
    sight: { plain: `${HEAD} items later followUps external failures sourceName kind at hasFile phase title subtitle season episode episodeTitle ownedSeason release network status`, drop: `${UI} id source` } },
  import_queue: { area: 'media', about: 'What Sonarr, Radarr and Lidarr are downloading or importing, and what blocks it. The titles are private.', types: ['sonarr', 'radarr', 'lidarr'], together: true, route: () => import('@/app/api/widgets/arr/queue/route'), path: all('/api/widgets/arr/queue', { count: 50 }),
    sight: { plain: `${HEAD} items failures total sourceName kind season episode progress status etaMs leftBytes sizeBytes quality protocol client message`, people: 'title subtitle', drop: `${UI} id source` } },
  media_apps: { area: 'media', about: 'Sonarr, Radarr, Lidarr and Prowlarr: version, disk space, missing titles, health warnings.', types: ['sonarr', 'radarr', 'lidarr', 'prowlarr'], together: true, route: () => import('@/app/api/widgets/arr/status/route'), path: all('/api/widgets/arr/status'),
    sight: { plain: `${HEAD} apps failures type version online queue missing roots freeBytes totalBytes health level message indexers failingIndexers`, drop: `${UI} id wikiUrl` } },
  indexers: { area: 'media', about: 'The indexers of Prowlarr: which ones answer, and their failures.', types: ['prowlarr'], route: () => import('@/app/api/widgets/arr/indexers/route'), path: one('/api/widgets/arr/indexers'),
    sight: { plain: `${HEAD} indexers protocol enabled healthy queries grabs failures averageMs retryAt totals lastQueryAt`, drop: `${UI} id hourly` } },
  media_requests: { area: 'media', about: 'What was asked for on Seerr, and what waits for an answer.', ...kit('media-requests'),
    sight: { plain: `${HEAD} counts total pending approved processing available declined requests title kind year requestedAt status id`, people: 'requestedBy', drop: UI } },
  photo_library: { area: 'media', about: 'How many photos and videos, how much room they take.', types: ['immich', 'photoprism', 'piwigo', 'librephotos'], route: () => import('@/app/api/widgets/photos/stats/route'), path: one('/api/widgets/photos/stats'),
    sight: { plain: `${HEAD} photos videos albums favorites libraryBytes disk usedBytes totalBytes byYear year count added`, people: 'people places users users.name bytes', drop: UI } },
  reading: { area: 'media', about: 'Books, comics and audiobooks in progress, and the newest ones.', needs: 'people', ...kit('reading'),
    sight: { plain: `${HEAD} inProgress recent title subtitle kind progress`, drop: `${UI} id` } },
  retro_games: { area: 'media', about: 'The retro game library: platforms, how many games, the newest.', ...kit('retro-library'),
    sight: { plain: `${HEAD} totals platforms games saves states screenshots sizeBytes recent platform addedAt`, drop: `${UI} id covers` } },
  downloads: { area: 'downloads', about: 'The download clients: speeds, what is active, paused or finished, free space. The names of the downloads are private.', types: ['qbittorrent', 'transmission', 'deluge', 'sabnzbd', 'nzbget'], together: true, route: () => import('@/app/api/widgets/downloads/route'), path: all('/api/widgets/downloads', { items: 10 }),
    sight: { plain: `${HEAD} clients failures type downloadBps uploadBps sessionDownloaded sessionUploaded seeding active paused queued freeBytes altSpeed items progress state etaMs sizeBytes completed at clientPaused id`, people: 'items.name completed.name', drop: `${UI} completed.id` } },
  game_servers: { area: 'games', about: 'Game servers: running or not, players, version, load.', ...kit('game-servers'),
    sight: { plain: `${HEAD} servers id state motd version players maxPlayers cpuPercent memoryPercent memoryBytes startedAt worldBytes`, people: 'playerNames', drop: `${UI} controllable address` } },
  file_sync: { area: 'files', about: 'Syncthing: each folder, in sync or not, and the devices it shares with.', ...kit('syncthing'),
    sight: { plain: `${HEAD} version uptimeSeconds folders label state completion needBytes globalBytes errors devices connected paused inRate outRate id`, drop: `${UI} devices.id` } },
  repositories: { area: 'files', about: 'Code repositories: open issues and requests, the state of their checks, latest release.', ...kit('repositories'),
    sight: { plain: `${HEAD} reviewRequests assignedIssues notifications repositories updatedAt lastCommit at stars openIssues openPullRequests checks state branch release tag private fork`, people: 'account author message', drop: `${UI} id url activity` } },
  messages: { area: 'personal', about: 'The latest messages of ntfy or Gotify.', ...kit('notifications'),
    sight: { plain: `${HEAD} messages source title message priority time`, drop: `${UI} id tags` } },
} as const satisfies Record<string, Reading>;
export type ReadingId = keyof typeof READINGS;
export const reading = (id: string): Reading | undefined => (Object.prototype.hasOwnProperty.call(READINGS, id) ? READINGS[id as ReadingId] : undefined);
