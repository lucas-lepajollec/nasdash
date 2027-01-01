import { NextRequest, NextResponse } from 'next/server';
import { readConfig, writeConfig, writeServices, writeCalendar } from '@/lib/config';
import { checkAdmin, ensureViewerAccount } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { readMcp } from '@/lib/mcp/store';
import { resolveAccessPrincipal } from '@/lib/access';
import { buildConfigForPrincipal } from '@/lib/configAccess';
import { sanitizeCustomCss } from '@/lib/sanitizeCss';
import { readCustomThemes } from '@/lib/customThemes';
import { randomUUID } from 'node:crypto';
import { Category, Service, Device, type DeviceApiConfig, type DockerHost } from '@/lib/types';
import { validateConfigMutationBody } from '@/lib/configEntityValidation';
import {
  RequestValidationError,
  assertSafeIdentifier,
  readEnum,
  readJsonObject,
} from '@/lib/requestValidation';
import { withDemoSession } from '@/lib/demoSession';
import { getDeviceIntegration } from '@/integrations/registry';
import { withProtection } from '@/integrations/proxmox/rights';
import { closeMachineTerminals } from '@/lib/terminal/sessions';
import { guestAccessId } from '@/lib/terminal/machines';
import { maskInstanceSecrets, SecretReuseError, upsertInstance } from '@/integrations/instances';
import { isMonitoringType } from '@/integrations/sources';
import { validateCalendarDates } from '@/lib/calendarDates';
import type { DeviceSource, DeviceSsh } from '@/lib/types';

/** A device's source as sent by the form (already validated). */
function sourceOf(value: { integrationId: string; values?: Record<string, string> }): DeviceSource {
  const values = Object.fromEntries(Object.entries(value.values ?? {}).filter(([, item]) => item !== ''));
  return { integrationId: value.integrationId, ...(Object.keys(values).length ? { values } : {}) };
}

/** Terminal access as saved: trimmed values, the default port left out. */
function sshOf(value: { address: string; port?: number; username: string; hostKey?: string; only?: 'logs' }): DeviceSsh {
  return {
    address: value.address.trim(),
    ...(value.port && value.port !== 22 ? { port: value.port } : {}),
    username: value.username.trim(),
    ...(value.hostKey ? { hostKey: value.hostKey.trim() } : {}),
    ...(value.only ? { only: value.only } : {}),
  };
}

/** An access as edited: what was trusted before stays unless the machine moved or it was forgotten. */
function nextSsh(previous: DeviceSsh | undefined, wanted: { address: string; port?: number; username: string; hostKey?: string; only?: 'logs' }): DeviceSsh {
  const next = sshOf(wanted);
  // Another machine answers at a new address: its key is not the one trusted before.
  const moved = !previous || previous.address !== next.address || (previous.port ?? 22) !== (next.port ?? 22);
  if (moved && previous?.hostKey && next.hostKey === previous.hostKey) delete next.hostKey;
  // Not sent: the fingerprint trusted meanwhile (first connection) stays; '' forgets it.
  else if (!moved && wanted.hostKey === undefined && previous?.hostKey) next.hostKey = previous.hostKey;
  return next;
}

const MAX_CONFIG_BODY_BYTES = 2 * 1024 * 1024;
const CONFIG_POST_TYPES = ['category', 'service', 'device', 'dockerHost', 'dockerAction', 'localEvent'] as const;
const CONFIG_PUT_TYPES = [
  'integration',
  'guestAccess',
  'guestProtection',
  'reorder',
  'reorderDevices',
  'category',
  'service',
  'settings',
  'device',
  'dockerHost',
  'reorderDockerHosts',
  'homeWidgetProps',
  'reorderDockerActions',
  'dockerAction',
  'localEvent',
] as const;
const CONFIG_DELETE_TYPES = ['category', 'service', 'device', 'dockerHost', 'dockerAction', 'localEvent', 'integration'] as const;

function persistenceError() {
  return NextResponse.json({ error: 'Impossible d’enregistrer la configuration.' }, { status: 500 });
}

