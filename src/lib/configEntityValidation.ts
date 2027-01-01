import { THEMED_WALLPAPERS } from './wallpapers';
import { validateCalendarDates } from './calendarDates';
import { BUTTONS_STYLES } from './pages/buttons';
import { MENU_LIMITS, MENU_STYLES } from './pages/menu';
import {
  JsonObject,
  RequestValidationError,
  assertSafeIdentifier,
  isJsonObject,
  readBoolean,
  readEnum,
  readObject,
  readString,
  readStringArray,
} from './requestValidation';
import { DEVICE_INTEGRATION_IDS, getDeviceIntegration, getServiceIntegration } from '@/integrations/registry';
import { connectionFields, isMonitoringType } from '@/integrations/sources';
import { validateDockerHostUrl, validateDockerSocketPath } from './dockerClient';
import { BACKUP_SCHEDULES, TASK_LIMITS } from './tasks';
import type { BookmarkItem } from './widgetData/contracts';

const CATEGORY_LAYOUTS = [
  'standard',
  'compact',
  'bento',
  'grid', // legacy value migrated by the current UI
  'bento-logo-large',
  'bento-logo-medium',
  'bento-logo-small',
] as const;
/** Every registered integration, including legacy ones still stored by older versions. */
const DEVICE_API_TYPES = DEVICE_INTEGRATION_IDS;
// A hostname or an IP address (IPv6 without brackets): no spaces, no option-like leading dash.
const SSH_ADDRESS = /^[A-Za-z0-9_.:%][A-Za-z0-9_.:%-]*$/;
// What OpenSSH accepts in practice, Windows domain accounts included (`DOMAIN\\user`, `user@domain`).
const SSH_USERNAME = /^[A-Za-z0-9_.][A-Za-z0-9_.@\\$-]*$/;
const SSH_FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{43}$/;
const DEVICE_STAT_STYLES = ['horizontal', 'vertical', 'graph', 'circle'] as const;
const DOCKER_ACTION_TYPES = ['start', 'stop', 'switch'] as const;
const NETWORK_NODE_TYPES = ['infra', 'device', 'netsvc', 'stdsvc'] as const;
const CONNECTION_TYPES = ['directional', 'bidirectional'] as const;
const CONNECTION_PORTS = ['auto', 'top', 'bottom', 'left', 'right'] as const;
const HEADER_DESKTOP_ELEMENTS = ['title', 'search', 'menu', 'none'] as const;
const HEADER_MOBILE_ELEMENTS = ['title', 'search', 'none'] as const;

const SETTINGS_BOOLEAN_KEYS = [
  'showMonitor', 'hideDock', 'hideWidgetTitles', 'hideCategoryTitles',
  'enablePerfMonitor', 'dockerContainersAutoScroll', 'allowDockerActions',
  'hideHeaderTitle', 'hideHeaderSearch', 'hideHeaderMenu', 'showHeaderMenuIcons',
  'showPingDetails',
  'networkGraphStats',
] as const;

const SETTINGS_STRING_KEYS: ReadonlyArray<readonly [string, number]> = [
  ['title', 200], ['titleMobile', 200],
  ['theme', 128], ['calendarUrl', 4_096], ['clockTimezone', 256],
  ['globalFont', 128], ['emojiTheme', 128], ['mobileTheme', 128],
  ['mobileGlobalFont', 128], ['mobileTitleAnimation', 128],
  ['activeWeatherLocationId', 128],
] as const;

const SETTINGS_LARGE_STRING_KEYS: ReadonlyArray<readonly [string, number]> = [
  ['titleLogo', 1_900_000], ['backgroundImage', 1_900_000],
  ['mobileWallpaper', 1_900_000], ['customCss', 1_000_000],
] as const;

type MutationMethod = 'POST' | 'PUT';

interface NumberOptions {
  min: number;
  max: number;
  integer?: boolean;
}

function readNumber(object: JsonObject, key: string, options: NumberOptions): number | undefined {
  const value = object[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RequestValidationError(`Le champ « ${key} » doit être un nombre fini.`);
  }
  if (options.integer && !Number.isInteger(value)) {
    throw new RequestValidationError(`Le champ « ${key} » doit être un nombre entier.`);
  }
  if (value < options.min || value > options.max) {
    throw new RequestValidationError(`Le champ « ${key} » dépasse les limites autorisées.`);
  }
  return value;
}

function readArray(object: JsonObject, key: string, maxItems: number, required = false): unknown[] | undefined {
  const value = object[key];
  if (value === undefined || value === null) {
    if (required) throw new RequestValidationError(`Le champ « ${key} » est requis.`);
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new RequestValidationError(`Le champ « ${key} » doit être une liste.`);
  }
  if (value.length > maxItems) {
    throw new RequestValidationError(`Le champ « ${key} » contient trop d’éléments.`, 413);
  }
  return value;
}

function readIdentifier(object: JsonObject, key = 'id', required = true): string | undefined {
  const value = readString(object, key, { required, maxLength: 128 });
  return value === undefined ? undefined : assertSafeIdentifier(value);
}

