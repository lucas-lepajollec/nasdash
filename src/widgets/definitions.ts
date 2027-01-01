import musicPlaylists from './music-playlists/definition';
import musicTop from './music-top/definition';
import musicLibrary from './music-library/definition';
import musicRecent from './music-recent/definition';
import musicNowPlaying from './music-nowplaying/definition';
import calendar from './calendar/definition';
import clock from './clock/definition';
import device from './device/definition';
import deviceChart from './device-chart/definition';
import devices from './devices/definition';
import metricCpu from './metric-cpu/definition';
import metricMemory from './metric-memory/definition';
import metricGpu from './metric-gpu/definition';
import metricTemperature from './metric-temperature/definition';
import metricLoad from './metric-load/definition';
import metricNetwork from './metric-network/definition';
import dockerContainerList from './docker-container-list/definition';
import dockerExplorer from './docker-explorer/definition';
import dockerHosts from './docker-hosts/definition';
import dockerSummary from './docker-summary/definition';
import dockeractions from './dockeractions/definition';
import dockercontainers from './dockercontainers/definition';
import networkTools from './network-tools/definition';
import networkTopology from './network-topology/definition';
import networkgraph from './networkgraph/definition';
import quickstats from './quickstats/definition';
import serviceCategory from './service-category/definition';
import servicePorts from './service-ports/definition';
import spacer from './spacer/definition';
import pageSearch from './page-search/definition';
import pageMenu from './page-menu/definition';
import pageActions from './page-actions/definition';
import storage from './storage/definition';
import tailscale from './tailscale/definition';
import weather from './weather/definition';
import quotes from './quotes/definition';
import photos from './photos/definition';
import photosStats from './photos-stats/definition';
import bookmarks from './bookmarks/definition';
import customapi from './customapi/definition';
import mediaNowPlaying from './media-nowplaying/definition';
import mediaRecent from './media-recent/definition';
import mediaLibrary from './media-library/definition';
import mediaUpcoming from './media-upcoming/definition';
import mediaQueue from './media-queue/definition';
import mediaDownloads from './media-downloads/definition';
import mediaIndexers from './media-indexers/definition';
import mediaArr from './media-arr/definition';
import rss from './rss/definition';
import markets from './markets/definition';
import dns from './dns/definition';
import vpn from './vpn/definition';
import ups from './ups/definition';
import syncthing from './syncthing/definition';
import speedtest from './speedtest/definition';
import containerUpdates from './container-updates/definition';
import aiNote from './ai-note/definition';
import aiRequests from './ai-requests/definition';
import notes from './notes/definition';
import terminal from './terminal/definition';
import todo from './todo/definition';
import countdown from './countdown/definition';
import webpage from './webpage/definition';
import uptimekumaWidget from './uptime/definition';
import seerrWidget from './media-requests/definition';
import ntfyWidget from './notifications/definition';
import audiobookshelfWidget from './reading/definition';
import craftyWidget from './game-servers/definition';
import rommWidget from './retro-library/definition';
import forgejoWidget from './repositories/definition';
import proxyDomainsWidget from './proxy-domains/definition';
import proxyCertificatesWidget from './proxy-certificates/definition';
import proxmoxWidget from './proxmox/definition';
import proxmoxGuestsWidget from './proxmox-guests/definition';
import proxmoxBackupsWidget from './proxmox-backups/definition';
import proxmoxGuestWidget from './proxmox-guest/definition';
// new:integration definitions
import type { WidgetDefinition } from './define';

/**
 * Every widget type, in library order (server-safe). Adding a widget:
 * create `src/widgets/<type>/definition.ts` and `view.tsx`, then add one line
 * here and one in `views.ts` (a test checks both lists match).
 */
export const WIDGET_DEFINITIONS: readonly WidgetDefinition[] = [
  // Services
  serviceCategory, servicePorts, quickstats,
  // System
  devices, device, deviceChart, storage, metricCpu, metricMemory, metricGpu, metricTemperature, metricLoad, metricNetwork, terminal,
  // Docker
  dockercontainers, dockeractions, dockerHosts, dockerSummary, dockerContainerList, dockerExplorer, containerUpdates,
  // Network
  networkgraph, tailscale, networkTools, networkTopology, dns, vpn, ups, speedtest, syncthing,
  // Content
  mediaNowPlaying, mediaRecent, mediaLibrary, mediaUpcoming, mediaQueue, mediaDownloads, mediaIndexers, mediaArr,
  // Music
  musicNowPlaying, musicRecent, musicLibrary, musicTop, musicPlaylists,
  // Content
  rss, markets, quotes, photos, photosStats, bookmarks, customapi, webpage,
  // Gadgets
  aiNote, aiRequests,
  clock, calendar, weather, notes, todo, countdown,
  // Integration kit widgets added by `npm run new:integration`
  uptimekumaWidget,
  seerrWidget,
  ntfyWidget,
  audiobookshelfWidget,
  craftyWidget,
  rommWidget,
  forgejoWidget,
  proxyDomainsWidget,
  proxyCertificatesWidget,
  proxmoxWidget, proxmoxGuestsWidget, proxmoxGuestWidget, proxmoxBackupsWidget,
  // new:integration widgets
  // Layout: the page header (search, menu, buttons), then the historical spacer
  pageSearch, pageMenu, pageActions,
  spacer,
];