/** Build both new and edited hosts from only the selected transport's fields. */
function dockerHostOf(body: Partial<Omit<DockerHost, 'id' | 'type'>> & { connection?: DockerHost['type'] }, id: string): DockerHost {
  const connection = body.connection ?? 'tcp';
  const socket = connection === 'socket';
  const relay = connection === 'portainer' || connection === 'dockhand';
  return {
    id,
    name: body.name || 'Docker Host',
    icon: body.icon || '🐳',
    type: connection,
    url: socket ? '' : body.url || '',
    ...(socket ? { socketPath: body.socketPath } : {}),
    ...(relay ? { target: body.target, token: body.token } : {}),
    ...(!socket && body.allowSelfSigned === true ? { allowSelfSigned: true } : {}),
  };
}

async function parseConfigBody<const T extends readonly string[]>(
  req: NextRequest,
  allowedTypes: T,
  method: 'POST' | 'PUT',
) {
  try {
    const body = await readJsonObject(req, MAX_CONFIG_BODY_BYTES) as unknown as Awaited<ReturnType<NextRequest['json']>>;
    const type = readEnum(body, 'type', allowedTypes, true)!;
    validateConfigMutationBody(body, type, method);
    return { ok: true as const, body, type };
  } catch (error: unknown) {
    if (error instanceof RequestValidationError) {
      return {
        ok: false as const,
        response: NextResponse.json({ error: error.message }, { status: error.status }),
      };
    }
    throw error;
  }
}

async function handleGET(req: NextRequest) {
  const config = readConfig();
  const securityMode = config.settings?.securityMode || 'public';
  const principal = resolveAccessPrincipal(req, securityMode);
  if (!principal) {
    return NextResponse.json({ error: 'Accès non autorisé.' }, { status: 401 });
  }

  return NextResponse.json({ ...buildConfigForPrincipal(config, principal), ...(principal.role === 'admin' ? { aiAccess: isDemoMode() || readMcp().enabled } : {}) });
}

async function handlePOST(req: NextRequest) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  const parsed = await parseConfigBody(req, CONFIG_POST_TYPES, 'POST');
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const config = readConfig();
  const type = parsed.type;

  if (type === 'category') {
    const newCategory: Category = {
      id: randomUUID(),
      title: body.title || 'Nouvelle catégorie',
      emoji: body.emoji || '📁',
      order: config.categories.length,
      isSecret: body.isSecret || false,
      services: [],
      layout: body.layout || 'standard',
    };
    config.categories.push(newCategory);
    
    // Automatically expand the grid by 1 slot so an empty dropzone immediately appears
    const currentSlots = config.settings.totalSlots || Math.max(12, config.categories.length - 1);
    if (currentSlots < config.categories.length + 1) {
       config.settings.totalSlots = config.categories.length + 1;
    }

    // Écrit à la fois la config (slots) et les services
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json(newCategory, { status: 201 });
  }

  if (type === 'service') {
    const catIndex = config.categories.findIndex(c => c.id === body.categoryId);
    if (catIndex === -1) return NextResponse.json({ error: 'Category not found' }, { status: 404 });

    const newService: Service = {
      id: randomUUID(),
      name: body.name || 'Nouveau',
      logo: body.logo || '',
      localUrl: body.localUrl || '',
      secondaryUrl: body.secondaryUrl || '',
      secondaryLogo: body.secondaryLogo || '',
      ...(body.proxyUrl ? { proxyUrl: body.proxyUrl } : {}),
      ...(body.proxyFirst === true ? { proxyFirst: true } : {}),
    };
    config.categories[catIndex].services.push(newService);
    
    // N'écrit que le fichier services.json
    if (!writeServices(config.categories)) return persistenceError();
    return NextResponse.json(newService, { status: 201 });
  }

  if (type === 'device') {
    if (!config.devices) config.devices = [];

    const newId = randomUUID();
    const newDevice: Device = {
      id: newId,
      name: body.name || 'Nouvel appareil',
      host: body.host || '',
      icon: body.icon || '🖥️',
      statStyle: body.statStyle || 'horizontal',
      hideValues: body.hideValues || false,
      colsDesktop: body.colsDesktop !== undefined ? body.colsDesktop : 3,
      colsMobile: body.colsMobile !== undefined ? body.colsMobile : 3,
      stats: [],
    };

    if (body.ssh) newDevice.ssh = sshOf(body.ssh);
    if (body.source) {
      newDevice.source = sourceOf(body.source);
    } else if (body.api) {
      newDevice.api = {
        type: body.api.type,
        url: '',
        ip: body.api.ip,
        port: body.api.port,
        username: body.api.username,
        nodeName: body.api.nodeName,
        vmid: body.api.vmid,
        vmType: body.api.vmType,
        ...(body.api.allowSelfSigned === true ? { allowSelfSigned: true } : {}),
        ...(body.api.target ? { target: body.api.target } : {}),
      };

      const connection = getDeviceIntegration(body.api.type)?.connect(body.api);
      if (connection) {
        newDevice.api.url = connection.url;
        if (connection.token) newDevice.api.token = connection.token;
      }
    }

    config.devices.push(newDevice);
    if (!writeConfig(config)) return persistenceError();

    // Strip sensitive info before returning
    const safeDevice = JSON.parse(JSON.stringify(newDevice));
    if (safeDevice.api?.token) safeDevice.api.token = '********';
    return NextResponse.json(safeDevice, { status: 201 });
  }

  if (type === 'dockerHost') {
    if (!config.dockerHosts) config.dockerHosts = [];
    const newHost = dockerHostOf(body, randomUUID());
    config.dockerHosts.push(newHost);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ...newHost, ...(newHost.token ? { token: '********' } : {}) }, { status: 201 });
  }
  if (type === 'dockerAction') {
    if (!config.dockerActions) config.dockerActions = [];
    const newAction = {
      id: randomUUID(),
      name: body.name || 'New Action',
      icon: body.icon || 'Play',
      actionType: body.actionType || 'start',
      targets: body.targets || [],
    };
    config.dockerActions.push(newAction);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json(newAction, { status: 201 });
  }
  if (type === 'localEvent') {
    if (!config.localEvents) config.localEvents = [];
    const newEvent = {
      id: randomUUID(),
      title: body.title || 'Nouvel événement',
      start: body.start,
      end: body.end,
      description: body.description,
      isAllDay: body.isAllDay || false
    };
    config.localEvents.push(newEvent);
    
    // N'écrit que le calendrier
    if (!writeCalendar(config.localEvents)) return persistenceError();
    return NextResponse.json(newEvent, { status: 201 });
  }

  return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
}

