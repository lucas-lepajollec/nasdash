import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Category, DashboardConfig, LocalCalendarEvent, NetworkTopology } from './types';
import { encrypt, decrypt } from './crypto';
import { LegacyConfigData, migrateLegacySplitFiles } from './configMigration';
import { getDataDirectory } from './dataDirectory';
import { preserveCorruptFile } from './corruptFileRecovery';
import { clearInterruptedWrites, recoverInterruptedWrite, writeFileTransaction, writeNewFile } from './fileTransaction';
import { decryptConfigSecrets, encryptConfigSecrets } from './configSecrets';
import { isDemoMode } from './demoMode';
import { getDemoSessionConfig, setDemoSessionConfig } from './demoSession';
import { createRollingDemoCalendar } from './demoCalendar';
import { mapInstanceSecrets, migrateLegacyIntegrations } from '@/integrations/instances';
import { migrateDeviceConnections } from '@/integrations/sources';
import { migrateWallpapers } from './uploads';

function hasLegacyIntegrationSettings(config: { settings?: object }): boolean {
  return Boolean(config.settings && ('tailscaleTailnet' in config.settings || 'tailscaleClientId' in config.settings || 'tailscaleClientSecret' in config.settings));
}

const DATA_DIR = getDataDirectory();
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const SERVICES_PATH = path.join(DATA_DIR, 'services.json');
/** Settings of config.example.json that describe a new installation only, never backfilled into an existing one. */
export const FRESH_INSTALL_SETTINGS: ReadonlySet<string> = new Set([
  'setupPending', 'securityMode', 'title', 'interfaceFont', 'tabOrder', 'tabIcons', 'backgroundImage', 'cardOpacity', 'surfaceBlur', 'wallpaperDim', 'emojiTheme',
]);
const TOPOLOGY_PATH = path.join(DATA_DIR, 'topology.json');
const CALENDAR_PATH = path.join(DATA_DIR, 'calendar.json');
const LOGOS_DIR = path.join(DATA_DIR, 'logos');

type MutableDashboardConfig = Omit<DashboardConfig, 'categories' | 'localEvents'> & {
  categories?: Category[];
  localEvents?: LocalCalendarEvent[];
};

interface ConfigRuntimeGlobal {
  __cachedConfig?: MutableDashboardConfig | null;
  __cachedConfigMtime?: number;
  __cachedServices?: Category[] | null;
  __cachedServicesMtime?: number;
  __cachedTopology?: NetworkTopology | null;
  __cachedTopologyMtime?: number;
  __cachedCalendar?: LocalCalendarEvent[] | null;
  __cachedCalendarMtime?: number;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const configGlobal = globalThis as typeof globalThis & ConfigRuntimeGlobal;
const globalAny = configGlobal;
if (!configGlobal.__cachedConfig) configGlobal.__cachedConfig = null;
if (!configGlobal.__cachedServices) configGlobal.__cachedServices = null;
if (!configGlobal.__cachedTopology) configGlobal.__cachedTopology = null;
if (!configGlobal.__cachedCalendar) configGlobal.__cachedCalendar = null;

export function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(LOGOS_DIR)) fs.mkdirSync(LOGOS_DIR, { recursive: true });
  } catch (e) {
    console.error("⚠️ PERMISSION ERROR: Cannot write to the data directory. Check its ownership and write permissions for the NasDash runtime user.", e);
  }
}