function assertBoundedJson(value: unknown, label: string, depth = 0): void {
  if (depth > 8) throw new RequestValidationError(`Le champ « ${label} » est trop profondément imbriqué.`);
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RequestValidationError(`Le champ « ${label} » contient un nombre invalide.`);
    return;
  }
  if (typeof value === 'string') {
    if (value.length > 16_384) throw new RequestValidationError(`Le champ « ${label} » contient un texte trop long.`);
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > 1_000) throw new RequestValidationError(`Le champ « ${label} » contient trop d’éléments.`, 413);
    value.forEach(item => assertBoundedJson(item, label, depth + 1));
    return;
  }
  if (!isJsonObject(value)) {
    throw new RequestValidationError(`Le champ « ${label} » contient une valeur invalide.`);
  }

  const entries = Object.entries(value);
  if (entries.length > 500) throw new RequestValidationError(`Le champ « ${label} » contient trop de propriétés.`, 413);
  for (const [key, nestedValue] of entries) {
    if (key === '__proto__' || key === 'prototype' || key === 'constructor' || key.length > 128) {
      throw new RequestValidationError(`Le champ « ${label} » contient une propriété invalide.`);
    }
    assertBoundedJson(nestedValue, label, depth + 1);
  }
}

function requireObject(value: unknown, label: string): JsonObject {
  if (!isJsonObject(value)) throw new RequestValidationError(`Le champ « ${label} » doit être un objet.`);
  return value;
}

function validateStringRecord(value: unknown, label: string, maxEntries: number, maxValueLength: number): void {
  const record = requireObject(value, label);
  const entries = Object.entries(record);
  if (entries.length > maxEntries) throw new RequestValidationError(`Le champ « ${label} » contient trop de propriétés.`, 413);
  for (const [key, entryValue] of entries) {
    assertSafeIdentifier(key);
    if (typeof entryValue !== 'string' || entryValue.length > maxValueLength) {
      throw new RequestValidationError(`Le champ « ${label} » contient une valeur invalide.`);
    }
  }
}

/** The settings shared by every page menu widget (src/lib/pages/menu.ts). */
function validatePageMenu(body: JsonObject): void {
  const menu = readObject(body, 'pageMenu');
  if (!menu) return;
  readEnum(menu, 'style', MENU_STYLES);
  readBoolean(menu, 'icons');
  readEnum(menu, 'align', ['start', 'center', 'end'] as const);
  for (const key of ['perRow', 'maxPages']) {
    const value = menu[key];
    if (value !== undefined && value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 200)) {
      throw new RequestValidationError(`Le champ « ${key} » contient une valeur invalide.`);
    }
  }
  if (menu.groups === undefined || menu.groups === null) return;
  if (!Array.isArray(menu.groups) || menu.groups.length > MENU_LIMITS.groups) {
    throw new RequestValidationError('Le champ « groups » contient une valeur invalide.');
  }
  for (const entry of menu.groups) {
    const group = requireObject(entry, 'groups');
    assertSafeIdentifier(readString(group, 'id', { required: true, maxLength: 128 }) ?? '');
    readString(group, 'name', { required: true, maxLength: MENU_LIMITS.groupName });
    for (const page of readStringArray(group, 'pages', { maxItems: MENU_LIMITS.groupPages, maxItemLength: 128 }) ?? []) assertSafeIdentifier(page);
  }
}

/** The settings shared by the buttons of every page (src/lib/pages/buttons.ts). */
function validatePageButtons(body: JsonObject): void {
  const buttons = readObject(body, 'pageButtons');
  if (!buttons) return;
  readEnum(buttons, 'style', BUTTONS_STYLES);
  for (const key of ['eye', 'bell', 'name']) readBoolean(buttons, key);
}

function validateHeaderLayouts(body: JsonObject): void {
  if (body.headerLayoutDesktop !== undefined) {
    const layout = requireObject(body.headerLayoutDesktop, 'headerLayoutDesktop');
    readEnum(layout, 'left', HEADER_DESKTOP_ELEMENTS);
    readEnum(layout, 'center', HEADER_DESKTOP_ELEMENTS);
    readEnum(layout, 'right', HEADER_DESKTOP_ELEMENTS);
    readEnum(layout, 'splitMenuAround', ['title', 'search', 'none'] as const);
  }
  if (body.headerLayoutMobile !== undefined) {
    const layout = requireObject(body.headerLayoutMobile, 'headerLayoutMobile');
    readEnum(layout, 'left', HEADER_MOBILE_ELEMENTS);
    readEnum(layout, 'center', HEADER_MOBILE_ELEMENTS);
  }
}

const TAB_WIDGET_BOOLEAN_KEYS = [
  'hideDockerActions', 'hideTailscaleStatus', 'hideDevices', 'hideQuickStats',
  'hideClock', 'hideCalendar', 'hideWeather', 'hideNetworkGraph',
  'hideDockerContainers', 'hideWidgetsSidebar', 'hideLeftSidebar',
  'hideRightSidebar', 'hideBottomPanel',
] as const;

function validateTabs(value: unknown): void {
  const tabs = requireObject(value, 'tabs');
  if (Object.keys(tabs).length > 32) throw new RequestValidationError('Le champ « tabs » contient trop de propriétés.');

  for (const [tabId, rawTab] of Object.entries(tabs)) {
    assertSafeIdentifier(tabId);
    const tab = requireObject(rawTab, `tabs.${tabId}`);
    assertBoundedJson(tab, `tabs.${tabId}`);
    for (const key of TAB_WIDGET_BOOLEAN_KEYS) readBoolean(tab, key);
    readEnum(tab, 'leftSidebarPosition', ['left', 'right'] as const);
    readEnum(tab, 'rightSidebarPosition', ['left', 'right'] as const);
    readEnum(tab, 'widgetsSidebarPosition', ['left', 'right'] as const);
    readEnum(tab, 'dockerPanelPosition', ['left', 'right'] as const);
    readEnum(tab, 'networksPanelPosition', ['left', 'right'] as const);
    readEnum(tab, 'cardSize', ['auto', 'standard', 'compact', 'mini'] as const);
    readString(tab, 'bottomPanelTitle', { maxLength: 200, trim: false });
  }
}

