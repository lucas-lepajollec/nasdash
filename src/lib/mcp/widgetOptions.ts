/**
 * How each widget can be set up, for an AI that arranges a page: the settings
 * of its own window that change what it looks like. A list holds its values
 * (the usual one first), `true` or `false` is a switch and where it stands, a
 * sentence says the rest. Colours, names of connections and what needs a person
 * are left out. `compose.test.ts` refuses a setting or a value no widget reads.
 */
export type WidgetOption = readonly string[] | boolean | string;
const PAGES = { gridMode: ['pages', 'scroll'], perPage: 'how many at a time: 4, 6, 8, 12 or 16', autoScroll: false } as const;
const MEASURE = { display: ['value', 'bar', 'ring', 'chart'], range: ['1h', '24h'], deviceIds: 'the machines to show: a list of ids (list_machines)' } as const;
const COUNT = 'how many to show';

export const WIDGET_OPTIONS: Readonly<Record<string, Readonly<Record<string, WidgetOption>>>> = {
  'ai-note': { size: ['normal', 'large'] },
  quickstats: { main: ['state', 'services', 'machines', 'containers', 'storage'], display: ['line', 'tiles', 'list'], attention: true, items: 'the figures shown, in order: services, machines, containers, storage, updates, downloads, temperature, guests, monitors, power, requests, blocked, latency, event, categories, links, ports' },
  'service-ports': { display: ['chips', 'list', 'ticker'], sort: ['port', 'name'], names: true },
  clock: { design: ['inherit', 'default', 'minimal', 'glow', 'split'], align: ['left', 'center', 'right'] },
  weather: { style: ['inherit', 'minimal', 'currentOnly', 'default', 'extended'] },
  countdown: { mode: ['date', 'timer'], style: ['standard', 'large', 'animated'], label: 'what it counts down to', date: 'the day, as 2027-07-14' },
  todo: { hideDone: false, items: 'the tasks: [{"id": "a1", "text": "…", "done": false}]' },
  notes: { text: 'the note: "# " a heading, "- " a list, **bold**' },
  quotes: { style: ['literary', 'quill', 'calligraphy', 'pen', 'typewriter', 'modern'], align: ['center', 'left', 'right'], rotation: ['day', 'hour', 'load'], showAuthor: true },
  device: { deviceId: 'the machine: its id (list_machines)', display: ['value', 'bar', 'ring', 'chart'], range: ['1h', '24h'] },
  devices: { selectedDeviceIds: 'the machines to show: a list of ids', display: ['value', 'bar', 'ring', 'chart'] },
  'metric-cpu': MEASURE, 'metric-memory': MEASURE, 'metric-gpu': MEASURE, 'metric-temperature': MEASURE, 'metric-load': MEASURE, 'metric-network': { ...MEASURE, display: ['value', 'chart'] }, storage: MEASURE,
  ups: { style: ['full', 'compact'], details: false },
  syncthing: { style: ['full', 'compact'], folders: ['all', 'active'], rate: true, devices: true },
  'docker-hosts': { style: 'left out for one host; "list" shows every host at once' },
  'docker-container-list': { style: ['standard', 'compact'], visibleRows: 'rows before it scrolls: 4, 5, 6, 8, 10, 12, 16 or "all"', search: true, actions: true },
  dockeractions: { display: ['list', 'buttons', 'icons'] },
  'container-updates': { digests: true, icons: true },
  proxmox: { counts: true, nodes: true, storage: true, tasks: true },
  'proxmox-guests': { style: ['standard', 'compact'], visibleRows: 'rows before it scrolls: 4, 6, 8, 10, 12, 16 or "all"', byNode: false, search: true },
  'proxmox-backups': { onlyProblems: false, failures: true },
  dns: { style: ['bars', 'chart', 'ring', 'compact', 'full'], sections: 'the parts shown, among stats, history, top' },
  vpn: { address: true, port: true, services: true },
  uptime: { style: ['full', 'compact'], problems: false, groups: true },
  'proxy-domains': { style: ['list', 'machines', 'compact'] },
  'proxy-certificates': { style: ['list', 'summary', 'tile'], rows: COUNT },
  'media-nowplaying': { history: ['rail', 'list', 'none'], size: ['medium', 'small', 'large'], count: COUNT },
  'media-recent': { display: ['posters', 'hero', 'grid', 'list'], size: ['medium', 'small', 'large'], count: COUNT, kinds: 'among movie, episode, album' },
  'media-library': { display: ['shelves', 'text'], shelf: ['medium', 'small', 'large'], cover: ['random', 'newest', 'none'] },
  'media-upcoming': { display: ['feature', 'list', 'posters'], count: COUNT, days: 'how many days ahead' },
  'media-requests': { filter: ['all', 'pending'], posters: true, counts: true, rows: COUNT },
  'media-downloads': { chart: true },
  'media-arr': { layout: ['tiles', 'rows'] },
  'media-queue': { perPage: COUNT, summary: true, history: true },
  'media-indexers': { onlyFailing: false, count: COUNT },
  'game-servers': { players: true, motd: true },
  reading: { display: ['covers', 'list'], show: ['both', 'progress', 'recent'] },
  'retro-library': { display: ['covers', 'list'], show: ['both', 'recent', 'platforms'] },
  'music-nowplaying': { count: COUNT },
  'music-recent': { display: ['grid', 'list'], content: ['added', 'albums', 'tracks', 'pages'], count: COUNT },
  'music-top': { content: ['albums', 'tracks', 'pages'], count: COUNT },
  'music-playlists': { count: COUNT },
  'music-library': { figures: true, genres: true, week: true },
  photos: { display: ['slideshow', 'grid', 'mosaic', 'strip'], mode: ['random', 'recent', 'favorites', 'memories'], count: COUNT, captions: true },
  'photos-stats': { figures: true, storage: true, years: true, added: true },
  rss: { display: ['list', 'headlines', 'cards', 'magazine'], images: true, summaries: false, ...PAGES },
  markets: { display: ['list', 'bars', 'chart', 'tiles', 'ticker'], range: ['1d', '5d', '1mo', '6mo', '1y'], ...PAGES },
  bookmarks: { display: ['tree', 'tiles', 'icons'], search: false, descriptions: false },
  repositories: { show: ['both', 'activity', 'repositories'], commits: true },
  notifications: { style: ['full', 'compact', 'bubbles', 'timeline'], level: ['all', 'high'], rows: COUNT },
  spacer: { height: 'pixels, 20 to 1000' },
};

/** In one line each, for an AI to read. */
export const tellOptions = (type: string): Record<string, string> => Object.fromEntries(Object.entries(WIDGET_OPTIONS[type] ?? {}).map(([name, option]) => [name, typeof option === 'string' ? option : typeof option === 'boolean' ? `true or false (${option} unless set)` : `${option.join(' | ')} (the first unless set)`]));

/** A setting whose value means nothing, before it is written and silently ignored. */
export function wrongOption(type: string, settings: Record<string, unknown>): string | undefined {
  for (const [name, option] of Object.entries(WIDGET_OPTIONS[type] ?? {})) {
    const value = settings[name];
    if (value === undefined || value === null) continue;
    if (Array.isArray(option) ? !option.includes(value) : typeof option === 'boolean' && typeof value !== 'boolean') return `"${name}" of ${type} is ${tellOptions(type)[name]}.`;
  }
  return undefined;
}
