import type { McpQuestion } from './asks';

/**
 * What an AI may be allowed to do in NasDash (browser-safe): the parts of the
 * installation, how far it may go in each, and what stays private whatever the
 * part. Everything starts closed: the feature is off, and a new access only
 * looks, at nothing private (docs/MCP.md).
 */

/**
 * How far an access goes in one area, each level holding the ones before it:
 * nothing, look, act once an administrator agreed each time, act alone.
 */
export const MCP_LEVELS = ['none', 'look', 'ask', 'act'] as const;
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
  // Its own voice: what it writes in its widget and asks a person. It touches nothing, so it is there from the start.
  { id: 'talk', group: 'nasdash', icon: 'MessageCircle', start: 'act' },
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
  { id: 'appearance', group: 'nasdash', icon: 'Palette', start: 'look' },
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
/** Never, or as the level says; `ask` and `act` only mean something for what acts. */
export type McpRule = 'never' | 'look' | 'ask' | 'act';
/** What bounds an access whatever it is allowed: its last day, how much it does, what it never touches. */
export interface McpLimits {
  /** When it stops by itself. */
  until?: number;
  /** Actions in an hour, agreed ones included. */
  hourly: number;
  /** Names it never acts on: containers, machines, pages… */
  keepOff: string[];
}
export const HOURLY = [5, 20, 60] as const;
export const startLimits = (): McpLimits => ({ hourly: 20, keepOff: [] });

export interface McpAccess {
  id: string;
  name: string;
  /** The computer it said it runs on, when it came in by itself. */
  machine?: string;
  /** The file it keeps its key in over there (`commands.ts`); none when the key was copied by hand. */
  handle?: string;
  levels: McpLevels;
  /** What it may see of the private kinds. */
  shows: McpPrivate[];
  /** Decided one by one (Detailed), over the level of the area: by `MCP_SIGHTS` or `MCP_ACTIONS` id. */
  rules: Record<string, McpRule>;
  limits: McpLimits;
  /** Kept, but turned away for now. */
  paused: boolean;
  /** The administrator who let it in: it never goes further than them, and stops with their account. */
  by: string;
  createdAt: number;
  usedAt?: number;
}

/** One thing an AI asked, kept for the administrator. */
export interface McpLogEntry {
  at: number;
  access: string;
  name: string;
  /** What was asked: a tool's name, or an action's id. */
  tool: string;
  detail?: string;
  /** `declined`: an administrator said no, or nobody answered in time. */
  outcome: 'ok' | 'refused' | 'failed' | 'declined';
  /** It changed something, rather than looked. */
  acted?: boolean;
  /** What it changed can be put back (`undo.ts`). */
  undo?: string;
}

/** One line of what a change comes to: what will be there, what will not, what moves. */
export interface McpChange { sign: '+' | '-' | '~'; /** A name, the key of one, or how many when they move. */ text: string }
/** Something that waits for an administrator: an action to agree to, questions to answer, an agent that wants in. */
export interface McpRequest {
  id: string;
  kind: 'deed' | 'question' | 'join';
  /** Who asks. */
  name: string;
  action?: string;
  detail?: string;
  changes?: readonly McpChange[];
  questions?: readonly McpQuestion[];
  machine?: string;
  at: number;
  until: number;
}
/** What an assistant wrote for the dashboard: a few words, and what stands out. */
export interface McpNote { access: string; name: string; at: number; text: string; points: { text: string; detail?: string; state: 'ok' | 'warn' | 'bad' }[] }

export interface McpSettings { enabled: boolean; accesses: McpAccess[]; log: McpLogEntry[]; requests: McpRequest[] }

/** Levels out of untrusted data: what is unknown or missing is closed. */
export function readLevels(value: unknown): McpLevels {
  const raw = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(MCP_AREAS.map(area => [area.id, levelsOf(area.id).includes(raw[area.id] as McpLevel) ? raw[area.id] : 'none'])) as McpLevels;
}
export const readShows = (value: unknown): McpPrivate[] => (Array.isArray(value) ? MCP_PRIVATE.filter(item => value.includes(item)) : []);