function validateWidget(value: unknown, label: string, requireOrder: boolean): void {
  const widget = requireObject(value, label);
  readIdentifier(widget);
  readString(widget, 'type', { required: true, maxLength: 128 });
  readNumber(widget, 'height', { min: 0, max: 100_000 });
  const order = readNumber(widget, 'order', { min: -10_000, max: 10_000, integer: true });
  if (requireOrder && order === undefined) {
    throw new RequestValidationError(`Le champ « ${label}.order » est requis.`);
  }
  if (widget.props !== undefined) assertBoundedJson(widget.props, `${label}.props`);
}

function validateHomeWidgets(value: unknown): void {
  if (!Array.isArray(value)) throw new RequestValidationError('Le champ « homeWidgets » doit être une liste.');
  if (value.length > 500) throw new RequestValidationError('Le champ « homeWidgets » contient trop d’éléments.', 413);
  value.forEach((widget, index) => validateWidget(widget, `homeWidgets.${index}`, true));
}

function validatePanels(value: unknown): void {
  const panels = requireObject(value, 'panels');
  const entries = Object.entries(panels);
  if (entries.length > 100) throw new RequestValidationError('Le champ « panels » contient trop de panneaux.', 413);
  for (const [panelId, rawPanel] of entries) {
    assertSafeIdentifier(panelId);
    const panel = requireObject(rawPanel, `panels.${panelId}`);
    const widgets = readArray(panel, 'widgets', 500, true)!;
    widgets.forEach((widget, index) => validateWidget(widget, `panels.${panelId}.widgets.${index}`, false));
  }
}

function validateNetworkTopology(value: unknown): void {
  const topology = requireObject(value, 'networkTopology');
  const nodes = readArray(topology, 'nodes', 2_000, true)!;
  const groups = readArray(topology, 'groups', 500, true)!;
  const connections = readArray(topology, 'connections', 10_000, true)!;

  nodes.forEach((rawNode, index) => {
    const node = requireObject(rawNode, `networkTopology.nodes.${index}`);
    readIdentifier(node);
    readString(node, 'name', { required: true, maxLength: 200 });
    readEnum(node, 'type', NETWORK_NODE_TYPES, true);
    readString(node, 'icon', { maxLength: 128, trim: false });
    readString(node, 'ip', { maxLength: 2_048, trim: false });
    for (const key of ['groupId', 'linkedServiceId', 'linkedDeviceId', 'linkedContainerId'] as const) {
      if (node[key] !== undefined) readIdentifier(node, key);
    }
    const ports = readArray(node, 'ports', 1_000);
    ports?.forEach(port => {
      if (typeof port !== 'number' || !Number.isInteger(port) || port < 0 || port > 65_535) {
        throw new RequestValidationError('La topologie contient un port invalide.');
      }
    });
  });

  groups.forEach((rawGroup, index) => {
    const group = requireObject(rawGroup, `networkTopology.groups.${index}`);
    readIdentifier(group);
    readString(group, 'name', { required: true, maxLength: 200 });
    readEnum(group, 'type', NETWORK_NODE_TYPES, true);
    readBoolean(group, 'mergeIncomingLinks');
  });

  connections.forEach((rawConnection, index) => {
    const connection = requireObject(rawConnection, `networkTopology.connections.${index}`);
    readIdentifier(connection);
    readIdentifier(connection, 'fromId');
    readIdentifier(connection, 'toId');
    readString(connection, 'label', { maxLength: 500, trim: false });
    readEnum(connection, 'type', CONNECTION_TYPES);
    readEnum(connection, 'fromPort', CONNECTION_PORTS);
    readEnum(connection, 'toPort', CONNECTION_PORTS);
  });
}

function validateWeatherLocation(value: unknown, requireId: boolean, label: string): void {
  const location = requireObject(value, label);
  if (requireId) readIdentifier(location);
  const latitude = readNumber(location, 'lat', { min: -90, max: 90 });
  const longitude = readNumber(location, 'lon', { min: -180, max: 180 });
  if (latitude === undefined || longitude === undefined) {
    throw new RequestValidationError(`Les coordonnées du champ « ${label} » sont requises.`);
  }
  readString(location, 'name', { required: true, maxLength: 200 });
}

/** A list of shared content sources (feeds, symbols, quotes): ids plus bounded text fields. */
function validateSourceList(value: unknown, label: string, maxItems: number, fields: Record<string, { required?: boolean; maxLength: number; pattern?: RegExp }>): void {
  if (!Array.isArray(value)) throw new RequestValidationError(`Le champ « ${label} » doit être une liste.`);
  if (value.length > maxItems) throw new RequestValidationError(`Le champ « ${label} » contient trop d’éléments.`, 413);
  value.forEach((raw, index) => {
    const item = requireObject(raw, `${label}.${index}`);
    readIdentifier(item);
    for (const key of Object.keys(item)) {
      if (key !== 'id' && !(key in fields)) throw new RequestValidationError(`Champ « ${key} » inconnu dans « ${label}.${index} ».`);
    }
    for (const [key, options] of Object.entries(fields)) {
      const text = readString(item, key, { required: options.required, maxLength: options.maxLength });
      if (text !== undefined && options.pattern && !options.pattern.test(text)) throw new RequestValidationError(`Le champ « ${label}.${index}.${key} » est invalide.`);
    }
  });
}

