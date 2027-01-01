import { ACCENT_PRESENCES, FONTS, ICON_STYLES, LANGUAGES } from './choices';
import { isHex } from '@/lib/color';
import { readCustomThemes } from '@/lib/customThemes';
import { LEVELS, RULES, ruleOf, type NotificationSettings, type RuleId, type RuleSettings } from '@/lib/notifications/rules';
import { MENU_STYLES } from '@/lib/pages/menu';
import { BUTTONS_STYLES } from '@/lib/pages/buttons';
import { readPagesDocument } from '@/lib/pages/store';
import { BACKUP_SCHEDULES, TASK_LIMITS } from '@/lib/tasks';
import { listUploads } from '@/lib/uploads';
import { SCENE_WALLPAPERS, THEMED_WALLPAPERS } from '@/lib/wallpapers';
import type { Act } from './acts';
import type { McpActionId, McpChange } from './areas';
import type { Property, ToolContext } from './context';
import { ToolError } from './errors';
import { containersOf, hostsNamed } from './found';
import { ask } from './inside';
import { LISTS, listPart } from './lists';
import { MAP } from './map';
import { pageNamed, say, text } from './pages';
import { isIcon, line, listsOf, saveSettings, type Part, type Settings, type Values } from './part';
import { remember } from './undo';

/**
 * NasDash's own settings, for an AI that arranges it: what a person finds in
 * the settings window, one part at a time. A part says what it holds now and
 * how each value is written; what is changed is shown value by value to
 * whoever has to agree. What is never here: accounts, connections, files, style
 * sheets, where notifications go, and what an AI may do.
 */
/* ---------- One value at a time ---------- */
interface Field {
  /** Its name in the settings window. */
  label: string;
  how: string;
  now(settings: Settings, context: ToolContext): unknown;
  /** What is saved for it; `undefined` when the value means nothing. */
  save(value: unknown, context: ToolContext, settings: Settings): Partial<Settings> | undefined;
  /** As a person reads it. A switch is told by its name alone. */
  said?(value: unknown): string;
}
type Key = keyof Settings;
const number = (key: Key, label: string, min: number, max: number, usual: number, { unit = 'px', share = false, empty = false } = {}): Field => ({
  label, how: `${min} to ${max} ${unit}${empty ? ', or null to follow the computer' : ''}`, now: settings => { const value = settings[key] as number | null | undefined; return typeof value === 'number' ? Math.round(value * (share ? 100 : 1)) : empty ? null : usual; },
  save: value => (empty && value === null ? { [key]: null } : typeof value === 'number' && value >= min && value <= max ? { [key]: share ? value / 100 : Math.round(value) } : undefined), said: value => (value === null ? '–' : `${value} ${unit}`),
});
const choice = (key: Key, label: string, options: readonly string[], usual = options[0]): Field => ({ label, how: options.join(' | '), now: settings => settings[key] ?? usual, save: value => (options.includes(value as string) ? { [key]: value } : undefined) });
const flag = (key: Key, label: string, hides = false, usual = true): Field => ({ label, how: 'true or false', now: settings => (typeof settings[key] === 'boolean' ? settings[key] !== hides : usual), save: value => (typeof value === 'boolean' ? { [key]: value !== hides } : undefined) });
/** One of the shipped scenes, or a picture someone added: never an address. */
const pictures = () => listUploads('wallpapers').map(({ name }) => name);
const wallpaper = (key: 'backgroundImage' | 'mobileWallpaper', label: string, empty: string): Field => ({
  label, how: `${SCENE_WALLPAPERS.join(' | ')} (drawn in the colours of the theme), the name of an added picture, or "" for ${empty}`,
  now: settings => { const value = settings[key] ?? ''; return SCENE_WALLPAPERS.find(scene => value.includes(`/scenes/${scene}/`)) ?? (/^\/api\/(?:wallpapers|logos)\/([\w.-]+)$/.exec(value)?.[1] || (value ? 'another picture' : '')); },
  save: value => (value === '' ? { [key]: '' } : SCENE_WALLPAPERS.includes(value as never) ? { [key]: `/wallpapers/scenes/${value}/` } : pictures().includes(value as string) ? { [key]: `/api/wallpapers/${value}` } : undefined),
  said: value => (SCENE_WALLPAPERS.includes(value as never) ? `wallpaper.${value}` : text(value) || '–'),
});
const themed = (context: ToolContext, value: unknown) => readCustomThemes(context.config.settings?.customThemes).find(theme => theme.id === value || theme.name.toLowerCase() === text(value).toLowerCase())?.id ?? THEMED_WALLPAPERS.find(id => id === value);
const FONT_HOW = FONTS.join(' | ');

