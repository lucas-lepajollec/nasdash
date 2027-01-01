/**
 * How each widget can be set up, for an AI that arranges a page: the settings
 * of its own window that change what it looks like. A list holds its values
 * (the usual one first), `true` or `false` is a switch and where it stands, a
 * sentence says the rest. Colours, names of connections and what needs a person
 * are left out. `compose.test.ts` refuses a setting or a value no widget reads.
 */
export type WidgetOption = readonly string[] | boolean | string;
const PAGES = { gridMode: ['pages', 'scroll'], perPage: 'how many at a time: 4, 6, 8, 12 or 16', autoScroll: false } as const;
const COUNT = 'how many to show', RANGE = ['1h', '24h'] as const, DISPLAY = ['value', 'bar', 'ring', 'chart'] as const;
const CHART = { chartStyle: ['area', 'line', 'bars'], chartSize: ['medium', 'small', 'large'] } as const;
const DANGER = { dangerColor: 'the colour past the limit, #rrggbb', dangerOff: false } as const;
const METRICS = 'one by one: {"cpu": {"shown": true, "display": "ring", "danger": 85, "color": "#rrggbb"}}; among cpu, memory, gpu, temperature, load, network, disk';
const measure = (id: string, facets?: string) => ({ display: DISPLAY, range: RANGE, deviceIds: 'the machines to show: a list of ids (list_machines)', metrics: `its limit and its colour: {"${id}": {"danger": 85, "color": "#rrggbb"}}`, ...CHART, ...DANGER, ...(facets ? { facets } : {}) }) as const;
const SIZES = { valueParts: 'what is written, among percent, used, free, total' } as const;
const PARTS = 'the parts shown: a list, among ';