/** Flat shared library: validate fields first, then references and folder ancestry. */
function validateBookmarks(value: unknown): void {
  const label = 'bookmarks';
  if (!Array.isArray(value)) throw new RequestValidationError(`Le champ « ${label} » doit être une liste.`);
  if (value.length > 500) throw new RequestValidationError(`Le champ « ${label} » contient trop d’éléments.`, 413);
  const items = new Map<string, Pick<BookmarkItem, 'kind' | 'parentId'>>();
  value.forEach((raw, index) => {
    const item = requireObject(raw, `${label}.${index}`);
    for (const key of Object.keys(item)) {
      if (!['id', 'kind', 'title', 'url', 'parentId', 'icon', 'color', 'description'].includes(key)) {
        throw new RequestValidationError(`Champ « ${key} » inconnu dans « ${label}.${index} ».`);
      }
    }
    const id = readIdentifier(item)!;
    const kind = readEnum(item, 'kind', ['link', 'folder'] as const, true)!;
    const parentId = readIdentifier(item, 'parentId', item.parentId !== undefined);
    // Validation does not rewrite the payload: saved identifiers must match references exactly.
    if (id !== item.id || kind !== item.kind || (item.parentId !== undefined && parentId !== item.parentId)) {
      throw new RequestValidationError(`Le champ « ${label}.${index} » contient une valeur invalide.`);
    }
    if (items.has(id)) throw new RequestValidationError(`Le champ « ${label} » contient un identifiant en double.`);
    const title = readString(item, 'title', { required: true, maxLength: 120, trim: false })!;
    if (!title.trim()) throw new RequestValidationError('Le champ « title » est requis.');
    for (const key of ['icon', 'description'] as const) {
      if (item[key] === null) throw new RequestValidationError(`Le champ « ${key} » doit être une chaîne de caractères.`);
      readString(item, key, { maxLength: 200, trim: false });
    }
    if (item.color !== undefined && (typeof item.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(item.color))) {
      throw new RequestValidationError(`Le champ « ${label}.${index}.color » doit être une couleur #rrggbb.`);
    }
    if (kind === 'folder') {
      if ('url' in item) throw new RequestValidationError(`Le champ « ${label}.${index}.url » est interdit pour un dossier.`);
    } else {
      const url = readString(item, 'url', { required: true, maxLength: 2_048, trim: false })!;
      try {
        const parsed = new URL(url);
        if (!/^https?:\/\/[^\s]+$/i.test(url) || !['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
      } catch {
        throw new RequestValidationError(`Le champ « ${label}.${index}.url » doit être une URL HTTP(S) absolue sans identifiants.`);
      }
    }
    items.set(id, { kind, parentId });
  });
  for (const [id, item] of items) {
    if (item.parentId !== undefined && items.get(item.parentId)?.kind !== 'folder') {
      throw new RequestValidationError(`Le champ « ${label}.${id}.parentId » doit référencer un dossier existant.`);
    }
  }
  for (const [id, item] of items) {
    if (item.kind !== 'folder') continue;
    const ancestors = new Set<string>();
    let current: string | undefined = id;
    while (current !== undefined) {
      if (ancestors.has(current)) throw new RequestValidationError(`Le champ « ${label} » contient un cycle de dossiers.`);
      ancestors.add(current);
      if (ancestors.size > 8) throw new RequestValidationError(`Le champ « ${label} » dépasse la profondeur maximale de 8 dossiers.`);
      current = items.get(current)!.parentId;
    }
  }
}

function validateAppearanceProfiles(value: unknown, label: string): void {
  if (!Array.isArray(value)) throw new RequestValidationError(`Le champ « ${label} » doit être une liste.`);
  if (value.length > 100) throw new RequestValidationError(`Le champ « ${label} » contient trop d’éléments.`, 413);
  value.forEach((rawProfile, index) => {
    const profile = requireObject(rawProfile, `${label}.${index}`);
    readIdentifier(profile);
    readString(profile, 'name', { required: true, maxLength: 200 });
    const settings = requireObject(profile.settings, `${label}.${index}.settings`);
    assertBoundedJson(settings, `${label}.${index}.settings`);
    validateSettingsPayload(settings, false);
  });
}

function validateDynamicWidgetSetting(key: string, value: unknown): void {
  if (!/^[a-zA-Z0-9_-]+$/.test(key)) {
    throw new RequestValidationError(`Le réglage dynamique « ${key} » est invalide.`);
  }
  if (key.startsWith('hide')) {
    if (typeof value !== 'boolean') throw new RequestValidationError(`Le champ « ${key} » doit être un booléen.`);
  } else if (key.endsWith('Sidebar')) {
    if (typeof value !== 'boolean' && (typeof value !== 'string' || value.length > 32)) {
      throw new RequestValidationError(`Le champ « ${key} » contient une position invalide.`);
    }
  } else if (key.endsWith('Order')) {
    if (typeof value === 'number') {
      if (!Number.isInteger(value) || value < -10_000 || value > 10_000) {
        throw new RequestValidationError(`Le champ « ${key} » contient un ordre invalide.`);
      }
    } else if (Array.isArray(value)) {
      if (value.length > 1_000 || value.some(item =>
        (typeof item !== 'string' && typeof item !== 'number')
        || (typeof item === 'string' && item.length > 128)
        || (typeof item === 'number' && !Number.isFinite(item)))) {
        throw new RequestValidationError(`Le champ « ${key} » contient un ordre invalide.`);
      }
    } else {
      throw new RequestValidationError(`Le champ « ${key} » contient un ordre invalide.`);
    }
  } else if (key.endsWith('Props')) {
    assertBoundedJson(value, key);
  }
}

function validateSettingsPayload(body: JsonObject, allowProfiles = true): void {
  for (const [key, maxLength] of SETTINGS_STRING_KEYS) readString(body, key, { maxLength, trim: false });
  for (const [key, maxLength] of SETTINGS_LARGE_STRING_KEYS) readString(body, key, { maxLength, trim: false });
  for (const key of SETTINGS_BOOLEAN_KEYS) readBoolean(body, key);

  readEnum(body, 'titleFont', ['outfit', 'space-grotesk', 'syne', 'righteous', 'montserrat'] as const);
  readEnum(body, 'titleAnimation', ['none', 'spotlight-silver'] as const);
  readEnum(body, 'mode', ['light', 'dark'] as const);
  if (body.accentColor !== undefined && (typeof body.accentColor !== 'string' || !/^(#[0-9a-fA-F]{6})?$/.test(body.accentColor))) {
    throw new RequestValidationError('Le champ « accentColor » doit être une couleur #rrggbb.');
  }
  readEnum(body, 'accentPresence', ['discreet', 'balanced', 'strong'] as const);
  readEnum(body, 'dockPosition', ['left', 'right'] as const);
  readEnum(body, 'categoryTitlePosition', ['inside', 'above'] as const);
  readEnum(body, 'clockDesign', ['default', 'minimal', 'glow', 'split'] as const);
  readEnum(body, 'weatherWidgetStyle', ['default', 'currentOnly', 'minimal', 'extended'] as const);
  readEnum(body, 'dockerContainersStyle', ['standard', 'extended', 'minimalist', 'grid'] as const);
  readEnum(body, 'pingIndicatorMode', ['none', 'standard_only', 'all'] as const);
  readEnum(body, 'securityMode', ['public', 'private'] as const);
  readEnum(body, 'uiLanguage', ['en', 'fr', 'es', 'de', 'it'] as const);
  readEnum(body, 'interfaceFont', ['sans', 'mono'] as const);

  readNumber(body, 'totalSlots', { min: 0, max: 10_000, integer: true });
  readNumber(body, 'widgetsTotalSlots', { min: 0, max: 10_000, integer: true });
  readNumber(body, 'borderRadius', { min: 0, max: 100 });
  readNumber(body, 'cardOpacity', { min: 0, max: 1 });
  readNumber(body, 'surfaceBlur', { min: 0, max: 40 });
  readEnum(body, 'wallpaperTheme', ['', ...THEMED_WALLPAPERS]);
  readNumber(body, 'wallpaperDim', { min: 0, max: 0.8 });
  readNumber(body, 'softEdges', { min: 0, max: 32 });
  if (body.tasks !== undefined) {
    const tasks = readObject(body, 'tasks');
    if (tasks) {
      for (const key of Object.keys(tasks)) {
        if (!['monitoringSeconds', 'idleMonitoringSeconds', 'pingSeconds', 'backupSchedule', 'backupKeep'].includes(key)) {
          throw new RequestValidationError(`Réglage de tâche inconnu : « ${key} ».`);
        }
      }
      readNumber(tasks, 'monitoringSeconds', { min: TASK_LIMITS.monitoringSeconds.min, max: TASK_LIMITS.monitoringSeconds.max, integer: true });
      readNumber(tasks, 'idleMonitoringSeconds', { min: TASK_LIMITS.idleMonitoringSeconds.min, max: TASK_LIMITS.idleMonitoringSeconds.max, integer: true });
      readNumber(tasks, 'pingSeconds', { min: TASK_LIMITS.pingSeconds.min, max: TASK_LIMITS.pingSeconds.max, integer: true });
      readNumber(tasks, 'backupKeep', { min: TASK_LIMITS.backupKeep.min, max: TASK_LIMITS.backupKeep.max, integer: true });
      readEnum(tasks, 'backupSchedule', BACKUP_SCHEDULES);
    }
  }
  readBoolean(body, 'hideOutlines');
  readBoolean(body, 'onboardingDismissed');
  if (body.newsSeen !== undefined && !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(String(body.newsSeen))) throw new RequestValidationError('newsSeen : version attendue');
  if (body.favoriteColors !== undefined) {
    const colors = readArray(body, 'favoriteColors', 24);
    if (colors && !colors.every(color => typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color))) {
      throw new RequestValidationError('Le champ « favoriteColors » doit être une liste de couleurs #rrggbb.');
    }
  }
  readNumber(body, 'mobileBorderRadius', { min: 0, max: 100 });
  readNumber(body, 'mobileCardOpacity', { min: 0, max: 1 });

  for (const key of ['tabOrder', 'extensionOrder', 'widgetsOrder', 'hiddenTabs', 'hiddenExtensions'] as const) {
    readStringArray(body, key, { maxItems: 1_000, maxItemLength: 128 });
  }

  if (body.tabIcons !== undefined) validateStringRecord(body.tabIcons, 'tabIcons', 500, 128);
  if (body.tabs !== undefined) validateTabs(body.tabs);
  if (body.panels !== undefined) validatePanels(body.panels);
  if (body.homeWidgets !== undefined) validateHomeWidgets(body.homeWidgets);
  if (body.networkTopology !== undefined) validateNetworkTopology(body.networkTopology);
  validateHeaderLayouts(body);
  validatePageMenu(body);
  validatePageButtons(body);

  if (body.weatherLocation !== undefined) validateWeatherLocation(body.weatherLocation, false, 'weatherLocation');
  if (body.weatherLocations !== undefined) {
    if (!Array.isArray(body.weatherLocations)) throw new RequestValidationError('Le champ « weatherLocations » doit être une liste.');
    if (body.weatherLocations.length > 100) throw new RequestValidationError('Le champ « weatherLocations » contient trop d’éléments.');
    body.weatherLocations.forEach((location, index) => validateWeatherLocation(location, true, `weatherLocations.${index}`));
  }

  if (body.rssFeeds !== undefined) validateSourceList(body.rssFeeds, 'rssFeeds', 50, { url: { required: true, maxLength: 2_048, pattern: /^https?:\/\/[^\s]+$/i }, title: { maxLength: 80 } });
  if (body.bookmarks !== undefined) validateBookmarks(body.bookmarks);
  if (body.marketSymbols !== undefined) validateSourceList(body.marketSymbols, 'marketSymbols', 30, { symbol: { required: true, maxLength: 20, pattern: /^[A-Za-z0-9.^=_-]{1,20}$/ }, label: { maxLength: 80 }, kind: { maxLength: 16, pattern: /^(stock|etf|fund|index|crypto|currency|future|other)$/ }, exchange: { maxLength: 40 } });
  if (body.quotes !== undefined) validateSourceList(body.quotes, 'quotes', 200, { text: { required: true, maxLength: 1_000 }, author: { maxLength: 200 } });
  if (body.quoteProviders !== undefined) readStringArray(body, 'quoteProviders', { maxItems: 10, maxItemLength: 64 });

  if (allowProfiles && body.appearanceProfiles !== undefined) validateAppearanceProfiles(body.appearanceProfiles, 'appearanceProfiles');
  if (allowProfiles && body.mobileAppearanceProfiles !== undefined) validateAppearanceProfiles(body.mobileAppearanceProfiles, 'mobileAppearanceProfiles');

  for (const [key, value] of Object.entries(body)) {
    const isDynamicHide = key.startsWith('hide') && key !== 'hiddenTabs' && key !== 'hiddenExtensions';
    if (isDynamicHide || key.endsWith('Sidebar') || key.endsWith('Order') || key.endsWith('Props')) {
      validateDynamicWidgetSetting(key, value);
    }
  }
}

function validateService(value: unknown, requireId: boolean): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Chaque service doit être un objet.');
  readIdentifier(value, 'id', requireId);
  readString(value, 'name', { maxLength: 200 });
  readString(value, 'logo', { maxLength: 4_096, trim: false });
  readString(value, 'localUrl', { maxLength: 4_096, trim: false });
  readString(value, 'secondaryUrl', { maxLength: 4_096, trim: false });
  readString(value, 'secondaryLogo', { maxLength: 4_096, trim: false });
  readString(value, 'tailscaleUrl', { maxLength: 4_096, trim: false });
  readString(value, 'proxyUrl', { maxLength: 4_096, trim: false });
  readBoolean(value, 'proxyFirst');
}

function validateServices(object: JsonObject, required = false): void {
  const services = readArray(object, 'services', 1_000, required);
  services?.forEach(service => validateService(service, true));
}

function validateCategory(value: unknown): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Chaque catégorie doit être un objet.');
  readIdentifier(value);
  readString(value, 'title', { maxLength: 200 });
  readString(value, 'emoji', { maxLength: 64, trim: false });
  readBoolean(value, 'isSecret');
  readNumber(value, 'order', { min: 0, max: 10_000, integer: true });
  readEnum(value, 'layout', CATEGORY_LAYOUTS);
  validateServices(value, true);
}

function validateDeviceApi(value: unknown): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Le champ « api » doit être un objet.');
  readEnum(value, 'type', DEVICE_API_TYPES, true);
  readString(value, 'url', { maxLength: 4_096, trim: false });
  readString(value, 'ip', { maxLength: 2_048, trim: false });
  readString(value, 'port', { maxLength: 16 });
  readString(value, 'username', { maxLength: 256, trim: false });
  readString(value, 'password', { maxLength: 8_192, trim: false });
  readString(value, 'token', { maxLength: 8_192, trim: false });
  readString(value, 'nodeName', { maxLength: 256 });
  readString(value, 'vmid', { maxLength: 64 });
  readEnum(value, 'vmType', ['qemu', 'lxc'] as const);
  readBoolean(value, 'allowSelfSigned');
  readString(value, 'target', { maxLength: 256 });
  if (value.mapping !== undefined) assertBoundedJson(value.mapping, 'api.mapping');
}