const LOOK: Record<string, Field> = {
  mode: { label: 'settings.calme.mode', how: 'dark | light, for NasDash\'s own theme: the others are one or the other', now: settings => settings.mode ?? 'dark', save: (value, _, settings) => ((value === 'dark' || value === 'light') && (settings.theme ?? 'nasdash') === 'nasdash' ? { mode: value } : undefined), said: value => `settings.calme.${value}` },
  accent: { label: 'settings.calme.accent', how: '#rrggbb over the theme\'s own, or ""', now: settings => settings.accentColor ?? '', save: value => (value === '' || isHex(value) ? { accentColor: value as string } : undefined), said: value => text(value) || 'settings.calme.accentTheme' },
  accentPresence: { ...choice('accentPresence', 'settings.calme.accentPresence', ACCENT_PRESENCES, 'balanced'), said: value => `settings.calme.accentPresence.${value}` },
  wallpaper: wallpaper('backgroundImage', 'settings.calme.wallpaperImage', 'none'),
  wallpaperColors: { label: 'settings.calme.wallpaperColors', how: 'for the shipped pictures: a shipped theme (show_appearance), or "" for the one worn', now: settings => settings.wallpaperTheme ?? '', save: value => (value === '' || THEMED_WALLPAPERS.includes(value as string) ? { wallpaperTheme: value as string } : undefined), said: value => text(value) || 'settings.calme.wallpaperAuto' },
  veil: number('wallpaperDim', 'settings.calme.veil', 0, 80, 0, { unit: '%', share: true }),
  cards: number('cardOpacity', 'settings.calme.opacity', 0, 100, 80, { unit: '%', share: true }),
  blur: number('surfaceBlur', 'settings.calme.blur', 0, 40, 0),
  corners: number('borderRadius', 'settings.calme.radius', 0, 24, 12),
  softEdges: number('softEdges', 'settings.calme.softEdges', 0, 32, 0),
  outlines: flag('hideOutlines', 'settings.calme.outlines', true),
  font: { label: 'settings.calme.font', how: FONT_HOW, now: settings => (settings.globalFont && settings.globalFont !== 'Outfit' ? settings.globalFont : settings.interfaceFont === 'sans' ? 'Outfit' : 'Geist Mono'), save: value => (!FONTS.includes(value as never) ? undefined : value === 'Outfit' || value === 'Geist Mono' ? { globalFont: 'Outfit', interfaceFont: value === 'Outfit' ? 'sans' : 'mono' } : { globalFont: value as string }) },
  icons: choice('emojiTheme', 'settings.calme.emojiStyle', ICON_STYLES),
  phoneWallpaper: wallpaper('mobileWallpaper', 'settings.calme.mobileWallpaper', 'the same'),
  phoneTheme: { label: 'settings.calme.mobileLook', how: 'a theme by name or id, or "" for the same', now: settings => settings.mobileTheme ?? '', save: (value, context) => { const id = value === '' ? '' : themed(context, value); return id === undefined ? undefined : { mobileTheme: id }; }, said: value => text(value) || '–' },
  phoneCards: { ...number('mobileCardOpacity', 'settings.calme.mobileLook', 0, 100, 80, { unit: '%', share: true, empty: true }) },
  phoneCorners: { ...number('mobileBorderRadius', 'settings.calme.mobileLook', 0, 24, 12, { empty: true }) },
};