export const WIDGET_OPTIONS: Readonly<Record<string, Readonly<Record<string, WidgetOption>>>> = {
  'ai-note': { size: ['normal', 'large'] },
  quickstats: { main: ['state', 'services', 'machines', 'containers', 'storage'], display: ['line', 'tiles', 'list'], attention: true, items: 'the figures shown: services, machines, containers, storage, updates, downloads, temperature, guests, monitors, power, requests, blocked, latency, event, categories, links, ports', itemOrder: 'the same names, in the order wanted' },
  'service-ports': { display: ['chips', 'list', 'ticker'], sort: ['port', 'name'], names: true },
  clock: { design: ['inherit', 'default', 'minimal', 'glow', 'split'], align: ['left', 'center', 'right'] },
  weather: { style: ['inherit', 'minimal', 'currentOnly', 'default', 'extended'] },
  countdown: { mode: ['date', 'timer'], style: ['standard', 'large', 'animated'], label: 'what it counts down to', date: 'the day, as 2027-07-14', durations: 'for a timer: the lengths offered, in seconds' },
  todo: { hideDone: false, items: 'the tasks: [{"id": "a1", "text": "…", "done": false}]' },
  notes: { text: 'the note: "# " a heading, "- " a list, **bold**' },
  quotes: { style: ['literary', 'quill', 'calligraphy', 'pen', 'typewriter', 'modern'], align: ['center', 'left', 'right'], rotation: ['day', 'hour', 'load'], showAuthor: true },
  device: { deviceId: 'the machine: its id (list_machines)', display: DISPLAY, range: RANGE, metrics: METRICS, metricOrder: 'the measures in the order wanted', perMetricDisplay: 'true when each measure has its own display', ...SIZES, ...CHART, ...DANGER },
  devices: { selectedDeviceIds: 'the machines to show: a list of ids', display: DISPLAY, range: RANGE, metrics: METRICS, perMetricDisplay: 'true when each measure has its own display', ...SIZES, ...CHART, ...DANGER },
  'metric-cpu': measure('cpu', 'beside it, among temperature, load'), 'metric-memory': { ...measure('memory'), ...SIZES }, 'metric-gpu': measure('gpu', 'beside it, among temperature, vram'), 'metric-temperature': { ...measure('temperature'), temperaturePart: ['cpu', 'gpu'] },
  'metric-load': measure('load', 'beside it, among averages, cores'), 'metric-network': { ...measure('network', 'beside it: upload'), display: ['value', 'chart'] }, storage: { ...measure('disk'), ...SIZES },
  networkgraph: { stats: false },
  ups: { style: ['full', 'compact'], details: false, bar: true, runtime: true, shutdown: true, load: true, input: true, events: true },
  syncthing: { style: ['full', 'compact'], folders: ['all', 'active'], rate: true, devices: true, hiddenFolders: 'the ids of folders left out' },
  tailscale: { itemsPerPage: 'machines at a time, or "all"', autoScroll: false },
  'docker-hosts': { style: 'left out for one host; "list" shows every host at once', load: false, resources: false },
  'docker-container-list': { style: ['standard', 'compact'], visibleRows: 'rows before it scrolls: 4, 5, 6, 8, 10, 12, 16 or "all"', search: true, actions: true, autoScroll: false, sort: ['recent', 'name', 'state', 'cpu', 'memory'], state: ['all', 'running', 'stopped'], stack: 'only one stack: its name' },
  dockeractions: { display: ['list', 'buttons', 'icons'] },
  'container-updates': { digests: true, icons: true, hosts: 'the Docker hosts to show: a list of names' },
  proxmox: { counts: true, nodes: true, storage: true, tasks: true, hiddenStorages: 'the ids of storages left out' },
  'proxmox-guests': { style: ['standard', 'compact'], visibleRows: 'rows before it scrolls: 4, 6, 8, 10, 12, 16 or "all"', byNode: false, search: true, sort: ['name', 'id', 'state', 'cpu', 'memory', 'uptime'], state: ['all', 'running', 'stopped'], kind: ['all', 'vm', 'lxc'], tag: 'only one tag', node: 'only one server' },
  'proxmox-guest': { load: true, facts: true, snapshots: true, actions: true },
  'proxmox-backups': { onlyProblems: false, failures: true, late: 'days without a backup before it warns: 1, 2, 3, 7, 14 or 31' },
  terminal: { background: ['theme', 'dark'], height: 'pixels, 200 to 1200', containers: true },
  speedtest: { style: ['full', 'compact'], unit: ['bits', 'bytes'], chart: ['speed', 'ping', 'none'], count: 'how many tests back: 10 or 25', plan: 'the speed paid for, in Mb/s' },
  dns: { style: ['bars', 'chart', 'ring', 'compact', 'full'], sections: `${PARTS}stats, history, top`, figures: 'among queries, blocked, share, listed, clients, cached, recursive', topCount: 'how many names: 3, 5, 8 or 10' },
  vpn: { address: true, port: true, services: true },
  uptime: { style: ['full', 'compact'], problems: false, groups: true, choose: ['all', 'chosen'], monitors: 'when "chosen": the ids of the monitors', align: 'left out for columns, or "free"' },
  'proxy-domains': { style: ['list', 'machines', 'compact'], others: false },
  'proxy-certificates': { style: ['list', 'summary', 'tile'], rows: COUNT },
  'media-nowplaying': { history: ['rail', 'list', 'none'], size: ['medium', 'small', 'large'], count: COUNT },
  'media-recent': { display: ['posters', 'hero', 'grid', 'list'], size: ['medium', 'small', 'large'], count: COUNT, kinds: 'among movie, episode, album', rest: ['row', 'grid'] },
  'media-library': { display: ['shelves', 'text'], shelf: ['medium', 'small', 'large'], cover: ['random', 'newest', 'none'], counts: 'among movies, series, episodes, artists, albums, tracks, books', zeros: false },
  'media-upcoming': { display: ['feature', 'list', 'posters'], count: COUNT, days: 'how many days ahead', sources: 'in order, among arr (what is followed), library, external', downloaded: true },
  'media-requests': { filter: ['all', 'pending'], posters: true, counts: true, rows: COUNT },
  'media-downloads': { chart: true, items: 'downloads listed: 0 to 10' },
  'media-arr': { layout: ['tiles', 'rows'], figures: true, disks: true, health: true },
  'media-queue': { perPage: COUNT, summary: true, history: true },
  'media-indexers': { onlyFailing: false, count: COUNT, summary: true, chart: true, list: true },
  'game-servers': { players: true, motd: true, servers: 'the ids of the servers to show' },
  reading: { display: ['covers', 'list'], show: ['both', 'progress', 'recent'] },
  'retro-library': { display: ['covers', 'list'], show: ['both', 'recent', 'platforms'], recent: 'how many games, 2 to 24', shelves: 'how many consoles, 0 to 40', platformOrder: 'consoles in the order wanted, by id', hiddenPlatforms: 'consoles left out, by id' },
  'music-nowplaying': { count: COUNT, search: true, next: true },
  'music-recent': { display: ['grid', 'list'], content: ['added', 'albums', 'tracks', 'pages'], count: COUNT, pages: 'when content is "pages": among added, albums, tracks' },
  'music-top': { content: ['albums', 'tracks', 'pages'], count: COUNT, pages: 'when content is "pages": among albums, tracks' },
  'music-playlists': { count: COUNT },
  'music-library': { figures: true, genres: true, week: true },
  photos: { display: ['slideshow', 'grid', 'mosaic', 'strip'], mode: ['random', 'recent', 'favorites', 'memories'], count: COUNT, captions: true, auto: true, interval: 'seconds between two: 10, 30, 60 or 300', perPage: 'how many at a time, 2 to 24' },
  'photos-stats': { figures: true, storage: true, years: true, added: true, users: true },
  rss: { display: ['list', 'headlines', 'cards', 'magazine'], images: true, summaries: false, grouping: ['merged', 'tabs'], feedIds: 'the feeds to show: a list of ids (read_settings "feeds"); all when left out', ...PAGES },
  markets: { display: ['list', 'bars', 'chart', 'tiles', 'ticker'], range: ['1d', '5d', '1mo', '6mo', '1y'], symbolIds: 'the values to show: a list of ids (read_settings "markets"); all when left out', showName: true, sparkline: true, rangeSwitch: true, align: 'left out for columns, or "free"', ...PAGES },
  bookmarks: { display: ['tree', 'tiles', 'icons'], search: false, descriptions: false, newTab: true, rootId: 'one folder only: its id (read_settings "bookmarks")' },
  repositories: { show: ['both', 'activity', 'repositories'], commits: true, rows: 'how many, 3 to 40', forks: true, waiting: true },
  notifications: { style: ['full', 'compact', 'bubbles', 'timeline'], level: ['all', 'high'], rows: COUNT, text: ['short', 'full', 'none'], group: false, source: true, markNew: true },
  webpage: { url: 'the page shown: http:// or https://', height: 'pixels', title: true },
  spacer: { height: 'pixels, 20 to 1000' },
};