/** A device's saved connection and its own fields on it (Beszel system, Prometheus instance, Proxmox node/VM). */
function validateDeviceSource(value: unknown): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Le champ « source » doit être un objet.');
  readIdentifier(value, 'integrationId');
  const values = readObject(value, 'values');
  for (const [key, item] of Object.entries(values ?? {})) {
    if (!['target', 'nodeName', 'vmid', 'vmType'].includes(key)) throw new RequestValidationError(`Champ « ${key} » inconnu pour la source.`);
    if (typeof item !== 'string' || item.length > 256) throw new RequestValidationError(`Le champ « ${key} » est invalide.`);
    if (key === 'vmid' && !/^\d*$/.test(item)) throw new RequestValidationError('Le champ « vmid » doit être un nombre.');
    if (key === 'vmType' && !['', 'qemu', 'lxc'].includes(item)) throw new RequestValidationError('Le champ « vmType » doit valoir qemu ou lxc.');
  }
}

/** Terminal access: an address, a port and an account; the key is NasDash's own. */
export function validateDeviceSsh(value: unknown): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Le champ « ssh » doit être un objet.');
  for (const key of Object.keys(value)) {
    if (!['address', 'port', 'username', 'hostKey', 'only'].includes(key)) throw new RequestValidationError(`Champ « ${key} » inconnu pour l'accès SSH.`);
  }
  const address = readString(value, 'address', { required: true, maxLength: 253 });
  if (!address || !SSH_ADDRESS.test(address)) throw new RequestValidationError("L'adresse SSH est invalide.");
  readEnum(value, 'only', ['logs'] as const);
  readNumber(value, 'port', { min: 1, max: 65_535, integer: true });
  const username = readString(value, 'username', { required: true, maxLength: 64 });
  if (!username || !SSH_USERNAME.test(username)) throw new RequestValidationError("Le nom d'utilisateur SSH est invalide.");
  const hostKey = readString(value, 'hostKey', { maxLength: 64 });
  if (hostKey && !SSH_FINGERPRINT.test(hostKey)) throw new RequestValidationError("L'empreinte SSH est invalide.");
}