export const readLimits = (value: unknown): McpLimits => {
  const raw = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  return {
    hourly: (HOURLY as readonly unknown[]).includes(raw.hourly) ? raw.hourly as number : startLimits().hourly,
    keepOff: Array.isArray(raw.keepOff) ? [...new Set(raw.keepOff.filter((item): item is string => typeof item === 'string' && !!item.trim()).map(item => item.trim().slice(0, 80)))].slice(0, 40) : [],
    ...(typeof raw.until === 'number' && Number.isFinite(raw.until) && raw.until > 0 ? { until: raw.until } : {}),
  };
};

/* ---------- One by one ---------- */

/** What can be seen, piece by piece: the tools and the readings (`tools.ts`, `readings.ts`; the test keeps them the same). */
export interface McpSight { id: string; area: McpAreaId; needs?: McpPrivate; reads?: readonly string[] }
export const MCP_SIGHTS: readonly McpSight[] = [
  { id: 'list_services', area: 'services' },
  { id: 'list_machines', area: 'machines' },
  { id: 'machine_history', area: 'machines' },
  { id: 'power', area: 'machines', reads: ['nut', 'apcupsd'] },
  { id: 'list_containers', area: 'docker' },
  { id: 'container_logs', area: 'docker', needs: 'logs' },
  { id: 'docker_storage', area: 'docker' },
  { id: 'container_updates', area: 'docker', reads: ['wud'] },
  { id: 'proxmox', area: 'proxmox' },
  { id: 'proxmox_machine', area: 'proxmox' },
  { id: 'dns_blocking', area: 'network', reads: ['pihole', 'adguard', 'technitium'] },
  { id: 'vpn_tunnel', area: 'network', reads: ['gluetun'] },
  { id: 'private_network', area: 'network', reads: ['tailscale', 'headscale'] },
  { id: 'internet_speed', area: 'network', reads: ['speedtest'] },
  { id: 'uptime', area: 'network', reads: ['uptimekuma'] },
  { id: 'domains', area: 'network', needs: 'addresses', reads: ['caddy', 'npm', 'traefik'] },
  { id: 'recently_added', area: 'media', reads: ['jellyfin', 'emby', 'plex'] },
  { id: 'media_library', area: 'media', reads: ['jellyfin', 'emby', 'plex'] },
  { id: 'watching', area: 'media', needs: 'people', reads: ['jellyfin', 'emby', 'plex'] },
  { id: 'music_library', area: 'media', reads: ['navidrome', 'jellyfin', 'emby', 'plex'] },
  { id: 'listening', area: 'media', needs: 'people', reads: ['navidrome', 'jellyfin', 'emby', 'plex'] },
  { id: 'upcoming_releases', area: 'media', reads: ['sonarr', 'radarr', 'lidarr', 'tmdb'] },
  { id: 'import_queue', area: 'media', reads: ['sonarr', 'radarr', 'lidarr'] },
  { id: 'media_apps', area: 'media', reads: ['sonarr', 'radarr', 'lidarr', 'prowlarr'] },
  { id: 'indexers', area: 'media', reads: ['prowlarr'] },
  { id: 'media_requests', area: 'media', reads: ['seerr'] },
  { id: 'photo_library', area: 'media', reads: ['immich', 'photoprism', 'piwigo', 'librephotos'] },
  { id: 'reading', area: 'media', needs: 'people', reads: ['audiobookshelf', 'kavita', 'komga'] },
  { id: 'retro_games', area: 'media', reads: ['romm'] },
  { id: 'downloads', area: 'downloads' },
  { id: 'game_servers', area: 'games' },
  { id: 'file_sync', area: 'files', reads: ['syncthing'] },
  { id: 'repositories', area: 'files', reads: ['forgejo', 'gitea', 'github', 'gitlab'] },
  { id: 'personal_notes', area: 'personal' },
  { id: 'messages', area: 'personal', reads: ['ntfy', 'gotify'] },
  { id: 'list_alerts', area: 'alerts' },
  { id: 'show_dashboard', area: 'dashboard' },
  { id: 'list_widget_types', area: 'dashboard' },
  { id: 'show_appearance', area: 'appearance' },
  { id: 'nasdash_upkeep', area: 'upkeep' },
];