export function safeWriteFileSync(filePath: string, data: string | Buffer, options?: { mode?: number }) {
  ensureDataDir();
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
  try {
    writeNewFile(tempPath, data, options?.mode);
    fs.renameSync(tempPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {}
    throw err;
  }
}

const looked = new Set<string>();
/** Once per start and file, before anything takes the place of a missing one: what an interrupted save left is used, then cleared. */
function settleInterruptedWrite(file: string) {
  if (isDemoMode() || (looked.has(file) && fs.existsSync(file))) return;
  looked.add(file);
  try {
    const name = path.basename(file), used = recoverInterruptedWrite(file);
    if (used) console.warn(`[NASDASH] ${name} was missing after an interrupted save: brought back from ${used}.`);
    const older = clearInterruptedWrites(file);
    if (older.length && !used) console.warn(`[NASDASH] An interrupted save once left ${older.join(', ')}. If settings were lost then, stop NasDash and rename it to ${name}; otherwise it can be deleted.`);
  } catch (error) {
    console.error(`[NASDASH] Cannot look for what an interrupted save of ${path.basename(file)} left.`, error);
  }
}

interface SplitFile<T extends object> {
  path: string;
  example: string;
  value: '__cachedServices' | '__cachedTopology' | '__cachedCalendar';
  mtime: '__cachedServicesMtime' | '__cachedTopologyMtime' | '__cachedCalendarMtime';
  empty: () => T;
  accepts: (value: unknown) => boolean;
}

const SERVICES: SplitFile<Category[]> = {
  path: SERVICES_PATH, example: 'services.example.json', value: '__cachedServices', mtime: '__cachedServicesMtime',
  empty: () => [], accepts: Array.isArray,
};
const TOPOLOGY: SplitFile<NetworkTopology> = {
  path: TOPOLOGY_PATH, example: 'topology.example.json', value: '__cachedTopology', mtime: '__cachedTopologyMtime',
  empty: () => ({ nodes: [], groups: [], connections: [] }), accepts: value => !!value && typeof value === 'object' && !Array.isArray(value),
};
const CALENDAR: SplitFile<LocalCalendarEvent[]> = {
  path: CALENDAR_PATH, example: 'calendar.example.json', value: '__cachedCalendar', mtime: '__cachedCalendarMtime',
  empty: () => [], accepts: Array.isArray,
};

/** Files whose content could be neither read nor copied: nothing may be written over them. */
const untouchable = new Set<string>();

function assertWritable(...files: string[]) {
  const blocked = files.filter(file => untouchable.has(file)).map(file => path.basename(file));
  if (blocked.length) throw new Error(`${blocked.join(', ')} cannot be read: it is left as it is until its permissions are fixed.`);
}

/**
 * One data file, from memory while it has not changed on disk. Damaged
 * content is copied next to it (`<name>.corrupt-<date>`) before an empty
 * list takes its place; a file that can be neither read nor copied is shown
 * empty and stays untouched.
 */
function readSplitFile<T extends object>(file: SplitFile<T>): T {
  const name = path.basename(file.path);
  const cached = globalAny[file.value] as T | null | undefined;
  if (!cached) settleInterruptedWrite(file.path);
  let mtime: number | undefined;
  try { mtime = fs.statSync(file.path).mtimeMs; } catch { /* not there yet */ }
  if (cached && (mtime === undefined || mtime === globalAny[file.mtime])) return cloneJson(cached);

  if (mtime === undefined) {
    const example = path.join(DATA_DIR, file.example);
    try {
      if (fs.existsSync(example)) fs.copyFileSync(example, file.path);
    } catch (error) {
      console.error(`Cannot copy ${file.example}`, error);
    }
  }

  let value = file.empty();
  if (fs.existsSync(file.path)) {
    try {
      const stored: unknown = JSON.parse(fs.readFileSync(file.path, 'utf-8'));
      if (!file.accepts(stored)) throw new SyntaxError(`${name} does not hold the expected data`);
      value = stored as T;
      untouchable.delete(file.path);
    } catch (error) {
      try {
        const recovery = preserveCorruptFile(file.path);
        console.error(`[NASDASH] ${name} is damaged: a copy is kept as ${path.basename(recovery)} and an empty one replaces it.`, error);
        if (!isDemoMode()) safeWriteFileSync(file.path, JSON.stringify(value, null, 2));
      } catch (failure) {
        untouchable.add(file.path);
        console.error(`[NASDASH] ${name} cannot be read; it will not be replaced.`, failure);
        return value;
      }
    }
  }
  try { globalAny[file.mtime] = fs.statSync(file.path).mtimeMs; } catch { globalAny[file.mtime] = undefined; }
  Object.assign(globalAny, { [file.value]: cloneJson(value) });
  return value;
}

let demoRevision: string | undefined;
/** Changes with the bundled demo's pages, services and settings. */
function readDemoRevision(): string {
  if (demoRevision) return demoRevision;
  const hash = createHash('sha256');
  for (const file of ['config.json', 'services.json', 'pages.json']) {
    try { hash.update(fs.readFileSync(path.join(DATA_DIR, file))); } catch { /* Not part of this demo. */ }
  }
  return demoRevision = hash.digest('hex').slice(0, 12);
}

export function readConfig(): DashboardConfig {
  if (isDemoMode()) {
    const sessionConfig = getDemoSessionConfig();
    if (sessionConfig) return sessionConfig;
  }
  ensureDataDir();

  // 1. Lire la configuration de base (avec cache + mtime)
  let shouldReadConfig = !globalAny.__cachedConfig;
  if (shouldReadConfig) settleInterruptedWrite(CONFIG_PATH);
  try {
    const mtime = fs.statSync(CONFIG_PATH).mtimeMs;
    if (!globalAny.__cachedConfigMtime || mtime !== globalAny.__cachedConfigMtime) {
      shouldReadConfig = true;
      globalAny.__cachedConfigMtime = mtime;
    }
  } catch {}

  let configData: MutableDashboardConfig | null = null;
  let needDefault = false;
  let configFileInvalid = false;
  let canPersistRecoveredConfig = true;

  if (globalAny.__cachedConfig && !shouldReadConfig) {
    configData = JSON.parse(JSON.stringify(globalAny.__cachedConfig));
  } else {
    if (!fs.existsSync(CONFIG_PATH)) {
      needDefault = true;
    } else {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf-8').trim();
      if (!raw || raw === '{}' || raw === '[]') {
        needDefault = true;
        configFileInvalid = true;
      } else {
        try {
          configData = JSON.parse(raw) as MutableDashboardConfig;
          // Minimal validation to consider it's not "empty"
          if (!configData || (!configData.categories && !configData.devices && !configData.settings)) {
            needDefault = true;
            configFileInvalid = true;
          }
        } catch {
          needDefault = true;
          configFileInvalid = true;
        }
      }
    }

    if (needDefault || !configData) {
      if (configFileInvalid) {
        try {
          const recoveryPath = preserveCorruptFile(CONFIG_PATH);
          console.error(`[NASDASH] Invalid configuration preserved before recovery: ${recoveryPath}`);
        } catch (error) {
          canPersistRecoveredConfig = false;
          console.error(
            "[NASDASH] Cannot preserve invalid config.json; the original file will not be replaced.",
            error,
          );
        }
      }

      const examplePath = path.join(DATA_DIR, 'config.example.json');
      if (fs.existsSync(examplePath)) {
        try {
          const exampleData = fs.readFileSync(examplePath, 'utf-8');
          configData = JSON.parse(exampleData) as MutableDashboardConfig;
          if (configFileInvalid || globalAny.__cachedConfig || fs.existsSync(SERVICES_PATH)) {
            // A configuration rebuilt on an existing installation: private, and never the new-installation guide.
            const { setupPending: _setupPending, ...kept } = configData.settings as DashboardConfig['settings'];
            void _setupPending;
            configData.settings = { ...kept, securityMode: 'private' } as DashboardConfig['settings'];
          }
          if (canPersistRecoveredConfig) {
            safeWriteFileSync(CONFIG_PATH, JSON.stringify(configData, null, 2));
            try {
              globalAny.__cachedConfigMtime = fs.statSync(CONFIG_PATH).mtimeMs;
            } catch {}
          }
        } catch (e) {
          console.error("⚠️ Cannot read or copy config.example.json:", e);
        }
      }

      if (!configData) {
        configData = getDefaultConfig();
        if (configFileInvalid || globalAny.__cachedConfig || fs.existsSync(SERVICES_PATH)) {
          configData.settings.securityMode = 'private';
        }
        if (canPersistRecoveredConfig) {
          try {
            safeWriteFileSync(CONFIG_PATH, JSON.stringify(configData, null, 2));
            try {
              globalAny.__cachedConfigMtime = fs.statSync(CONFIG_PATH).mtimeMs;
            } catch {}
          } catch (e) {
            console.error("⚠️ PERMISSION ERROR: Cannot create data/config.json. Using the configuration in memory.", e);
          }
        }
      }
    }

    configData ??= getDefaultConfig();

    // --- MIGRATION AUTOMATIQUE TRANSPARENTE EN 4 FICHIERS ---
    let migrated = migrateLegacySplitFiles(configData as unknown as LegacyConfigData, {
      services: {
        target: SERVICES_PATH,
        example: path.join(DATA_DIR, 'services.example.json'),
      },
      topology: {
        target: TOPOLOGY_PATH,
        example: path.join(DATA_DIR, 'topology.example.json'),
      },
      calendar: {
        target: CALENDAR_PATH,
        example: path.join(DATA_DIR, 'calendar.example.json'),
      },
    }, (filePath, data) => safeWriteFileSync(filePath, data));

    // D. Migration vers la configuration par panneaux (panels)
    if (configData.settings && !configData.settings.panels) {
      migrateConfigToPanels(configData);
      migrated = true;
    }

    // E. Identifiants d'intégrations (Tailscale) : settings → config.integrations.
    //    Une copie du fichier d'avant est gardée une fois (config.pre-integrations.json).
    if (hasLegacyIntegrationSettings(configData) && canPersistRecoveredConfig) {
      const backup = path.join(DATA_DIR, 'config.pre-integrations.json');
      try {
        if (!fs.existsSync(backup) && fs.existsSync(CONFIG_PATH)) fs.copyFileSync(CONFIG_PATH, backup);
      } catch (e) {
        console.error("⚠️ Cannot back up config.json before migrating integrations.", e);
      }
    }
    if (migrateLegacyIntegrations(configData)) {
      // Legacy secrets are already encrypted; encrypt() leaves those unchanged.
      mapInstanceSecrets(configData, encrypt);
      migrated = true;
    }

    // F. Connexions de surveillance : device.api → connexion enregistrée (config.integrations)
    //    + device.source. Une copie du fichier d'avant est gardée une fois (config.pre-sources.json).
    if (!isDemoMode() && (configData.devices ?? []).some(device => device.api && !device.source)) {
      const before = JSON.stringify(configData);
      if (migrateDeviceConnections(configData, decrypt, encrypt)) {
        if (canPersistRecoveredConfig) {
          const backup = path.join(DATA_DIR, 'config.pre-sources.json');
          try {
            if (!fs.existsSync(backup)) safeWriteFileSync(backup, JSON.stringify(JSON.parse(before), null, 2));
          } catch (e) {
            console.error("⚠️ Cannot back up config.json before migrating monitoring connections.", e);
          }
        }
        migrated = true;
      }
    }

    // G. Fonds d'écran : data/logos → data/wallpapers.
    if (!isDemoMode() && migrateWallpapers(configData)) migrated = true;

    if (migrated && canPersistRecoveredConfig) {
      try {
        safeWriteFileSync(CONFIG_PATH, JSON.stringify(configData, null, 2));
        try {
          globalAny.__cachedConfigMtime = fs.statSync(CONFIG_PATH).mtimeMs;
        } catch {}
      } catch (e) {
        console.error("⚠️ Cannot save the migrated configuration.", e);
      }
    }

    // F. Backfill missing settings from config.example.json to keep it up to date on disk
    try {
      const examplePath = path.join(DATA_DIR, 'config.example.json');
      if (fs.existsSync(examplePath)) {
        const exampleData = JSON.parse(fs.readFileSync(examplePath, 'utf-8'));
        if (exampleData && exampleData.settings) {
          let settingsChanged = false;
          if (!configData.settings) {
            configData.settings = { ...getDefaultConfig().settings };
            settingsChanged = true;
          }

          const settingsRecord = configData.settings as unknown as Record<string, unknown>;
          const exampleSettings = exampleData.settings as Record<string, unknown>;
          
          for (const [key, value] of Object.entries(exampleSettings)) {
            // The new-installation defaults stay with new installations: an upgraded one keeps its own behaviour
            // (no guide, its privacy mode, its look) when it never saved these settings.
            if (FRESH_INSTALL_SETTINGS.has(key)) continue;
            if (settingsRecord[key] === undefined) {
              settingsRecord[key] = value;
              settingsChanged = true;
            }
          }
          
          // Deep backfill for tabs settings
          if (exampleData.settings.tabs) {
            const exampleTabs = exampleData.settings.tabs as Record<string, unknown>;
            if (!settingsRecord.tabs) {
              settingsRecord.tabs = { ...exampleTabs };
              settingsChanged = true;
            } else {
              const configTabs = settingsRecord.tabs as Record<string, unknown>;
              for (const [key, value] of Object.entries(exampleTabs)) {
                if (configTabs[key] === undefined) {
                  configTabs[key] = value;
                  settingsChanged = true;
                } else if (typeof value === 'object' && value !== null) {
                  const configTab = configTabs[key] as Record<string, unknown>;
                  for (const [subKey, subValue] of Object.entries(value)) {
                    if (configTab[subKey] === undefined) {
                      configTab[subKey] = subValue;
                      settingsChanged = true;
                    }
                  }
                }
              }
            }
          }

          if (settingsChanged && canPersistRecoveredConfig) {
            safeWriteFileSync(CONFIG_PATH, JSON.stringify(configData, null, 2));
            try {
              globalAny.__cachedConfigMtime = fs.statSync(CONFIG_PATH).mtimeMs;
            } catch {}
            console.log('[NASDASH] ✅ Configuration settings backfilled with new default keys on disk.');
          }
        }
      }
    } catch (e) {
      console.error('[NASDASH] Failed to backfill missing settings:', e);
    }

    // Déchiffrer les paramètres sensibles avant la mise en cache en mémoire
    decryptConfigSecrets(configData);

    globalAny.__cachedConfig = JSON.parse(JSON.stringify(configData));
  }

  configData ??= getDefaultConfig();

  const categories = readSplitFile(SERVICES);
  const topology = readSplitFile(TOPOLOGY);
  let localEvents = readSplitFile(CALENDAR);

  if (isDemoMode()) {
    localEvents = createRollingDemoCalendar();
  }

  // 5. Assembler pour assurer la compatibilité
  const fullConfig: DashboardConfig = {
    ...configData,
    demoMode: isDemoMode(),
    ...(isDemoMode() ? { demoRevision: readDemoRevision() } : {}),
    categories,
    localEvents,
    settings: {
      ...configData.settings,
      networkTopology: topology
    }
  };

  if (fullConfig.categories) {
    fullConfig.categories.forEach((cat) => {
      if (cat.services) {
        cat.services.forEach((svc) => {
          if (svc.tailscaleUrl && !svc.secondaryUrl) {
            svc.secondaryUrl = svc.tailscaleUrl;
          }
        });
      }
    });
  }

  if (isDemoMode()) setDemoSessionConfig(fullConfig);
  return fullConfig;
}

export function writeConfig(config: DashboardConfig): boolean {
  const baseConfig: MutableDashboardConfig = cloneJson(config);
  delete baseConfig.demoMode;
  delete baseConfig.demoRevision;
  const categories = baseConfig.categories || [];
  const topology = baseConfig.settings?.networkTopology || { nodes: [], groups: [], connections: [] };
  const localEvents = baseConfig.localEvents || [];

  if (isDemoMode()) {
    if (setDemoSessionConfig(config)) return true;
    const cacheConfig: MutableDashboardConfig = cloneJson(config);
    delete cacheConfig.demoMode;
    delete cacheConfig.demoRevision;
    delete cacheConfig.categories;
    delete cacheConfig.localEvents;
    if (cacheConfig.settings) {
      delete cacheConfig.settings.networkTopology;
    }
    globalAny.__cachedConfig = cacheConfig;
    globalAny.__cachedServices = JSON.parse(JSON.stringify(categories));
    globalAny.__cachedTopology = JSON.parse(JSON.stringify(topology));
    globalAny.__cachedCalendar = JSON.parse(JSON.stringify(localEvents));
    return true;
  }

  ensureDataDir();

  delete baseConfig.categories;
  delete baseConfig.localEvents;
  if (baseConfig.settings) {
    delete baseConfig.settings.networkTopology;
  }

  // Chiffrer les secrets avant l'écriture sur le disque
  encryptConfigSecrets(baseConfig);

  try {
    assertWritable(SERVICES_PATH, TOPOLOGY_PATH, CALENDAR_PATH);
    writeFileTransaction([
      [CONFIG_PATH, JSON.stringify(baseConfig, null, 2)],
      [SERVICES_PATH, JSON.stringify(categories, null, 2)],
      [TOPOLOGY_PATH, JSON.stringify(topology, null, 2)],
      [CALENDAR_PATH, JSON.stringify(localEvents, null, 2)],
    ]);
    const cacheConfig: MutableDashboardConfig = cloneJson(config);
    delete cacheConfig.demoMode;
    delete cacheConfig.demoRevision;
    delete cacheConfig.categories;
    delete cacheConfig.localEvents;
    if (cacheConfig.settings) delete cacheConfig.settings.networkTopology;
    globalAny.__cachedConfig = cacheConfig;
    globalAny.__cachedServices = cloneJson(categories);
    globalAny.__cachedTopology = cloneJson(topology);
    globalAny.__cachedCalendar = cloneJson(localEvents);
    return true;
  } catch (error) {
    console.error('[NASDASH] Configuration transaction failed; original files preserved where recovery was possible.', error);
    return false;
  }
}

export function writeServices(categories: Category[]): boolean {
  if (isDemoMode()) {
    const sessionConfig = getDemoSessionConfig();
    if (sessionConfig) {
      sessionConfig.categories = cloneJson(categories);
      return setDemoSessionConfig(sessionConfig);
    }
    globalAny.__cachedServices = JSON.parse(JSON.stringify(categories));
    return true;
  }
  ensureDataDir();
  try {
    assertWritable(SERVICES_PATH);
    safeWriteFileSync(SERVICES_PATH, JSON.stringify(categories, null, 2));
    globalAny.__cachedServices = JSON.parse(JSON.stringify(categories));
    return true;
  } catch (e) {
    console.error("⚠️ PERMISSION ERROR: Cannot write data/services.json", e);
    return false;
  }
}

export function writeTopology(topology: NetworkTopology): boolean {
  if (isDemoMode()) {
    const sessionConfig = getDemoSessionConfig();
    if (sessionConfig) {
      sessionConfig.settings.networkTopology = cloneJson(topology);
      return setDemoSessionConfig(sessionConfig);
    }
    globalAny.__cachedTopology = JSON.parse(JSON.stringify(topology));
    return true;
  }
  ensureDataDir();
  try {
    assertWritable(TOPOLOGY_PATH);
    safeWriteFileSync(TOPOLOGY_PATH, JSON.stringify(topology, null, 2));
    globalAny.__cachedTopology = JSON.parse(JSON.stringify(topology));
    return true;
  } catch (e) {
    console.error("⚠️ PERMISSION ERROR: Cannot write data/topology.json", e);
    return false;
  }
}

export function writeCalendar(calendar: LocalCalendarEvent[]): boolean {
  if (isDemoMode()) {
    const sessionConfig = getDemoSessionConfig();
    if (sessionConfig) {
      sessionConfig.localEvents = cloneJson(calendar);
      return setDemoSessionConfig(sessionConfig);
    }
    globalAny.__cachedCalendar = JSON.parse(JSON.stringify(calendar));
    return true;
  }
  ensureDataDir();
  try {
    assertWritable(CALENDAR_PATH);
    safeWriteFileSync(CALENDAR_PATH, JSON.stringify(calendar, null, 2));
    globalAny.__cachedCalendar = JSON.parse(JSON.stringify(calendar));
    return true;
  } catch (e) {
    console.error("⚠️ PERMISSION ERROR: Cannot write data/calendar.json", e);
    return false;
  }
}

export function getLogosDir() {
  ensureDataDir();
  return LOGOS_DIR;
}

function getDefaultConfig(): DashboardConfig {
  const examplePath = path.join(DATA_DIR, 'config.example.json');
  if (fs.existsSync(examplePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(examplePath, 'utf-8'));
      delete parsed.categories;
      delete parsed.localEvents;
      if (parsed.settings) delete parsed.settings.networkTopology;
      return parsed;
    } catch (e) {
      console.error("Cannot read config.example.json", e);
    }
  }

  return {
    version: 1,
    settings: {
      title: 'HOME LAB',
      interfaceFont: 'sans',
      showMonitor: true,
      totalSlots: 10,
      hideDockerActions: true,
      hideCalendar: true,
      hideDock: true,
      hideHeaderTitle: true,
      headerLayoutDesktop: { left: 'search', center: 'menu', right: 'none', splitMenuAround: 'none' },
      headerLayoutMobile: { left: 'title', center: 'search' }
    },
    devices: [],
    categories: [],
    localEvents: []
  };
}

export function migrateConfigToPanels(configData: Pick<DashboardConfig, 'settings'>) {
  if (configData.settings && !configData.settings.panels) {
    configData.settings.panels = {
      'home-left': {
        widgets: [
          { id: 'quickstats-1', type: 'quickstats', props: {} },
          { id: 'weather-1', type: 'weather', props: {} },
          { id: 'calendar-1', type: 'calendar', props: {} }
        ]
      },
      'home-right': {
        widgets: [
          { id: 'clock-1', type: 'clock', props: {} },
          { id: 'devices-1', type: 'devices', props: {} }
        ]
      },
      'home-bottom': {
        widgets: [
          { id: 'networkgraph-1', type: 'networkgraph', props: {} }
        ]
      },
      'docker-widgets': {
        widgets: [
          { id: 'dockercontainers-1', type: 'dockercontainers', props: {} },
          { id: 'dockeractions-1', type: 'dockeractions', props: {} }
        ]
      },
      'networks-widgets': {
        widgets: [
          { id: 'networkgraph-networks-1', type: 'networkgraph', props: {} },
          { id: 'tailscale-networks-1', type: 'tailscale', props: {} }
        ]
      }
    };
  }
}

// Auto-start on server load disabled (handled dynamically on client connection)