const pageNames = (ids: readonly string[]) => ids.flatMap(id => readPagesDocument().pages.find(page => page.id === id)?.name ?? []);
const ordered = (settings: Settings) => { const ids = readPagesDocument().pages.map(page => page.id), kept = (settings.tabOrder ?? []).filter(id => ids.includes(id)); return [...kept, ...ids.filter(id => !kept.includes(id))]; };
/** Pages named in a list, as ids; an unknown one is said. */
const pagesIn = (value: unknown) => (Array.isArray(value) && value.length && value.every(item => typeof item === 'string') ? [...new Set((value as string[]).map(name => pageNamed(name).id))] : undefined);
type Menu = NonNullable<Settings['pageMenu']>;
const menu = (name: keyof Menu, label: string, how: string, usual: unknown, good: (value: unknown) => boolean): Field => ({ label, how, now: settings => settings.pageMenu?.[name] ?? usual, save: (value, _, settings) => (good(value) ? { pageMenu: { ...settings.pageMenu, [name]: value } } : undefined) });
const few = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 50;
const MAIN: Record<string, Field> = {
  language: { ...choice('uiLanguage', 'settings.languageTitle', LANGUAGES), now: settings => settings.uiLanguage ?? 'the browser\'s' },
  title: { label: 'mcp.part.title', how: 'the name of the dashboard, in the tab of the browser', now: settings => settings.title ?? '', save: value => (text(value) && text(value).length <= 60 ? { title: text(value) } : undefined) },
  pages: { label: 'pages.settings.listTitle', how: 'every page in the order wanted, by name: the first one is where the dashboard opens', now: settings => pageNames(ordered(settings)), save: (value, _, settings) => { const ids = pagesIn(value); return ids && { tabOrder: [...ids, ...ordered(settings).filter(id => !ids.includes(id))] }; } },
  menuStyle: menu('style', 'mcp.part.menu', MENU_STYLES.join(' | '), 'tabs', value => MENU_STYLES.includes(value as never)),
  menuIcons: menu('icons', 'pages.header.styleIcons', 'true or false', true, value => typeof value === 'boolean'),
  menuPerLine: menu('perRow', 'pages.header.perRow', 'a number, 0 for as many as fit', 0, few),
  menuShown: menu('maxPages', 'pages.header.shown', 'pages before "Others", 0 for all', 0, few),
  menuGroups: { label: 'pages.header.groups', how: '[{"name": "Lab", "pages": ["Docker", "Network"]}]: pages gathered under a name; [] for none', now: settings => (settings.pageMenu?.groups ?? []).map(group => ({ name: group.name, pages: pageNames(group.pages) })), save: (value, _, settings) => {
    if (!Array.isArray(value) || value.length > 20) return undefined;
    const groups = value.map((item: Values, index) => ({ id: `ai-${index + 1}`, name: text(item?.name).slice(0, 60), pages: pagesIn(item?.pages) ?? [] }));
    return groups.every(group => group.name && group.pages.length) ? { pageMenu: { ...settings.pageMenu, groups } } : undefined;
  }, said: value => (value as { name: string }[]).map(group => group.name).join(', ') || '–' },
  buttonsStyle: { label: 'mcp.part.buttons', how: BUTTONS_STYLES.join(' | '), now: settings => settings.pageButtons?.style ?? 'separate', save: (value, _, settings) => (BUTTONS_STYLES.includes(value as never) ? { pageButtons: { ...settings.pageButtons, style: value as never } } : undefined), said: value => `pages.buttons.style.${value}` },
  serviceDots: { ...choice('pingIndicatorMode', 'settings.calme.pingDots', ['standard_only', 'all', 'none']) },
  serviceLatency: { ...flag('showPingDetails', 'settings.services.underName', false, false), how: 'true: the response time under each service, rather than its address' },
  clockDesign: choice('clockDesign', 'widget.clock.name', ['default', 'minimal', 'glow', 'split']),
  timeZone: { label: 'Fuseau Horaire', how: 'such as Europe/Paris, or "" for the browser\'s', now: settings => settings.clockTimezone ?? '', save: value => { if (value === '') return { clockTimezone: '' }; try { new Intl.DateTimeFormat('en', { timeZone: text(value) }); return { clockTimezone: text(value) }; } catch { return undefined; } } },
  weatherStyle: choice('weatherWidgetStyle', 'widget.weather.name', ['default', 'currentOnly', 'minimal', 'extended']),
};