/** A Proxmox guest as the widgets name it, or one of its servers. */
const PROXMOX_GUEST = /^(?:(?:qemu|lxc)\.\d{1,9}|node\.[A-Za-z0-9][A-Za-z0-9-]{0,62})$/;

/** Protects one guest against accidents, or no longer. */
function validateGuestProtection(value: JsonObject): void {
  readIdentifier(value, 'integrationId');
  const guest = readString(value, 'guest', { required: true, maxLength: 16 });
  if (!guest || !PROXMOX_GUEST.test(guest) || guest.startsWith('node.')) throw new RequestValidationError('Le champ « guest » est invalide.');
  if (typeof value.on !== 'boolean') throw new RequestValidationError('Le champ « on » est requis.');
}

function validateGuestAccess(value: JsonObject): void {
  readIdentifier(value, 'integrationId');
  const guest = readString(value, 'guest', { required: true, maxLength: 80 });
  if (!guest || !PROXMOX_GUEST.test(guest)) throw new RequestValidationError('Le champ « guest » est invalide.');
  readString(value, 'name', { maxLength: 200 });
  if (value.ssh === undefined) throw new RequestValidationError('Le champ « ssh » est requis.');
  if (value.ssh !== null) validateDeviceSsh(value.ssh);
}

function validateDevice(value: unknown, requireId: boolean): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Chaque appareil doit être un objet.');
  readIdentifier(value, 'id', requireId);
  readString(value, 'name', { maxLength: 200 });
  readString(value, 'host', { maxLength: 2_048, trim: false });
  readString(value, 'system', { maxLength: 200 });
  readString(value, 'icon', { maxLength: 64, trim: false });
  readEnum(value, 'statStyle', DEVICE_STAT_STYLES);
  readBoolean(value, 'hideValues');
  readBoolean(value, 'enableAlerts');
  readNumber(value, 'colsDesktop', { min: 1, max: 6, integer: true });
  readNumber(value, 'colsMobile', { min: 1, max: 6, integer: true });
  if (value.api !== undefined && value.api !== null) validateDeviceApi(value.api);
  if (value.source !== undefined && value.source !== null) validateDeviceSource(value.source);
  if (value.ssh !== undefined && value.ssh !== null) validateDeviceSsh(value.ssh);
  if (value.stats !== undefined) assertBoundedJson(value.stats, 'stats');
}

