import type { RuleId } from '@/lib/notifications/rules';
import type { OverviewItem } from '@/widgets/quickstats/overview';

/**
 * What an integration or a widget brings outside of its own drawing: what the
 * notifications can tell of it, and what the overview shows of it. Adding one
 * means answering here, for both, even when the answer is "nothing": then say
 * why in a sentence. `reach.test.ts` refuses an integration or a widget that is
 * not listed, a reason too short to be one, and a notification or a figure of
 * the overview that nothing brings.
 *
 * An open problem of the notifications shows in the overview by itself
 * (`problemsOf` in `overview.ts`): a new rule is enough for both.
 */
export interface Reach {
  /** The rules it feeds (`src/lib/notifications/rules.ts`), or why nothing of it is worth telling. */
  notifications: readonly RuleId[] | string;
  /** The figures it feeds (`src/widgets/quickstats/overview.ts`), or why the overview has none. */
  overview: readonly OverviewItem[] | string;
}

const ALREADY = 'What can go wrong shows among the problems of the overview; a figure of its own would say no more.';
const LEISURE = { notifications: 'Something to look at or listen to: when the service itself stops, its address on the dashboard tells it.', overview: 'A library, not a state: nothing to check at a glance.' } satisfies Reach;
const MACHINE = { notifications: ['machine-offline', 'machine-disk', 'machine-temperature', 'machine-memory', 'machine-cpu'], overview: ['machines', 'storage', 'temperature'] } satisfies Reach;
const PROXY = { notifications: ['certificate-ending'], overview: ALREADY } satisfies Reach;
const FORGE = { notifications: 'A forge sends its own notifications, repository by repository, with settings NasDash cannot match.', overview: 'Work in progress, not the state of the installation.' } satisfies Reach;
const DOWNLOADS = { notifications: ['download-failed'], overview: ['downloads'] } satisfies Reach;
const MEDIA_APP = { notifications: ['media-app'], overview: ALREADY } satisfies Reach;
const MESH = { notifications: 'Most devices of a private network come and go all day: a phone out of reach is not news.', overview: 'Which devices are connected changes all day and asks for nothing.' } satisfies Reach;
const GAMES = { notifications: ['game-down'], overview: ALREADY } satisfies Reach;
const UPS = { notifications: ['power-battery', 'power-low', 'power-replace'], overview: ['power'] } satisfies Reach;
const DNS = { notifications: ['dns-off'], overview: ['blocked'] } satisfies Reach;
const MESSAGES = { notifications: 'It carries messages itself (NasDash can send its own through it): telling them twice helps nobody.', overview: 'Its messages have their widget, and NasDash its own bell.' } satisfies Reach;

/** By integration id (`registry.ts`), with Docker and the assistants, which are connected apart. */
export const INTEGRATION_REACH: Readonly<Record<string, Reach>> = {
  docker: { notifications: ['docker-down', 'container-stopped', 'container-unhealthy'], overview: ['containers'] },
  glances: MACHINE, netdata: MACHINE, beszel: MACHINE, prometheus: MACHINE, lhm: MACHINE, homeassistant: MACHINE, custom: MACHINE,
  proxmox: {
    notifications: [...MACHINE.notifications, 'proxmox-node', 'proxmox-guest', 'proxmox-storage', 'proxmox-disk', 'proxmox-update', 'proxmox-failed', 'proxmox-late'],
    overview: [...MACHINE.overview, 'guests'],
  },
  tailscale: MESH, headscale: MESH,
  gluetun: { notifications: ['vpn-down'], overview: ALREADY },
  nut: UPS, apcupsd: UPS,
  pihole: DNS, adguard: DNS, technitium: DNS,
  syncthing: { notifications: ['sync-failed'], overview: ALREADY },
  speedtest: { notifications: 'Speedtest Tracker warns by itself below the speeds set in it, which NasDash does not know.', overview: 'A test every few hours says little of now; the latency has its figure.' },
  uptimekuma: { notifications: ['monitor-down'], overview: ['monitors'] },
  wud: { notifications: ['container-update'], overview: ['updates'] },
  caddy: PROXY, npm: PROXY, traefik: PROXY,
  sonarr: MEDIA_APP, radarr: MEDIA_APP, lidarr: MEDIA_APP,
  prowlarr: { notifications: ['media-app', 'indexer-down'], overview: ALREADY },
  qbittorrent: DOWNLOADS, transmission: DOWNLOADS, deluge: DOWNLOADS, sabnzbd: DOWNLOADS, nzbget: DOWNLOADS,
  seerr: { notifications: ['request-waiting'], overview: ['requests'] },
  crafty: GAMES, minecraft: GAMES,
  ntfy: MESSAGES, gotify: MESSAGES,
  jellyfin: LEISURE, emby: LEISURE, plex: LEISURE, navidrome: LEISURE, audiobookshelf: LEISURE, kavita: LEISURE, komga: LEISURE, romm: LEISURE,
  immich: LEISURE, photoprism: LEISURE, piwigo: LEISURE, librephotos: LEISURE,
  tmdb: { notifications: 'A public catalogue asked for posters and dates: not part of the installation.', overview: 'A public catalogue asked for posters and dates: not part of the installation.' },
  forgejo: FORGE, gitea: FORGE, github: FORGE, gitlab: FORGE,
  customapi: { notifications: 'NasDash does not know what the figures of a custom API mean, so it cannot say that one is wrong.', overview: 'Its figures only make sense under the names given in its widget.' },
  // Not an integration: the assistants let in by Settings → AI access.
  ai: { notifications: ['ai-request'], overview: 'What an assistant waits for shows over the page and in the bell until it is answered.' },
  // new:integration reach
};