function fields(action: McpActionId, sight: string, about: string, all: Record<string, Field>, more: (context: ToolContext) => Values = () => ({})): Part {
  return {
    action, sight, about, how: Object.fromEntries(Object.entries(all).map(([name, field]) => [name, field.how])),
    now: context => ({ ...Object.fromEntries(Object.entries(all).map(([name, field]) => [name, field.now(context.config.settings, context)])), ...more(context) }),
    plan(context, values) {
      const changes: McpChange[] = [];
      let after: Partial<Settings> = {};
      for (const [name, value] of Object.entries(values)) {
        const field = own(all, name);
        if (!field) throw new ToolError(`There is no "${name}" here. There is: ${Object.keys(all).join(', ')}.`);
        const saved = field.save(value, context, { ...context.config.settings, ...after });
        if (!saved) throw new ToolError(`"${name}" is written: ${field.how}.`);
        after = { ...after, ...saved };
        changes.push(typeof value === 'boolean' ? { sign: value ? '+' : '-', text: field.label } : line(context, field.label, say(context, field.said?.(value) ?? (Array.isArray(value) ? value.join(', ') : String(value)))));
      }
      return { changes, run: async () => ({ result: 'Done.', undo: await saveSettings(context, after) }) };
    },
  };
}
const own = <T>(record: Readonly<Record<string, T>>, name: string): T | undefined => (Object.prototype.hasOwnProperty.call(record, name) ? record[name] : undefined);

/* ---------- Alerts ---------- */
async function notificationSettings(context: ToolContext): Promise<NotificationSettings> {
  const { GET } = await import('@/app/api/notifications/settings/route');
  return (await ask<{ settings: NotificationSettings }>(context.user, GET, '/api/notifications/settings')).settings;
}
/** The one that says an AI waits for an answer: an AI does not quieten it. */
const KEPT_RULE: RuleId = 'ai-request';
const ruleHow = (id: RuleId) => ['enabled', `level (${LEVELS.join(' | ')})`, ...ruleOf(id).parameters.map(({ id: name, choices }) => `${name} (${choices.join(', ')})`)].join(', ');
const ALERTS: Part = {
  action: 'alerts.rules', sight: 'list_alerts', about: 'what NasDash warns about, from which limit, and the quiet hours',
  how: { enabled: 'true or false: the whole bell', tellEnd: 'true: also say when a problem is over', quiet: '{"enabled", "from": "22:00", "to": "07:00", "timeZone"}', rules: Object.fromEntries(RULES.filter(rule => rule.id !== KEPT_RULE).map(({ id }) => [id, ruleHow(id)])) },
  async now(context) {
    const { enabled, tellEnd, quiet, rules } = await notificationSettings(context);
    return { enabled, tellEnd, quiet, rules: Object.fromEntries(RULES.filter(rule => rule.id !== KEPT_RULE).map(rule => [rule.id, { enabled: rule.on, level: rule.level, ...Object.fromEntries(rule.parameters.map(parameter => [parameter.id, parameter.default])), ...rules[rule.id] }])) };
  },
  async plan(context, values) {
    const wanted = (values.rules ?? {}) as Record<string, RuleSettings>, changes: McpChange[] = [];
    const strange = Object.keys(values).find(name => !['enabled', 'tellEnd', 'quiet', 'rules'].includes(name)) ?? Object.keys(wanted).find(id => id === KEPT_RULE || !RULES.some(rule => rule.id === id));
    if (strange) throw new ToolError(strange === KEPT_RULE ? 'Whether a person is told that an AI waits for them is theirs to choose.' : `There is no "${strange}" here: read_settings "alerts" lists them.`);
    for (const [name, label] of [['enabled', 'mcp.part.alerts'], ['tellEnd', 'notifications.settings.tellEnd']] as const) if (values[name] !== undefined) {
      if (typeof values[name] !== 'boolean') throw new ToolError(`"${name}" is true or false.`);
      changes.push({ sign: values[name] ? '+' : '-', text: label });
    }
    for (const [id, rule] of Object.entries(wanted) as [RuleId, RuleSettings][]) {
      const known = ruleOf(id), wrong = Object.entries(rule ?? {}).find(([name, value]) => !(name === 'enabled' ? typeof value === 'boolean' : name === 'level' ? LEVELS.includes(value as never) : known.parameters.some(parameter => parameter.id === name && parameter.choices.includes(value as number))));
      if (!rule || wrong) throw new ToolError(`"${id}" takes: ${ruleHow(id)}.`);
      const { enabled, ...rest } = rule, told = Object.entries(rest).map(([name, value]) => (name === 'level' ? say(context, `notifications.level.${value}`) : `${value} ${{ percent: '%', degrees: '°C', minutes: 'min' }[name] ?? say(context, 'mcp.change.days')}`));
      if (enabled !== undefined || !told.length) changes.push({ sign: enabled === false ? '-' : '+', text: `notifications.rule.${id}` });
      if (told.length) changes.push(line(context, `notifications.rule.${id}`, told.join(' · ')));
    }
    const quiet = values.quiet as Partial<NotificationSettings['quiet']> | undefined;
    if (quiet && (['from', 'to'] as const).some(name => quiet[name] !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(quiet[name])))) throw new ToolError('Hours are written 22:00.');
    if (quiet) changes.push(quiet.enabled === false ? { sign: '-', text: 'notifications.settings.quiet' } : line(context, 'notifications.settings.quiet', [quiet.from, quiet.to].filter(Boolean).join(' → ') || '✓'));
    return { changes, run: async () => {
      const before = await notificationSettings(context), { PUT } = await import('@/app/api/notifications/settings/route');
      const rules = { ...before.rules };
      for (const [id, rule] of Object.entries(wanted) as [RuleId, RuleSettings][]) rules[id] = { ...rules[id], ...rule };
      await ask(context.user, PUT, '/api/notifications/settings', { method: 'PUT', body: { settings: { ...before, ...(values.enabled === undefined ? {} : { enabled: values.enabled }), ...(values.tellEnd === undefined ? {} : { tellEnd: values.tellEnd }), rules, quiet: { ...before.quiet, ...quiet } } } });
      return { result: 'Done.', undo: remember({ kind: 'alerts', settings: before }) };
    } };
  },
};