function validateDockerTarget(value: unknown): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Chaque cible Docker doit être un objet.');
  readIdentifier(value, 'hostId');
  readString(value, 'containerName', { required: true, maxLength: 512, trim: false });
}

function validateDockerAction(value: unknown, requireId: boolean): void {
  if (!isJsonObject(value)) throw new RequestValidationError('Chaque action Docker doit être un objet.');
  readIdentifier(value, 'id', requireId);
  readString(value, 'name', { maxLength: 200 });
  // A symbol name, an emoji or an imported logo's address.
  readString(value, 'icon', { maxLength: 200, trim: false });
  readEnum(value, 'actionType', DOCKER_ACTION_TYPES);
  const targets = readArray(value, 'targets', 1_000);
  targets?.forEach(validateDockerTarget);
}

function validateCalendarMutation(body: JsonObject, method: MutationMethod): void {
  if (method === 'PUT') readIdentifier(body);
  readString(body, 'title', { maxLength: 200 });
  const start = readString(body, 'start', { required: method === 'POST', maxLength: 64 });
  const end = readString(body, 'end', { maxLength: 64 });
  validateCalendarDates(start, end);
  if (start !== undefined) body.start = start;
  if (end !== undefined) body.end = end;
  readString(body, 'description', { maxLength: 4_000, trim: false });
  readBoolean(body, 'isAllDay');
}

/**
 * A saved service connection: only the fields its manifest declares, secrets
 * only in secret fields (`null` clears one, the mask keeps it).
 */
