import musicPlaylists from './music-playlists/view';
import musicTop from './music-top/view';
import musicLibrary from './music-library/view';
import musicRecent from './music-recent/view';
import musicNowPlaying from './music-nowplaying/view';
import type { ComponentType } from 'react';
import calendar from './calendar/view';
import clock from './clock/view';
import device from './device/view';
import deviceChart from './device-chart/view';
import devices from './devices/view';
import metricCpu from './metric-cpu/view';
import metricMemory from './metric-memory/view';
import metricGpu from './metric-gpu/view';
import metricTemperature from './metric-temperature/view';
import metricLoad from './metric-load/view';
import metricNetwork from './metric-network/view';
import dockerContainerList from './docker-container-list/view';
import dockerExplorer from './docker-explorer/view';
import dockerHosts from './docker-hosts/view';
import dockerSummary from './docker-summary/view';
import dockeractions from './dockeractions/view';
import dockercontainers from './dockercontainers/view';
import networkTools from './network-tools/view';
import networkTopology from './network-topology/view';
import networkgraph from './networkgraph/view';
import quickstats from './quickstats/view';
import serviceCategory from './service-category/view';
import servicePorts from './service-ports/view';
import spacer from './spacer/view';
import storage from './storage/view';
import tailscale from './tailscale/view';
import weather from './weather/view';
import quotes from './quotes/view';
import photos from './photos/view';
import photosStats from './photos-stats/view';
import bookmarks from './bookmarks/view';
import customapi from './customapi/view';
import mediaNowPlaying from './media-nowplaying/view';
import mediaRecent from './media-recent/view';
import mediaLibrary from './media-library/view';
import mediaUpcoming from './media-upcoming/view';
import mediaQueue from './media-queue/view';
import mediaDownloads from './media-downloads/view';
import mediaIndexers from './media-indexers/view';
import mediaArr from './media-arr/view';
import rss from './rss/view';
import markets from './markets/view';
import dns from './dns/view';
import vpn from './vpn/view';
import ups from './ups/view';
import syncthing from './syncthing/view';
import speedtest from './speedtest/view';
import containerUpdates from './container-updates/view';
import aiNote from './ai-note/view';
import aiRequests from './ai-requests/view';
import notes from './notes/view';
import terminal from './terminal/view';
import todo from './todo/view';
import countdown from './countdown/view';
import webpage from './webpage/view';
import uptimekumaView from './uptime/view';
import seerrView from './media-requests/view';
import ntfyView from './notifications/view';
import audiobookshelfView from './reading/view';
import craftyView from './game-servers/view';
import rommView from './retro-library/view';
import forgejoView from './repositories/view';
import proxyDomainsView from './proxy-domains/view';
import proxyCertificatesView from './proxy-certificates/view';
import proxmoxView from './proxmox/view';
import proxmoxGuestsView from './proxmox-guests/view';
import proxmoxBackupsView from './proxmox-backups/view';
import proxmoxGuestView from './proxmox-guest/view';
// new:integration views
import pageSearch from './page-search/view';
import pageMenu from './page-menu/view';
import pageActions from './page-actions/view';
import type { WidgetViewProps } from './types';

/**
 * Display of every widget type (client side), by type. Keep in sync with
 * `definitions.ts`: a test checks that each definition has a view here.
 */
export const WIDGET_VIEWS: Readonly<Record<string, ComponentType<WidgetViewProps>>> = {
  'service-category': serviceCategory,
  'service-ports': servicePorts,
  'quickstats': quickstats,
  'devices': devices,
  'device': device,
  'device-chart': deviceChart,
  'storage': storage,
  'metric-cpu': metricCpu,
  'metric-memory': metricMemory,
  'metric-gpu': metricGpu,
  'metric-temperature': metricTemperature,
  'metric-load': metricLoad,
  'metric-network': metricNetwork,
  'dockercontainers': dockercontainers,
  'dockeractions': dockeractions,
  'docker-hosts': dockerHosts,
  'docker-summary': dockerSummary,
  'docker-container-list': dockerContainerList,
  'docker-explorer': dockerExplorer,
  'networkgraph': networkgraph,
  'tailscale': tailscale,
  'network-tools': networkTools,
  'network-topology': networkTopology,
  'dns': dns,
  'vpn': vpn,
  'ups': ups,
  'syncthing': syncthing,
  'speedtest': speedtest,
  'container-updates': containerUpdates,
  'ai-note': aiNote,
  'ai-requests': aiRequests,
  'notes': notes,
  'terminal': terminal,
  'todo': todo,
  'countdown': countdown,
  'webpage': webpage,
  'uptime': uptimekumaView,
  'media-requests': seerrView,
  'notifications': ntfyView,
  'reading': audiobookshelfView,
  'game-servers': craftyView,
  'retro-library': rommView,
  'repositories': forgejoView,
  'proxy-domains': proxyDomainsView,
  'proxy-certificates': proxyCertificatesView,
  'proxmox': proxmoxView,
  'proxmox-guests': proxmoxGuestsView,
  'proxmox-guest': proxmoxGuestView,
  'proxmox-backups': proxmoxBackupsView,
  // new:integration view entries
  'rss': rss,
  'markets': markets,
  'quotes': quotes,
  'photos': photos,
  'photos-stats': photosStats,
  'bookmarks': bookmarks,
  'customapi': customapi,
  'media-nowplaying': mediaNowPlaying,
  'media-recent': mediaRecent,
  'media-library': mediaLibrary,
  'music-playlists': musicPlaylists,
  'music-top': musicTop,
  'music-library': musicLibrary,
  'music-recent': musicRecent,
  'music-nowplaying': musicNowPlaying,
  'media-upcoming': mediaUpcoming,
  'media-queue': mediaQueue,
  'media-downloads': mediaDownloads,
  'media-indexers': mediaIndexers,
  'media-arr': mediaArr,
  'clock': clock,
  'calendar': calendar,
  'weather': weather,
  'spacer': spacer,
  'page-search': pageSearch,
  'page-menu': pageMenu,
  'page-actions': pageActions,
};