/* ---------- Its own tasks ---------- */
const RHYTHM = { machines: 'monitoringSeconds', machinesUnwatched: 'idleMonitoringSeconds', services: 'pingSeconds' } as const;
const TASKS: Part = {
  action: 'upkeep.tasks', sight: 'nasdash_upkeep', about: 'how often NasDash reads the machines and the services, and its automatic backups',
  how: { ...Object.fromEntries(Object.entries(RHYTHM).map(([name, key]) => [name, `every how many seconds, ${TASK_LIMITS[key].min} to ${TASK_LIMITS[key].max}`])), backups: BACKUP_SCHEDULES.join(' | '), backupsKept: `how many, up to ${TASK_LIMITS.backupKeep.max}: never fewer than now` },
  now: ({ config }) => { const tasks = config.settings?.tasks ?? {}; return { ...Object.fromEntries(Object.entries(RHYTHM).map(([name, key]) => [name, tasks[key] ?? TASK_LIMITS[key].default])), backups: tasks.backupSchedule ?? 'off', backupsKept: tasks.backupKeep ?? TASK_LIMITS.backupKeep.default }; },
  plan(context, values) {
    const tasks: NonNullable<Settings['tasks']> = {}, changes: McpChange[] = [], kept = context.config.settings?.tasks?.backupKeep ?? TASK_LIMITS.backupKeep.default, schedule = context.config.settings?.tasks?.backupSchedule ?? 'off';
    for (const [name, value] of Object.entries(values)) {
      const key = own<(typeof RHYTHM)[keyof typeof RHYTHM]>(RHYTHM, name);
      if (key) {
        if (!Number.isInteger(value) || (value as number) < TASK_LIMITS[key].min || (value as number) > TASK_LIMITS[key].max) throw new ToolError(`"${name}" is a number of seconds, ${TASK_LIMITS[key].min} to ${TASK_LIMITS[key].max}.`);
        tasks[key] = value as number;
        changes.push(line(context, `mcp.task.${name}`, `${value} s`));
      } else if (name === 'backups') {
        if (!BACKUP_SCHEDULES.includes(value as never)) throw new ToolError(`"backups" is ${BACKUP_SCHEDULES.join(', ')}.`);
        // Losing the way back is for a person to choose.
        if (value === 'off' && schedule !== 'off') throw new ToolError('Stopping the automatic backups is for a person.');
        tasks.backupSchedule = value as never;
        changes.push(line(context, 'backups.automatic', say(context, `backups.${value}`)));
      } else if (name === 'backupsKept') {
        if (!Number.isInteger(value) || (value as number) < kept || (value as number) > TASK_LIMITS.backupKeep.max) throw new ToolError(`"backupsKept" is a number, ${kept} to ${TASK_LIMITS.backupKeep.max}: keeping fewer is for a person.`);
        tasks.backupKeep = value as number;
        changes.push(line(context, 'backups.keep', value as number));
      } else throw new ToolError(`There is no "${name}" here: read_settings "tasks".`);
    }
    return { changes, run: async () => ({ result: 'Done.', undo: await saveSettings(context, { tasks }) }) };
  },
};