const PIECE = { notifications: 'A piece of the page: it reads nothing that can go wrong.', overview: 'A piece of the page: it has no figure.' } satisfies Reach;
const PUBLIC = { notifications: 'Read from the internet for pleasure: no part of the installation is wrong when it changes.', overview: 'Read from the internet for pleasure: the overview is about the installation.' } satisfies Reach;
const OWN_TEXT = { notifications: 'Written by hand in NasDash: nothing is watched behind it.', overview: 'Written by hand in NasDash: there is no state to sum up.' } satisfies Reach;
const reads = (...integrations: string[]) => ({ reads: integrations });
const MACHINES = reads('glances', 'netdata', 'beszel', 'prometheus', 'proxmox', 'lhm', 'homeassistant', 'custom');
const ARR = ['sonarr', 'radarr', 'lidarr', 'prowlarr'], CLIENTS = ['qbittorrent', 'transmission', 'deluge', 'sabnzbd', 'nzbget'], VIDEO = ['jellyfin', 'emby', 'plex'], MUSIC = reads('navidrome', ...VIDEO), PHOTOS = reads('immich', 'photoprism', 'piwigo', 'librephotos');

/** By widget type: `reads` when everything it shows comes from integrations answered for above; otherwise what it brings itself. */
export const WIDGET_REACH: Readonly<Record<string, Reach | { reads: readonly string[] }>> = {
  'service-category': { notifications: ['service-down'], overview: ['services', 'categories', 'links'] },
  'service-ports': { notifications: 'A list of the ports in use; what stops answering is told by its service.', overview: ['ports'] },
  quickstats: { notifications: 'It is the overview: it shows what the others bring.', overview: 'It is the overview itself.' },
  devices: MACHINES, device: MACHINES, 'device-chart': MACHINES, storage: MACHINES, 'metric-cpu': MACHINES, 'metric-memory': MACHINES, 'metric-gpu': MACHINES, 'metric-temperature': MACHINES, 'metric-load': MACHINES, 'metric-network': MACHINES,
  terminal: { notifications: 'A tool opened by hand: nothing happens in it by itself.', overview: 'A tool opened by hand: it has no figure.' },
  dockercontainers: reads('docker'), 'docker-hosts': reads('docker'), 'docker-summary': reads('docker'), 'docker-container-list': reads('docker'), 'docker-explorer': reads('docker'),
  dockeractions: { notifications: 'Started by hand, and its result is said where it was started.', overview: 'Buttons to start something: there is no state to sum up.' },
  'container-updates': reads('wud'),
  proxmox: reads('proxmox'), 'proxmox-guests': reads('proxmox'), 'proxmox-guest': reads('proxmox'), 'proxmox-backups': reads('proxmox'),
  networkgraph: { notifications: 'The delay between this browser and NasDash: only someone looking at the page has it.', overview: ['latency'] },
  'network-tools': { notifications: 'Checks started by hand: nothing happens in it by itself.', overview: 'Checks started by hand: nothing to sum up.' },
  'network-topology': { notifications: 'A map drawn by hand; its machines and services are watched as such.', overview: 'A map drawn by hand; its machines and services are counted as such.' },
  tailscale: reads('tailscale', 'headscale'), vpn: reads('gluetun'), dns: reads('pihole', 'adguard', 'technitium'), ups: reads('nut', 'apcupsd'), speedtest: reads('speedtest'), syncthing: reads('syncthing'), uptime: reads('uptimekuma'),
  'proxy-domains': reads('caddy', 'npm', 'traefik'), 'proxy-certificates': reads('caddy', 'npm', 'traefik'),
  'media-nowplaying': reads(...VIDEO), 'media-recent': reads(...VIDEO), 'media-library': reads(...VIDEO),
  'media-upcoming': reads('sonarr', 'radarr', 'lidarr', 'tmdb'), 'media-queue': reads('sonarr', 'radarr', 'lidarr'), 'media-arr': reads(...ARR), 'media-indexers': reads('prowlarr'), 'media-downloads': reads(...CLIENTS), 'media-requests': reads('seerr'),
  'music-nowplaying': MUSIC, 'music-recent': MUSIC, 'music-library': MUSIC, 'music-top': MUSIC, 'music-playlists': MUSIC,
  photos: PHOTOS, 'photos-stats': PHOTOS,
  reading: reads('audiobookshelf', 'kavita', 'komga'), 'game-servers': reads('crafty', 'minecraft'), 'retro-library': reads('romm'), repositories: reads('forgejo', 'gitea', 'github', 'gitlab'), notifications: reads('ntfy', 'gotify'), customapi: reads('customapi'),
  rss: PUBLIC, markets: PUBLIC, quotes: PUBLIC, weather: PUBLIC, webpage: PUBLIC,
  calendar: { notifications: 'Reminders belong to the calendar application, which knows the alarms set for each event.', overview: ['event'] },
  clock: PIECE, spacer: PIECE, 'page-search': PIECE, 'page-menu': PIECE, 'page-actions': PIECE,
  notes: OWN_TEXT, todo: OWN_TEXT, countdown: OWN_TEXT, bookmarks: OWN_TEXT,
  'ai-note': reads('ai'), 'ai-requests': reads('ai'),
  // new:integration widget reach
};

/** What NasDash watches of itself. */
export const OWN_RULES: readonly RuleId[] = ['nasdash-backup'];
