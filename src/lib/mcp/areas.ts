/**
 * What an AI may be allowed to do in NasDash (browser-safe): the parts of the
 * installation, how far it may go in each, and what stays private whatever the
 * part. Everything starts closed: the feature is off, and a new access only
 * looks, at nothing private (docs/MCP.md).
 */

/** How far an access goes in one area, each level holding the ones before it. */
export const MCP_LEVELS = ['none', 'look'] as const;
export type McpLevel = (typeof MCP_LEVELS)[number];
export const reaches = (level: McpLevel | undefined, wanted: McpLevel) => MCP_LEVELS.indexOf(level ?? 'none') >= MCP_LEVELS.indexOf(wanted);

export interface McpArea {
  id: string;
  group: 'homelab' | 'nasdash';
  /** `lucide:` name. */
  icon: string;
  /** What feeds it: listed only once one of these is connected (`inUse.ts`). Left out, it is always there. */
  reads?: readonly string[];
  /** A new access starts with this. */
  start: McpLevel;
}

const MACHINES = ['glances', 'netdata', 'beszel', 'prometheus', 'proxmox', 'lhm', 'homeassistant', 'custom', 'nut', 'apcupsd'];
export const MCP_AREAS = [
  { id: 'services', group: 'homelab', icon: 'LayoutGrid', start: 'look' },
  { id: 'machines', group: 'homelab', icon: 'Server', reads: MACHINES, start: 'look' },
  { id: 'docker', group: 'homelab', icon: 'Container', reads: ['docker', 'wud'], start: 'look' },
  { id: 'proxmox', group: 'homelab', icon: 'ServerCog', reads: ['proxmox'], start: 'look' },
  { id: 'network', group: 'homelab', icon: 'Network', reads: ['pihole', 'adguard', 'technitium', 'gluetun', 'tailscale', 'headscale', 'speedtest', 'uptimekuma', 'caddy', 'npm', 'traefik'], start: 'look' },
  { id: 'media', group: 'homelab', icon: 'Clapperboard', reads: ['jellyfin', 'emby', 'plex', 'navidrome', 'sonarr', 'radarr', 'lidarr', 'prowlarr', 'seerr', 'tmdb', 'immich', 'photoprism', 'piwigo', 'librephotos', 'audiobookshelf', 'kavita', 'komga', 'romm'], start: 'look' },
  { id: 'downloads', group: 'homelab', icon: 'Download', reads: ['qbittorrent', 'transmission', 'deluge', 'sabnzbd', 'nzbget'], start: 'look' },
  { id: 'games', group: 'homelab', icon: 'Gamepad2', reads: ['crafty', 'minecraft'], start: 'look' },
  { id: 'files', group: 'homelab', icon: 'FolderSync', reads: ['syncthing', 'forgejo', 'gitea', 'github', 'gitlab'], start: 'look' },
  { id: 'personal', group: 'homelab', icon: 'CalendarHeart', start: 'none' },
  { id: 'alerts', group: 'nasdash', icon: 'Bell', start: 'look' },
  { id: 'dashboard', group: 'nasdash', icon: 'LayoutDashboard', start: 'look' },
  { id: 'upkeep', group: 'nasdash', icon: 'Wrench', start: 'look' },
] as const satisfies readonly McpArea[];
export type McpAreaId = (typeof MCP_AREAS)[number]['id'];
export const isMcpArea = (value: unknown): value is McpAreaId => MCP_AREAS.some(area => area.id === value);

/** Kept from the AI in every area until allowed, one by one. */
export const MCP_PRIVATE = ['addresses', 'people', 'logs'] as const;
export type McpPrivate = (typeof MCP_PRIVATE)[number];

export type McpLevels = Record<McpAreaId, McpLevel>;
export const startLevels = (): McpLevels => Object.fromEntries(MCP_AREAS.map(area => [area.id, area.start])) as McpLevels;

/** One AI (or one tool) let in: its own key, its own limits. */
export interface McpAccess {
  id: string;
  name: string;
  levels: McpLevels;
  /** What it may see of the private kinds. */
  shows: McpPrivate[];
  /** Kept, but turned away for now. */
  paused: boolean;
  /** The administrator who let it in: it never goes further than them, and stops with their account. */
  by: string;
  createdAt: number;
  usedAt?: number;
}

/** One thing an AI asked, kept for the administrator. */
export interface McpLogEntry { at: number; access: string; name: string; tool: string; detail?: string; outcome: 'ok' | 'refused' | 'failed' }

export interface McpSettings { enabled: boolean; accesses: McpAccess[]; log: McpLogEntry[] }

/** Levels out of untrusted data: what is unknown or missing is closed. */
export function readLevels(value: unknown): McpLevels {
  const raw = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(MCP_AREAS.map(area => [area.id, MCP_LEVELS.includes(raw[area.id] as McpLevel) ? raw[area.id] : 'none'])) as McpLevels;
}
export const readShows = (value: unknown): McpPrivate[] => (Array.isArray(value) ? MCP_PRIVATE.filter(item => value.includes(item)) : []);