/* ---------- The machines' names, the Docker buttons ---------- */
const MACHINES: Part = {
  // A machine under the name of another would be stopped in its place.
  action: 'dashboard.editService', sight: 'list_machines', about: 'the name and the icon of each machine',
  how: { '<name or id of a machine>': '{"name": "NAS", "icon": "lucide:Server"}' },
  now: ({ config }) => Object.fromEntries((config.devices ?? []).map(({ id, name, icon }) => [id, { name, icon }])),
  plan(context, values) {
    const devices = context.config.devices ?? [], done = Object.entries(values).map(([wanted, value]) => {
      const device = devices.find(item => item.id === wanted || item.name.toLowerCase() === wanted.toLowerCase()), { name, icon } = (value ?? {}) as Values;
      if (!device) throw new ToolError(`No machine named "${wanted}". Machines: ${devices.map(item => item.name).join(', ') || 'none'}.`);
      if ((!text(name) && !icon) || (icon !== undefined && !isIcon(icon))) throw new ToolError('Give {"name", "icon"}; an icon looks like lucide:Server.');
      return { device, after: { ...(text(name) ? { name: text(name).slice(0, 60) } : {}), ...(icon ? { icon: text(icon) } : {}) } };
    });
    return { touches: done.flatMap(({ device }) => [device.name, device.id]), changes: done.map(({ device, after }) => ({ sign: '+', text: after.name ? `${device.name} → ${after.name}` : device.name })), run: async () => {
      const { PUT } = await import('@/app/api/config/route');
      for (const { device, after } of done) await ask(context.user, PUT, '/api/config', { method: 'PUT', body: { type: 'device', id: device.id, ...after } });
      return { result: 'Done.', undo: remember({ kind: 'machines', machines: done.map(({ device }) => ({ id: device.id, name: device.name, icon: device.icon })) }) };
    } };
  },
};