export interface McpAction {
  id: string;
  area: McpAreaId;
  reads?: readonly string[];
  /** It cuts something off, fills a disk, makes the server call an address or cannot be put back: an area left to act alone still asks for it, until it is set by itself. */
  careful?: true;
  /** Asked for each time, whatever is chosen. */
  always?: true;
}
/**
 * Everything an AI can do. What is not here cannot be done, whatever is
 * allowed: accounts, passwords, keys, connections, the terminal, this access,
 * style sheets, where notifications are sent, deleting containers, volumes or
 * backups, going back to a snapshot.
 */
export const MCP_ACTIONS = [
  { id: 'talk.note', area: 'talk' },
  { id: 'talk.ask', area: 'talk' },
  { id: 'docker.start', area: 'docker', reads: ['docker'] },
  { id: 'docker.restart', area: 'docker', reads: ['docker'] },
  { id: 'docker.stop', area: 'docker', reads: ['docker'], careful: true },
  { id: 'docker.update', area: 'docker', reads: ['wud'], careful: true },
  { id: 'docker.buttons', area: 'docker', reads: ['docker'], careful: true },
  { id: 'proxmox.start', area: 'proxmox' },
  { id: 'proxmox.reboot', area: 'proxmox', careful: true },
  { id: 'proxmox.shutdown', area: 'proxmox', careful: true },
  { id: 'proxmox.snapshot', area: 'proxmox', careful: true },
  { id: 'proxmox.backup', area: 'proxmox', careful: true },
  { id: 'network.speedtest', area: 'network', reads: ['speedtest'] },
  { id: 'network.dns', area: 'network', reads: ['pihole', 'adguard', 'technitium'], careful: true },
  { id: 'network.vpn', area: 'network', reads: ['gluetun'], careful: true },
  { id: 'media.request', area: 'media', reads: ['seerr'], careful: true },
  { id: 'downloads.pause', area: 'downloads' },
  { id: 'downloads.resume', area: 'downloads' },
  { id: 'games.start', area: 'games', reads: ['crafty'] },
  { id: 'games.restart', area: 'games', reads: ['crafty'], careful: true },
  { id: 'games.stop', area: 'games', reads: ['crafty'], careful: true },
  { id: 'personal.event', area: 'personal' },
  { id: 'alerts.mute', area: 'alerts', careful: true },
  { id: 'alerts.rules', area: 'alerts', careful: true },
  { id: 'dashboard.page', area: 'dashboard' },
  { id: 'dashboard.compose', area: 'dashboard' },
  { id: 'dashboard.widget', area: 'dashboard' },
  { id: 'dashboard.remove', area: 'dashboard', careful: true },
  { id: 'dashboard.settings', area: 'dashboard' },
  { id: 'dashboard.map', area: 'dashboard' },
  // Whatever puts an address on the dashboard: a feed, a link, a page shown in a widget, a node of the map.
  { id: 'dashboard.links', area: 'dashboard', careful: true },
  { id: 'dashboard.service', area: 'dashboard', careful: true },
  { id: 'dashboard.editService', area: 'dashboard', careful: true },
  { id: 'dashboard.removeService', area: 'dashboard', always: true },
  { id: 'dashboard.deletePage', area: 'dashboard', always: true },
  { id: 'appearance.theme', area: 'appearance' },
  { id: 'appearance.apply', area: 'appearance' },
  { id: 'appearance.look', area: 'appearance' },
  { id: 'upkeep.backup', area: 'upkeep', careful: true },
  { id: 'upkeep.tasks', area: 'upkeep', careful: true },
] as const satisfies readonly McpAction[];
export type McpActionId = (typeof MCP_ACTIONS)[number]['id'];
export const actionOf = (id: string): McpAction | undefined => (MCP_ACTIONS as readonly McpAction[]).find(action => action.id === id);
export const areaActs = (area: McpAreaId) => MCP_ACTIONS.some(action => action.area === area);
/** The levels that mean something in an area: where nothing can be done, looking is the last; a voice is given or not. */
export const levelsOf = (area: McpAreaId): readonly McpLevel[] => (area === 'talk' ? ['none', 'act'] : areaActs(area) ? MCP_LEVELS : ['none', 'look']);