function validateIntegrationInstance(payload: JsonObject): void {
  const body = readObject(payload, 'integration');
  if (!body) throw new RequestValidationError('Le champ « integration » est requis.');
  if (body.id !== undefined) readIdentifier(body);
  const type = readString(body, 'type', { maxLength: 64 });
  // A service connection (Tailscale…) or a monitoring connection (Glances…):
  // for the latter, only the fields of the connection, not the machine's.
  const service = getServiceIntegration(type);
  const monitoring = !service && isMonitoringType(type) ? getDeviceIntegration(type) : undefined;
  const manifest = service ?? (monitoring ? { name: monitoring.name, fields: connectionFields(monitoring).map(field => ({ id: field.id, kind: field.kind === 'secret' ? 'secret' : 'text' })) } : undefined);
  if (!manifest) throw new RequestValidationError('Intégration inconnue.');
  readString(body, 'name', { maxLength: 200 });
  const plain = new Set(manifest.fields.filter(field => field.kind !== 'secret').map(field => field.id as string));
  const secret = new Set(manifest.fields.filter(field => field.kind === 'secret').map(field => field.id as string));
  for (const [key, value] of Object.entries(readObject(body, 'settings') ?? {})) {
    if (!plain.has(key)) throw new RequestValidationError(`Champ « ${key} » inconnu pour ${manifest.name}.`);
    if (typeof value !== 'string' || value.length > 2_048) throw new RequestValidationError(`Le champ « ${key} » est invalide.`);
    if (service?.fields.find(field => field.id === key)?.kind === 'toggle' && !['', 'true', 'false'].includes(value)) throw new RequestValidationError(`Le champ « ${key} » est invalide.`);
    const field = service?.fields.find(field => field.id === key) ?? (monitoring && connectionFields(monitoring).find(field => field.id === key));
    if (field?.kind === 'select' && value !== '' && !field.options?.some(option => option.value === value)) throw new RequestValidationError(`Le champ « ${key} » est invalide.`);
  }
  for (const [key, value] of Object.entries(readObject(body, 'secrets') ?? {})) {
    if (!secret.has(key)) throw new RequestValidationError(`Secret « ${key} » inconnu pour ${manifest.name}.`);
    if (value !== null && (typeof value !== 'string' || value.length > 8_192)) throw new RequestValidationError(`Le secret « ${key} » est invalide.`);
  }
}

export function validateConfigMutationBody(
  body: JsonObject,
  type: string,
  method: MutationMethod,
): void {
  if (type === 'integration') {
    validateIntegrationInstance(body);
    return;
  }

  if (type === 'settings') {
    validateSettingsPayload(body);
    return;
  }

  if (type === 'reorder') {
    const categories = readArray(body, 'categories', 500, true)!;
    categories.forEach(validateCategory);
    return;
  }

  if (type === 'reorderDevices') {
    const devices = readArray(body, 'devices', 500, true)!;
    devices.forEach(device => validateDevice(device, true));
    return;
  }

  if (type === 'category') {
    if (method === 'PUT') readIdentifier(body);
    readString(body, 'title', { maxLength: 200 });
    readString(body, 'emoji', { maxLength: 64, trim: false });
    readBoolean(body, 'isSecret');
    readEnum(body, 'layout', CATEGORY_LAYOUTS);
    validateServices(body);
    return;
  }

  if (type === 'service') {
    if (method === 'POST') readIdentifier(body, 'categoryId');
    else readIdentifier(body);
    readString(body, 'name', { maxLength: 200 });
    readString(body, 'logo', { maxLength: 4_096, trim: false });
    readString(body, 'localUrl', { maxLength: 4_096, trim: false });
    readString(body, 'secondaryUrl', { maxLength: 4_096, trim: false });
    readString(body, 'secondaryLogo', { maxLength: 4_096, trim: false });
    readString(body, 'tailscaleUrl', { maxLength: 4_096, trim: false });
    readString(body, 'proxyUrl', { maxLength: 4_096, trim: false });
    readBoolean(body, 'proxyFirst');
    return;
  }

  if (type === 'device') {
    validateDevice(body, method === 'PUT');
    return;
  }

  if (type === 'guestProtection') {
    validateGuestProtection(body);
    return;
  }

  if (type === 'guestAccess') {
    validateGuestAccess(body);
    return;
  }

  if (type === 'dockerHost') {
    if (method === 'PUT') readIdentifier(body);
    readString(body, 'name', { maxLength: 200 });
    readString(body, 'icon', { maxLength: 64, trim: false });
    const connection = readEnum(body, 'connection', ['tcp', 'socket', 'portainer', 'dockhand'] as const) ?? 'tcp';
    body.connection = connection;
    readBoolean(body, 'allowSelfSigned');
    if (connection === 'portainer' || connection === 'dockhand') {
      const environment = readString(body, 'target', { maxLength: 64 });
      if (!environment || !/^[A-Za-z0-9_-]+$/.test(environment)) throw new RequestValidationError('L’identifiant d’environnement est requis (ex. 1).');
      // PUT can keep a token; the route verifies reuse against the stored host
      // and validates the resolved token with the POST rules before saving.
      if (!readString(body, 'token', { maxLength: 4_096, trim: false }) && method === 'POST') throw new RequestValidationError('La clé API est requise.');
    }
    if (connection === 'socket') {
      try {
        validateDockerSocketPath(readString(body, 'socketPath', { maxLength: 512 }) || '');
      } catch {
        throw new RequestValidationError('Le chemin du socket Docker doit être absolu et finir par .sock (ex. /var/run/docker.sock).');
      }
      return;
    }
    const url = readString(body, 'url', { maxLength: 4_096, trim: false });
    try {
      validateDockerHostUrl(url || '');
    } catch {
      throw new RequestValidationError('L’adresse Docker doit être une URL complète en http:// ou https:// avec le bon port.');
    }
    return;
  }

  if (type === 'reorderDockerHosts') {
    const ids = readArray(body, 'ids', 500, true)!;
    ids.forEach(id => readIdentifier({ id }));
    if (new Set(ids).size !== ids.length) throw new RequestValidationError('La liste contient des identifiants en double.');
    return;
  }

  if (type === 'dockerAction') {
    validateDockerAction(body, method === 'PUT');
    return;
  }

  if (type === 'reorderDockerActions') {
    const actions = readArray(body, 'dockerActions', 500, true)!;
    actions.forEach(action => validateDockerAction(action, true));
    return;
  }

  if (type === 'homeWidgetProps') {
    readIdentifier(body);
    const props = readObject(body, 'props');
    if (!props) throw new RequestValidationError('Le champ « props » est requis.');
    assertBoundedJson(props, 'props');
    return;
  }

  if (type === 'localEvent') validateCalendarMutation(body, method);
}