const BUTTON = ['switch', 'start', 'stop'] as const, MOST_BUTTONS = 50;
const BUTTONS: Part = {
  action: 'docker.buttons', sight: 'list_containers', about: 'the buttons of the widget "dockeractions", which start or stop several containers at once',
  how: { add: `[{"name": "Media evening", "icon": "lucide:Clapperboard", "action": ${BUTTON.map(item => `"${item}"`).join(' | ')}, "containers": ["jellyfin", {"container": "sonarr", "host": "nas"}]}]; a name already there is replaced`, remove: 'names' },
  now: ({ config }) => (config.dockerActions ?? []).map(({ name, icon, actionType, targets }) => ({ name, icon, action: actionType, containers: targets.map(target => ({ container: target.containerName, host: config.dockerHosts?.find(host => host.id === target.hostId)?.name })) })),
  async plan(context, values) {
    const { add, remove, strange } = listsOf(values), before = context.config.dockerActions ?? [], changes: McpChange[] = [], touches: string[] = [];
    if (strange) throw new ToolError('Give "add", "remove" or both.');
    const gone = remove.map(name => { const found = before.find(item => item.name.toLowerCase() === name.toLowerCase()); if (!found) throw new ToolError(`No button named "${name}".`); changes.push({ sign: '-', text: found.name }); return found.id; });
    const made: { id?: string; name: string; icon: string; actionType: string; targets: { hostId: string; containerName: string }[] }[] = [];
    for (const raw of add) {
      const name = text(raw.name).slice(0, 60), action = raw.action as (typeof BUTTON)[number], targets: { hostId: string; containerName: string }[] = [];
      if (!name || !BUTTON.includes(action) || !Array.isArray(raw.containers) || !raw.containers.length || (raw.icon !== undefined && !isIcon(raw.icon))) throw new ToolError('A button has a "name", an "action" (switch, start or stop), "containers" and maybe an "icon" such as lucide:Play.');
      for (const item of raw.containers as (string | Values)[]) {
        const wanted = text(typeof item === 'string' ? item : item?.container).replace(/^\//, ''), found = [];
        for (const host of hostsNamed(context, typeof item === 'string' ? undefined : item?.host as string | undefined)) for (const container of await containersOf(context, host.id).catch(() => [])) { const own = container.names?.map(one => one.replace(/^\//, '')).find(one => one.toLowerCase() === wanted.toLowerCase()); if (own) found.push({ host, own, image: container.image ?? '' }); }
        if (found.length !== 1) throw new ToolError(found.length ? `"${wanted}" is on several hosts: {"container", "host"}.` : `No container named "${wanted}".`);
        if (/nasdash/i.test(`${found[0].own} ${found[0].image}`)) throw new ToolError('NasDash itself is for a person to stop or restart.');
        targets.push({ hostId: found[0].host.id, containerName: found[0].own });
        touches.push(found[0].own, found[0].host.name);
      }
      changes.push({ sign: '+', text: `${name} · ${say(context, `mcp.button.${action}`)} · ${targets.map(target => target.containerName).join(', ')}` });
      made.push({ id: before.find(item => item.name.toLowerCase() === name.toLowerCase())?.id, name, icon: text(raw.icon) || 'lucide:Play', actionType: action, targets });
    }
    if (before.length + made.length > MOST_BUTTONS) throw new ToolError(`${MOST_BUTTONS} buttons at most.`);
    return { changes, touches, run: async () => {
      const { POST, PUT, DELETE } = await import('@/app/api/config/route');
      for (const id of gone) await ask(context.user, DELETE, `/api/config?type=dockerAction&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      for (const { id, ...button } of made) await ask(context.user, id ? PUT : POST, '/api/config', { method: id ? 'PUT' : 'POST', body: { type: 'dockerAction', ...(id ? { id } : {}), ...button } });
      return { result: 'Done. They show in the widget "dockeractions".', undo: remember({ kind: 'dockerActions', actions: before }) };
    } };
  },
};
export const PARTS = {
  appearance: fields('appearance.look', 'show_appearance', 'wallpaper and its veil, opacity, blur, corners, outlines, accent, font, icons; on phones too', LOOK, () => ({ addedPictures: pictures() })),
  general: fields('dashboard.settings', 'show_dashboard', 'language, order of the pages, the menu and its groups, the buttons, the clock', MAIN),
  ...Object.fromEntries(Object.entries(LISTS).map(([id, list]) => [id, listPart(list)])) as Record<keyof typeof LISTS, Part>,
  network_map: MAP,
  alerts: ALERTS,
  machines: MACHINES,
  docker_buttons: BUTTONS,
  tasks: TASKS,
} satisfies Record<string, Part>;
export type PartId = keyof typeof PARTS;

/* ---------- The tool ---------- */
const IDS = Object.keys(PARTS) as PartId[];
/** In the description of the tools: what each part holds, in a line. */
export const tellParts = (ids: readonly PartId[]) => ids.map(id => `- ${id}: ${PARTS[id].about}`).join('\n');
export const partsFor = (test: (part: Part) => boolean) => IDS.filter(id => test(PARTS[id]));
/** Their sentence says which part it is. */
const NAMED: ReadonlySet<McpActionId> = new Set(['appearance.look', 'dashboard.map', 'alerts.rules', 'docker.buttons', 'upkeep.tasks']);
const PART = (ids: readonly PartId[]): Property => ({ type: 'string', description: 'Which part.', enum: ids });
const VALUES: Property = { type: 'object', description: 'Only what changes, written as read_settings says.' };
export const readPart = async (context: ToolContext, id: PartId) => { const part: Part = PARTS[id]; return { now: await part.now(context), how: part.how }; };
export const SETTINGS_PART = PART;

export const CHANGE_SETTINGS: Act = {
  name: 'change_settings', title: 'Change the settings of NasDash', actions: [...new Set(IDS.map(id => PARTS[id].action))],
  description: 'Changes the settings of NasDash, one part at a time. Call read_settings with the part first: it says how each value is written.',
  properties: { part: PART(IDS), values: VALUES }, required: ['part', 'values'],
  // Only the parts this access may change.
  offers: allowed => ({ part: PART(partsFor(part => allowed(part.action, part.sight))), values: VALUES }),
  async plan(context, args) {
    const id = args.part as PartId, part: Part = PARTS[id], values = args.values as Values;
    if (!Object.keys(values).length) throw new ToolError(`Nothing to change. Read ${id} with read_settings.`);
    const { changes, touches, also, run } = await part.plan(context, values);
    return { action: part.action, ...(also ? { also } : {}), ...(NAMED.has(part.action) ? {} : { about: say(context, `mcp.part.${id}`) }), changes, touches: touches ?? [], noted: changes.slice(0, 3).map(change => `${change.sign === '-' ? '− ' : ''}${say(context, change.text)}`).join(' · '), run };
  },
};