/** In one line each, for an AI to read. */
export const tellOptions = (type: string): Record<string, string> => Object.fromEntries(Object.entries(WIDGET_OPTIONS[type] ?? {}).map(([name, option]) => [name, typeof option === 'string' ? option : typeof option === 'boolean' ? `true or false (${option} unless set)` : `${option.join(' | ')} (the first unless set)`]));

/** What every widget has: its title, its place on the page is not a setting. */
const COMMON: readonly string[] = ['showTitle', 'titleInside', 'look', 'integrationId', 'categoryId'];
/** The settings of a widget an AI reads and writes: no other leaves, no other is written. */
export const optionsOf = (type: string): string[] => [...Object.keys(WIDGET_OPTIONS[type] ?? {}), ...COMMON];
/**
 * A setting that does not exist or whose value means nothing, before it is
 * written. Only what is documented here is written at all: some widgets also
 * keep things in their settings that a person trusts as their own.
 */
export function wrongOption(type: string, settings: Record<string, unknown>): string | undefined {
  const known = optionsOf(type), strange = Object.keys(settings).find(name => !known.includes(name));
  if (strange) return `${type} has no setting "${strange.slice(0, 40)}". It has: ${known.join(', ')}.`;
  for (const name of ['showTitle', 'titleInside']) if (settings[name] != null && typeof settings[name] !== 'boolean') return `"${name}" is true or false.`;
  for (const [name, option] of Object.entries(WIDGET_OPTIONS[type] ?? {})) {
    const value = settings[name];
    if (value === undefined || value === null) continue;
    if (Array.isArray(option) ? !option.includes(value) : typeof option === 'boolean' && typeof value !== 'boolean') return `"${name}" of ${type} is ${tellOptions(type)[name]}.`;
  }
  return undefined;
}