type Allowed = Pick<McpAccess, 'levels' | 'shows' | 'rules'>;
/** Whether something is seen: as chosen for it, or as its area says; never without the private kind it is made of. */
export function sees({ levels, shows, rules }: Allowed, sight: Pick<McpSight, 'id' | 'area' | 'needs'>): boolean {
  if (sight.needs && !shows.includes(sight.needs)) return false;
  return Object.prototype.hasOwnProperty.call(rules, sight.id) ? rules[sight.id] !== 'never' : reaches(levels[sight.area], 'look');
}
/** How an action is answered: never, after an agreement, or at once. */
export function mayDo({ levels, rules }: Pick<Allowed, 'levels' | 'rules'>, action: McpAction): 'never' | 'ask' | 'act' {
  const own = Object.prototype.hasOwnProperty.call(rules, action.id) ? rules[action.id] : undefined, level = levels[action.area];
  const chosen = own === 'never' || own === 'look' ? 'never' : own ?? (level === 'act' ? (action.careful ? 'ask' : 'act') : level === 'ask' ? 'ask' : 'never');
  return chosen === 'act' && action.always ? 'ask' : chosen;
}
/** Rules out of untrusted data; one that says the same as its area is kept: the area may change. */
export function readRules(value: unknown): Record<string, McpRule> {
  const raw = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  return Object.fromEntries([
    ...MCP_SIGHTS.flatMap(sight => (raw[sight.id] === 'never' || raw[sight.id] === 'look' ? [[sight.id, raw[sight.id]]] : [])),
    ...MCP_ACTIONS.flatMap(action => (raw[action.id] === 'never' || raw[action.id] === 'ask' || (raw[action.id] === 'act' && !('always' in action)) ? [[action.id, raw[action.id]]] : [])),
  ]) as Record<string, McpRule>;
}

/* ---------- In one choice ---------- */

export const MCP_PROFILES = ['talk', 'look', 'ask', 'act'] as const;
export type McpProfile = (typeof MCP_PROFILES)[number];
/** The simple choice: only a voice, or the same level everywhere it means something. Personal things follow the private ones. */
export function profileLevels(profile: McpProfile, privately: boolean): McpLevels {
  return Object.fromEntries(MCP_AREAS.map(({ id }) => [id, id === 'talk' ? 'act' : profile === 'talk' || (id === 'personal' && !privately) ? 'none' : areaActs(id) ? profile : 'look'])) as McpLevels;
}
/** The simple choice an access comes to, or nothing when it was set finer than that. */
export function profileOf({ levels, shows, rules }: Allowed): { profile: McpProfile; privately: boolean } | undefined {
  if (Object.keys(rules).length || (shows.length && shows.length < MCP_PRIVATE.length)) return undefined;
  const privately = shows.length > 0;
  // Nothing is seen, so nothing private is: the two would be the same.
  if (privately && MCP_AREAS.every(area => levels[area.id] === profileLevels('talk', false)[area.id])) return undefined;
  const profile = MCP_PROFILES.find(item => { const wanted = profileLevels(item, privately); return MCP_AREAS.every(area => levels[area.id] === wanted[area.id]); });
  return profile && { profile, privately };
}