async function handlePUT(req: NextRequest) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  const parsed = await parseConfigBody(req, CONFIG_PUT_TYPES, 'PUT');
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const config = readConfig();
  const type = parsed.type;

  if (type === 'integration') {
    // One saved connection; secrets sent masked or empty are kept. A new
    // monitoring connection gets its own id (several per type are allowed).
    const update = body.integration;
    if (!update.id && isMonitoringType(update.type)) update.id = `${update.type}-${randomUUID().slice(0, 8)}`;
    let instance;
    try {
      instance = upsertInstance(config, update);
    } catch (error) {
      if (error instanceof SecretReuseError) return NextResponse.json({ error: error.message }, { status: 400 });
      throw error;
    }
    if (!writeConfig(config)) return persistenceError();
    const safe = JSON.parse(JSON.stringify(instance)) as typeof instance;
    maskInstanceSecrets({ integrations: [safe] });
    return NextResponse.json(safe);
  }

  if (type === 'guestProtection') {
    const instance = config.integrations?.find(item => item.id === body.integrationId && item.type === 'proxmox');
    if (!instance) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    instance.settings = { ...instance.settings, protected: withProtection(instance.settings, body.guest, body.on) };
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'guestAccess') {
    if (!config.integrations?.some(instance => instance.id === body.integrationId && instance.type === 'proxmox')) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const id = guestAccessId(body.integrationId, body.guest);
    const list = config.guestAccess ?? [], previous = list.find(item => item.id === id);
    const next = body.ssh ? { id, integrationId: body.integrationId, guest: body.guest, name: body.name || previous?.name || body.guest, ssh: nextSsh(previous?.ssh, body.ssh) } : null;
    if (JSON.stringify(next?.ssh) !== JSON.stringify(previous?.ssh)) closeMachineTerminals(id);
    config.guestAccess = next ? (previous ? list.map(item => (item.id === id ? next : item)) : [...list, next]) : list.filter(item => item.id !== id);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'reorder') {
    config.categories = body.categories;
    if (!writeServices(config.categories)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'reorderDevices') {
    if (!config.devices) config.devices = [];

    // Preserve sensitive tokens from existing devices
    const newDevices = (body.devices as Device[]).map(newDevice => {
      const existingDevice = (config.devices || []).find(d => d.id === newDevice.id);
      if (existingDevice && existingDevice.api?.token && newDevice.api?.token === '********') {
        // Keep the original token if the new one is masked
        newDevice.api.token = existingDevice.api.token;
      }
      // An order changes no terminal access (nor its trusted fingerprint).
      if (existingDevice?.ssh) newDevice.ssh = existingDevice.ssh;
      else delete newDevice.ssh;
      return newDevice;
    });

    config.devices = newDevices;
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'category') {
    const cat = config.categories.find(c => c.id === body.id);
    if (!cat) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (body.title !== undefined) cat.title = body.title;
    if (body.emoji !== undefined) cat.emoji = body.emoji;
    if (body.isSecret !== undefined) cat.isSecret = body.isSecret;
    if (body.services !== undefined) cat.services = body.services;
    if (body.layout !== undefined) cat.layout = body.layout;
    if (!writeServices(config.categories)) return persistenceError();
    return NextResponse.json(cat);
  }

  if (type === 'service') {
    for (const cat of config.categories) {
      const svc = cat.services.find(s => s.id === body.id);
      if (svc) {
        if (body.name !== undefined) svc.name = body.name;
        if (body.logo !== undefined) svc.logo = body.logo;
        if (body.localUrl !== undefined) svc.localUrl = body.localUrl;
        if (body.secondaryUrl !== undefined) svc.secondaryUrl = body.secondaryUrl;
        if (body.secondaryLogo !== undefined) svc.secondaryLogo = body.secondaryLogo;
        if (body.proxyUrl !== undefined) { if (body.proxyUrl) svc.proxyUrl = body.proxyUrl; else delete svc.proxyUrl; }
        if (body.proxyFirst !== undefined) { if (body.proxyFirst === true) svc.proxyFirst = true; else delete svc.proxyFirst; }
        // Keep tailscaleUrl setter for backwards compatibility if clients still send it
        if (body.tailscaleUrl !== undefined) svc.tailscaleUrl = body.tailscaleUrl;
        if (!writeServices(config.categories)) return persistenceError();
        return NextResponse.json(svc);
      }
    }
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  if (type === 'settings') {
    if (body.uiLanguage !== undefined) config.settings.uiLanguage = body.uiLanguage;
    if (body.title !== undefined) config.settings.title = body.title;
    if (body.titleMobile !== undefined) config.settings.titleMobile = body.titleMobile;
    if (body.titleLogo !== undefined) config.settings.titleLogo = body.titleLogo;
    if (body.titleFont !== undefined) config.settings.titleFont = body.titleFont;
    if (body.titleAnimation !== undefined) config.settings.titleAnimation = body.titleAnimation;
    if (body.showMonitor !== undefined) config.settings.showMonitor = body.showMonitor;
    if (body.totalSlots !== undefined) config.settings.totalSlots = body.totalSlots;
    if (body.dockPosition !== undefined) config.settings.dockPosition = body.dockPosition;
    if (body.hideDock !== undefined) config.settings.hideDock = body.hideDock;

    
    if (body.extensionOrder !== undefined) config.settings.tabOrder = body.extensionOrder;
    if (body.tabOrder !== undefined) config.settings.tabOrder = body.tabOrder;
    if (body.widgetsOrder !== undefined) config.settings.widgetsOrder = body.widgetsOrder;
    if (body.widgetsTotalSlots !== undefined) config.settings.widgetsTotalSlots = body.widgetsTotalSlots;
    
    if (body.hiddenExtensions !== undefined) config.settings.hiddenTabs = body.hiddenExtensions;
    if (body.hiddenTabs !== undefined) config.settings.hiddenTabs = body.hiddenTabs;
    if (body.tabIcons !== undefined) config.settings.tabIcons = body.tabIcons;
    if (body.theme !== undefined) config.settings.theme = body.theme;
    if (body.customThemes !== undefined) config.settings.customThemes = readCustomThemes(body.customThemes);
    if (body.mode !== undefined) config.settings.mode = body.mode;
    if (body.accentColor !== undefined) config.settings.accentColor = body.accentColor || undefined;
    if (body.accentPresence !== undefined) config.settings.accentPresence = body.accentPresence;
    if (body.favoriteColors !== undefined) config.settings.favoriteColors = body.favoriteColors;
    if (body.tabs !== undefined) config.settings.tabs = body.tabs;
    if (body.homeWidgets !== undefined) config.settings.homeWidgets = body.homeWidgets;
    if (body.panels !== undefined) config.settings.panels = body.panels;
    if (body.networkTopology !== undefined) config.settings.networkTopology = body.networkTopology;

    // Advanced UI Customization Toggles
    if (body.hideWidgetTitles !== undefined) config.settings.hideWidgetTitles = body.hideWidgetTitles;
    if (body.hideCategoryTitles !== undefined) config.settings.hideCategoryTitles = body.hideCategoryTitles;
    if (body.categoryTitlePosition !== undefined) config.settings.categoryTitlePosition = body.categoryTitlePosition;
    if (body.calendarUrl !== undefined) config.settings.calendarUrl = body.calendarUrl;
    if (body.clockDesign !== undefined) config.settings.clockDesign = body.clockDesign;
    if (body.clockTimezone !== undefined) config.settings.clockTimezone = body.clockTimezone;
    if (body.customCss !== undefined) config.settings.customCss = sanitizeCustomCss(body.customCss);
    if (body.backgroundImage !== undefined) config.settings.backgroundImage = body.backgroundImage;
    if (body.mobileWallpaper !== undefined) config.settings.mobileWallpaper = body.mobileWallpaper;
    if (body.enablePerfMonitor !== undefined) config.settings.enablePerfMonitor = body.enablePerfMonitor;
    
    // Dynamically save all widget specific states (hide[Widget], [widget]Sidebar, [widget]Order, [widget]Props) with validation
    const dynamicSettings = config.settings as typeof config.settings & Record<string, unknown>;
    Object.keys(body).forEach(key => {
      if (key.startsWith('hide') || key.endsWith('Sidebar') || key.endsWith('Order') || key.endsWith('Props')) {
        // Validation of key format to prevent prototype pollution or other injections
        if (!/^[a-zA-Z0-9_]+$/.test(key)) return;
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') return;
        
        const val = body[key];
        // Validate values
        if (key.startsWith('hide')) {
          if (typeof val === 'boolean') {
            dynamicSettings[key] = val;
          }
        } else if (key.endsWith('Sidebar')) {
          if (typeof val === 'string' || typeof val === 'boolean') {
            dynamicSettings[key] = val;
          }
        } else if (key.endsWith('Order')) {
          if (typeof val === 'number' || (Array.isArray(val) && val.every(item => typeof item === 'string' || typeof item === 'number'))) {
            dynamicSettings[key] = val;
          }
        } else if (key.endsWith('Props')) {
          if (val && typeof val === 'object' && !Array.isArray(val)) {
            // Simple check: make sure keys of Props are safe alphanumeric strings
            const propsRecord = val as Record<string, unknown>;
            const safeProps: Record<string, unknown> = {};
            let isSafe = true;
            Object.keys(val).forEach(propKey => {
              if (!/^[a-zA-Z0-9_-]+$/.test(propKey) || propKey === '__proto__' || propKey === 'constructor' || propKey === 'prototype') {
                isSafe = false;
                return;
              }
              safeProps[propKey] = propsRecord[propKey];
            });
            if (isSafe) {
              dynamicSettings[key] = safeProps;
            }
          }
        }
      }
    });
    if (body.weatherLocation !== undefined) config.settings.weatherLocation = body.weatherLocation;
    if (body.weatherLocations !== undefined) config.settings.weatherLocations = body.weatherLocations;
    if (body.rssFeeds !== undefined) config.settings.rssFeeds = body.rssFeeds;
    if (body.bookmarks !== undefined) config.settings.bookmarks = body.bookmarks;
    if (body.marketSymbols !== undefined) config.settings.marketSymbols = body.marketSymbols;
    if (body.quotes !== undefined) config.settings.quotes = body.quotes;
    if (body.quoteProviders !== undefined) config.settings.quoteProviders = body.quoteProviders;
    if (body.activeWeatherLocationId !== undefined) config.settings.activeWeatherLocationId = body.activeWeatherLocationId;
    if (body.weatherWidgetStyle !== undefined) config.settings.weatherWidgetStyle = body.weatherWidgetStyle;
    if (body.dockerContainersStyle !== undefined) config.settings.dockerContainersStyle = body.dockerContainersStyle;
    if (body.dockerContainersAutoScroll !== undefined) config.settings.dockerContainersAutoScroll = body.dockerContainersAutoScroll;
    if (body.allowDockerActions !== undefined) config.settings.allowDockerActions = body.allowDockerActions;
    
    // Appearance Profiles
    if (body.appearanceProfiles !== undefined) {
      config.appearanceProfiles = body.appearanceProfiles;
    }
    if (body.mobileAppearanceProfiles !== undefined) {
      config.settings.mobileAppearanceProfiles = body.mobileAppearanceProfiles;
    }
    
    if (body.globalFont !== undefined) config.settings.globalFont = body.globalFont;
    if (body.interfaceFont !== undefined) config.settings.interfaceFont = body.interfaceFont;
    if (body.borderRadius !== undefined) config.settings.borderRadius = body.borderRadius;
    if (body.cardOpacity !== undefined) config.settings.cardOpacity = body.cardOpacity;
    if (body.surfaceBlur !== undefined) config.settings.surfaceBlur = body.surfaceBlur;
    if (body.wallpaperTheme !== undefined) { if (body.wallpaperTheme) config.settings.wallpaperTheme = body.wallpaperTheme; else delete config.settings.wallpaperTheme; }
    if (body.wallpaperDim !== undefined) config.settings.wallpaperDim = body.wallpaperDim;
    if (body.softEdges !== undefined) config.settings.softEdges = body.softEdges;
    if (body.newsSeen !== undefined) config.settings.newsSeen = body.newsSeen;
    if (body.onboardingDismissed !== undefined) config.settings.onboardingDismissed = body.onboardingDismissed;
    if (body.tasks !== undefined) config.settings.tasks = { ...(config.settings.tasks ?? {}), ...body.tasks };
    if (body.hideOutlines !== undefined) config.settings.hideOutlines = body.hideOutlines;
    if (body.emojiTheme !== undefined) config.settings.emojiTheme = body.emojiTheme;
    
    // Header & Mobile Customizations
    if (body.headerLayoutDesktop !== undefined) config.settings.headerLayoutDesktop = body.headerLayoutDesktop;
    if (body.headerLayoutMobile !== undefined) config.settings.headerLayoutMobile = body.headerLayoutMobile;
    if (body.hideHeaderTitle !== undefined) config.settings.hideHeaderTitle = body.hideHeaderTitle;
    if (body.hideHeaderSearch !== undefined) config.settings.hideHeaderSearch = body.hideHeaderSearch;
    if (body.hideHeaderMenu !== undefined) config.settings.hideHeaderMenu = body.hideHeaderMenu;
    if (body.showHeaderMenuIcons !== undefined) config.settings.showHeaderMenuIcons = body.showHeaderMenuIcons;
    if (body.pageMenu !== undefined) config.settings.pageMenu = body.pageMenu;
    if (body.pageButtons !== undefined) config.settings.pageButtons = body.pageButtons;
    if (body.showPingDetails !== undefined) config.settings.showPingDetails = body.showPingDetails;
    if (body.networkGraphStats !== undefined) config.settings.networkGraphStats = body.networkGraphStats;
    if (body.pingIndicatorMode !== undefined) config.settings.pingIndicatorMode = body.pingIndicatorMode;
    if (body.mobileTheme !== undefined) config.settings.mobileTheme = body.mobileTheme;
    if (body.mobileGlobalFont !== undefined) config.settings.mobileGlobalFont = body.mobileGlobalFont;
    if (body.mobileBorderRadius !== undefined) config.settings.mobileBorderRadius = body.mobileBorderRadius;
    if (body.mobileCardOpacity !== undefined) config.settings.mobileCardOpacity = body.mobileCardOpacity;
    if (body.mobileTitleAnimation !== undefined) config.settings.mobileTitleAnimation = body.mobileTitleAnimation;
    if (body.securityMode !== undefined) {
      // Anonymous visitors of a public dashboard see what the viewer account may see: it must exist.
      if (body.securityMode === 'public' && !isDemoMode() && !ensureViewerAccount()) throw new Error('Cannot create the viewer account.');
      config.settings.securityMode = body.securityMode;
    }
    
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json(config.settings);
  }

  if (type === 'device') {
    if (!config.devices) config.devices = [];
    const device = config.devices.find((d: Device) => d.id === body.id);
    if (!device) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (body.name !== undefined) device.name = body.name;
    if (body.host !== undefined) device.host = body.host;
    if (body.icon !== undefined) device.icon = body.icon;
    if (body.statStyle !== undefined) device.statStyle = body.statStyle;
    if (body.hideValues !== undefined) device.hideValues = body.hideValues;
    if (body.colsDesktop !== undefined) device.colsDesktop = body.colsDesktop;
    if (body.colsMobile !== undefined) device.colsMobile = body.colsMobile;
    if (body.ssh !== undefined) {
      if (body.ssh) {
        const next = nextSsh(device.ssh, body.ssh);
        if (JSON.stringify(next) !== JSON.stringify(device.ssh ?? null)) closeMachineTerminals(device.id);
        device.ssh = next;
      } else if (device.ssh) {
        closeMachineTerminals(device.id);
        delete device.ssh;
      }
    }

    if (body.source !== undefined) {
      // A saved connection replaces a connection stored on the device.
      if (body.source) { device.source = sourceOf(body.source); delete device.api; }
      else delete device.source;
    } else if (body.api) {
      const oldApiObj: Partial<DeviceApiConfig> = device.api || {};
      // A stored token is only kept for the same platform and address.
      const isChangingPlatform = oldApiObj.type !== body.api.type || oldApiObj.ip !== body.api.ip || oldApiObj.port !== body.api.port;

      // Check if username or password was specifically sent in the PUT request
      const updatingCredentials = body.api.password !== undefined || body.api.username !== undefined;

      device.api = {
        type: body.api.type,
        url: '',
        ip: body.api.ip,
        port: body.api.port,
        username: body.api.username !== undefined ? body.api.username : oldApiObj.username,
        nodeName: body.api.nodeName,
        vmid: body.api.vmid,
        vmType: body.api.vmType,
        token: (isChangingPlatform || updatingCredentials) ? undefined : oldApiObj.token,
        ...(body.api.allowSelfSigned === true ? { allowSelfSigned: true } : {}),
        ...(body.api.target ? { target: body.api.target } : {}),
      };

      // The integration builds the endpoint; credentials are rebuilt only when
      // sent, an empty secret keeping the stored one.
      const connection = getDeviceIntegration(body.api.type)?.connect(body.api, isChangingPlatform ? undefined : oldApiObj.token);
      if (connection) {
        device.api.url = connection.url;
        if (updatingCredentials) device.api.token = connection.token;
      }
    }

    if (!writeConfig(config)) return persistenceError();

    // Strip sensitive info before returning
    const safeDevice = JSON.parse(JSON.stringify(device));
    if (safeDevice.api?.token) safeDevice.api.token = '********';
    return NextResponse.json(safeDevice);
  }

  if (type === 'dockerHost') {
    const hostIndex = (config.dockerHosts ?? []).findIndex(host => host.id === body.id);
    if (hostIndex === -1) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const existingHost = config.dockerHosts![hostIndex];
    const connection = body.connection ?? 'tcp';
    const relay = connection === 'portainer' || connection === 'dockhand';
    const keepToken = !body.token || body.token === '********';
    const update = {
      ...body,
      token: relay && keepToken
        ? (existingHost.type === connection ? existingHost.token : undefined)
        : body.token,
    };
    try {
      validateConfigMutationBody(update, 'dockerHost', 'POST');
    } catch (error) {
      if (error instanceof RequestValidationError) return NextResponse.json({ error: error.message }, { status: error.status });
      throw error;
    }
    const host = dockerHostOf(update, existingHost.id);
    config.dockerHosts![hostIndex] = host;
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ...host, ...(host.token ? { token: '********' } : {}) });
  }

  if (type === 'reorderDockerHosts') {
    const hosts = config.dockerHosts ?? [];
    const hostsById = new Map(hosts.map(host => [host.id, host]));
    const ids = body.ids as string[];
    if (ids.some(id => !hostsById.has(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const selectedIds = new Set(ids);
    config.dockerHosts = [
      ...ids.map(id => hostsById.get(id)!),
      ...hosts.filter(host => !selectedIds.has(host.id)),
    ];
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'homeWidgetProps') {
    if (!config.settings.homeWidgets) config.settings.homeWidgets = [];
    const widget = config.settings.homeWidgets.find(w => w.id === body.id);
    if (!widget) return NextResponse.json({ error: 'Widget not found' }, { status: 404 });
    if (!widget.props) widget.props = {};
    widget.props = { ...widget.props, ...body.props };
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json(widget);
  }

  if (type === 'reorderDockerActions') {
    if (!config.dockerActions) config.dockerActions = [];
    config.dockerActions = body.dockerActions;
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'dockerAction') {
    if (!config.dockerActions) config.dockerActions = [];
    const action = config.dockerActions.find(a => a.id === body.id);
    if (!action) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    if (body.name !== undefined) action.name = body.name;
    if (body.icon !== undefined) action.icon = body.icon;
    if (body.actionType !== undefined) action.actionType = body.actionType;
    if (body.targets !== undefined) action.targets = body.targets;

    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json(action);
  }

  if (type === 'localEvent') {
    if (!config.localEvents) config.localEvents = [];
    const event = config.localEvents.find(e => e.id === body.id);
    if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    try { validateCalendarDates(body.start ?? event.start, body.end ?? event.end); }
    catch (error) { if (error instanceof RequestValidationError) return NextResponse.json({ error: error.message }, { status: error.status }); throw error; }
    if (body.title !== undefined) event.title = body.title;
    if (body.start !== undefined) event.start = body.start;
    if (body.end !== undefined) event.end = body.end;
    if (body.description !== undefined) event.description = body.description;
    if (body.isAllDay !== undefined) event.isAllDay = body.isAllDay;

    if (!writeCalendar(config.localEvents)) return persistenceError();
    return NextResponse.json(event);
  }

  return NextResponse.json({ error: 'Unknown update type' }, { status: 400 });
}

async function handleDELETE(req: NextRequest) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  const { searchParams } = new URL(req.url);
  const rawType = searchParams.get('type');
  const rawId = searchParams.get('id');

  if (!rawType || !rawId) return NextResponse.json({ error: 'Missing params' }, { status: 400 });

  let type: typeof CONFIG_DELETE_TYPES[number];
  let id: string;
  try {
    type = readEnum({ type: rawType }, 'type', CONFIG_DELETE_TYPES, true)!;
    id = assertSafeIdentifier(rawId);
  } catch (error: unknown) {
    if (error instanceof RequestValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    throw error;
  }

  const config = readConfig();

  if (type === 'category') {
    config.categories = config.categories.filter(c => c.id !== id);
    if (!writeConfig(config)) return persistenceError(); // Écrit la config de base et services
    return NextResponse.json({ ok: true });
  }

  if (type === 'service') {
    for (const cat of config.categories) {
      cat.services = cat.services.filter(s => s.id !== id);
    }
    if (!writeServices(config.categories)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'integration') {
    // Devices using it keep their source and show it as missing.
    config.integrations = (config.integrations ?? []).filter(instance => instance.id !== id);
    // The access to its virtual machines goes with it.
    for (const access of config.guestAccess ?? []) if (access.integrationId === id) closeMachineTerminals(access.id);
    if (config.guestAccess) config.guestAccess = config.guestAccess.filter(access => access.integrationId !== id);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'device') {
    if (!config.devices) config.devices = [];
    config.devices = config.devices.filter((d: Device) => d.id !== id);
    if (id) closeMachineTerminals(id);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'dockerHost') {
    if (!config.dockerHosts) config.dockerHosts = [];
    config.dockerHosts = config.dockerHosts.filter(h => h.id !== id);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'dockerAction') {
    if (!config.dockerActions) config.dockerActions = [];
    config.dockerActions = config.dockerActions.filter(a => a.id !== id);
    if (!writeConfig(config)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  if (type === 'localEvent') {
    if (!config.localEvents) config.localEvents = [];
    config.localEvents = config.localEvents.filter(e => e.id !== id);
    if (!writeCalendar(config.localEvents)) return persistenceError();
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
}

export function GET(req: NextRequest) {
  return withDemoSession(req, () => handleGET(req));
}

export function POST(req: NextRequest) {
  return withDemoSession(req, () => handlePOST(req));
}

export function PUT(req: NextRequest) {
  return withDemoSession(req, () => handlePUT(req));
}

export function DELETE(req: NextRequest) {
  return withDemoSession(req, () => handleDELETE(req));
}
