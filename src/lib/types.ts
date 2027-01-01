import type { BookmarkItem } from './widgetData/contracts';

export interface Service {
  id: string;
  name: string;
  logo: string;
  localUrl: string;
  secondaryUrl?: string;
  secondaryLogo?: string;
  tailscaleUrl?: string; // Kept for backwards compatibility
  /** The name a reverse proxy serves it under: `https://media.home.arpa`. */
  proxyUrl?: string;
  /** Open it through the proxy address, falling back to the local address (with a warning) while the proxy does not answer. */
  proxyFirst?: boolean;
}

export interface Category {
  id: string;
  title: string;
  emoji: string;
  order: number;
  isSecret?: boolean;
  services: Service[];
  layout?: 'standard' | 'compact' | 'bento' | 'grid' | 'bento-logo-large' | 'bento-logo-medium' | 'bento-logo-small';
}

export interface DeviceStat {
  label: string;
  value: string;
  percent?: number; // 0-100, for progress bars
  color?: string; // custom Tailwind/CSS class e.g., 'bg-blue-500'
}

export interface DeviceApiMapping {
  cpu?: string;
  ram?: string;
  disk?: { name: string; sensor: string; tempSensor?: string }[];
  gpu?: { name: string; sensor: string; tempSensor?: string }[];
  temp?: string;
}

export interface DeviceApiConfig {
  type: 'homeassistant' | 'proxmox' | 'custom' | 'glances' | 'lhm' | 'netdata' | 'beszel' | 'prometheus';
  url: string;
  token?: string;
  ip?: string;
  port?: string;
  username?: string;
  nodeName?: string; // For Proxmox
  vmid?: string; // For Proxmox VMs
  vmType?: 'qemu' | 'lxc'; // For Proxmox VMs
  /** HTTPS endpoint with a self-signed certificate: skip the certificate check for this device only. */
  allowSelfSigned?: boolean;
  /** Machine to read on a multi-machine server (Beszel system name, Prometheus `instance`). */
  target?: string;
  mapping?: DeviceApiMapping;
}

/**
 * Where a device's measures come from: a saved monitoring connection
 * (`config.integrations`, set on the Integrations page) and the fields that
 * belong to this machine on it (Beszel system, Prometheus instance, Proxmox
 * node or VM).
 */
export interface DeviceSource {
  integrationId: string;
  values?: Record<string, string>;
}

export interface Device {
  id: string;
  name: string;
  host: string;
  system?: string;
  icon: string;
  /** Legacy: a connection stored on the device (migrated to `source` on read when possible). */
  api?: DeviceApiConfig;
  source?: DeviceSource;
  stats?: DeviceStat[];
  statStyle?: 'horizontal' | 'vertical' | 'graph';
  hideValues?: boolean;
  colsDesktop?: number;
  colsMobile?: number;
  enableAlerts?: boolean;
  /** Terminal access over SSH, with NasDash's own key (see `src/lib/terminal/`). */
  ssh?: DeviceSsh;
}

/**
 * How the terminal widget reaches a machine over SSH. NasDash signs in with
 * its own key (shown in the machine's dialog, added once to the account's
 * `authorized_keys`); no password is stored.
 */
export interface DeviceSsh {
  /** Hostname or IP address. */
  address: string;
  port?: number;
  username: string;
  /** The machine's host key fingerprint (`SHA256:…`), trusted on the first connection. */
  hostKey?: string;
  /** A Proxmox server that lets NasDash read logs only: no shell is ever opened with it. */
  only?: 'logs';
}

/**
 * SSH access to one virtual machine or container of a Proxmox connection,
 * for the terminal and the system logs. Same rules as a machine's own `ssh`.
 */
export interface GuestAccess {
  /** `<integrationId>:<guest>`: what the terminal routes call this machine. */
  id: string;
  integrationId: string;
  /** Proxmox's guest, `qemu.100` or `lxc.101`; or one of its servers, `node.pve`, which then opens all its guests. */
  guest: string;
  /** Its name when it was saved, for the terminal's list. */
  name: string;
  ssh: DeviceSsh;
}

// ==================== DOCKER ====================
/**
 * A Docker (or Podman) engine and how NasDash reaches it:
 * - `tcp`: HTTP(S) API, directly or through a socket proxy (`http://docker-proxy:2375`);
 * - `socket`: the engine's Unix socket mounted into the NasDash container
 *   (`/var/run/docker.sock`, or Podman's `/run/podman/podman.sock`);
 * - `portainer`: an environment of a Portainer server, which relays the Docker API;
 * - `dockhand`: an environment of a Dockhand server (its own API, translated).
 */
export interface DockerHost {
  id: string;
  name: string;
  icon: string;
  type: 'tcp' | 'socket' | 'portainer' | 'dockhand';
  /** `tcp`: e.g. "http://192.168.0.200:2375"; Portainer/Dockhand: the server address. Empty for `socket`. */
  url: string;
  /** Portainer environment (endpoint) id, or Dockhand environment id. */
  target?: string;
  /** Portainer API key or Dockhand API token: encrypted on disk, masked for admins, never sent to others. */
  token?: string;
  /** `socket`: path of the mounted socket. */
  socketPath?: string;
  /** `tcp` over HTTPS with a self-signed certificate: skip the check for this host only. */
  allowSelfSigned?: boolean;
}

export interface DockerContainerPort {
  ip?: string;
  privatePort: number;
  publicPort?: number;
  type: string;
}

export interface DockerContainerMount {
  type: string;
  name?: string;
  source: string;
  destination: string;
  rw: boolean;
}

export interface DockerContainer {
  id: string;
  fullId?: string;
  names: string[];
  image: string;
  imageId: string;
  state: 'running' | 'exited' | 'paused' | 'restarting' | 'created' | 'dead';
  status: string;
  created: number;
  ports: DockerContainerPort[];
  mounts: DockerContainerMount[];
  labels: Record<string, string>;
  // Stats (populated separately)
  stats?: {
    cpuPercent: number;
    memUsage: number;
    memLimit: number;
    memPercent: number;
    netInput: number;
    netOutput: number;
  };
}

export interface DockerImage {
  repoDigests?: string[];
  labels?: Record<string, string>;
  id: string;
  repoTags: string[];
  size: number;
  created: number;
  containers: number;
}

export interface DockerVolume {
  name: string;
  driver: string;
  mountpoint: string;
  createdAt: string;
  labels: Record<string, string>;
  usageData?: { size: number; refCount: number };
}

export interface DockerActionConfig {
  id: string;
  name: string;
  icon: string;
  actionType: 'start' | 'stop' | 'switch';
  targets: { hostId: string; containerName: string }[];
}

export interface AppearanceProfile {
  id: string;
  name: string;
  settings: Partial<DashboardConfig['settings']>;
}

export interface LocalCalendarEvent {
  id: string;
  title: string;
  start: string; // ISO string
  end?: string; // ISO string
  description?: string;
  isAllDay?: boolean;
}

export interface CalendarDisplayEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  description?: string;
  location?: string;
  isAllDay?: boolean;
}

export type HeaderElementDesktop = 'title' | 'search' | 'menu' | 'none';
export type HeaderElementMobile = 'title' | 'search' | 'none';

export interface HeaderLayoutDesktop {
  left?: HeaderElementDesktop;
  center?: HeaderElementDesktop;
  right?: HeaderElementDesktop;
  splitMenuAround?: 'title' | 'search' | 'none';
}

export interface HeaderLayoutMobile {
  left?: HeaderElementMobile;
  center?: HeaderElementMobile;
}


export interface PanelWidgetConfig {
  id: string;
  type: string;
  props?: Record<string, unknown>;
}

export interface PanelConfig {
  widgets: PanelWidgetConfig[];
}

/** One saved connection to an external service (a tailnet, later a Docker engine…). */
export interface IntegrationInstance {
  id: string;
  /** Service integration id (`tailscale`…). */
  type: string;
  name: string;
  /** Non-secret values (tailnet name, client id…). */
  settings: Record<string, string>;
  /** Encrypted on disk, masked for admins, never sent to other users. */
  secrets?: Record<string, string>;
  /** Last save (ISO date): when two connections can serve one widget, the latest wins. */
  updatedAt?: string;
}

export interface DashboardConfig {
  version: number;
  /** Runtime-only flag exposed by the API; never persisted in config.json. */
  demoMode?: boolean;
  /** Runtime-only, for administrators: an AI may come in (Settings → AI access). */
  aiAccess?: boolean;
  /** Demo only: what the bundled dashboard holds. A browser's copy of an older one is dropped (demoTransport.ts). */
  demoRevision?: string;
  categories: Category[];
  devices?: Device[];
  /** Terminal access to Proxmox's virtual machines and containers. */
  guestAccess?: GuestAccess[];
  dockerHosts?: DockerHost[];
  dockerActions?: DockerActionConfig[];
  appearanceProfiles?: AppearanceProfile[];
  localEvents?: LocalCalendarEvent[];
  /** Saved connections to external services (see `src/integrations/instances.ts`). */
  integrations?: IntegrationInstance[];
  settings: {
    uiLanguage?: 'en' | 'fr' | 'es' | 'de' | 'it';
    panels?: Record<string, PanelConfig>;
    title: string;
    titleMobile?: string;
    titleLogo?: string;
    titleFont?: 'outfit' | 'space-grotesk' | 'syne' | 'righteous' | 'montserrat';
    titleAnimation?: 'none' | 'spotlight-silver';

    hideHeaderTitle?: boolean;
    hideHeaderSearch?: boolean;
    hideHeaderMenu?: boolean;
    headerLayoutDesktop?: HeaderLayoutDesktop;
    headerLayoutMobile?: HeaderLayoutMobile;
    showHeaderMenuIcons?: boolean;
    /** Settings shared by every page menu widget (src/lib/pages/menu.ts). */
    pageMenu?: {
      style?: 'tabs' | 'pill' | 'segmented' | 'icons';
      icons?: boolean;
      perRow?: number;
      maxPages?: number;
      align?: 'start' | 'center' | 'end';
      groups?: { id: string; name: string; pages: string[] }[];
    };
    /** Settings shared by the buttons of every page (src/lib/pages/buttons.ts). */
    pageButtons?: { style?: 'separate' | 'bar' | 'menu'; eye?: boolean; bell?: boolean; name?: boolean };
    showPingDetails?: boolean;
    /** Latency graph: show average, range, jitter and quality (off by default). */
    networkGraphStats?: boolean;
    pingIndicatorMode?: 'none' | 'standard_only' | 'all';

    showMonitor: boolean;
    totalSlots?: number;
    dockPosition?: 'left' | 'right';

    theme?: string;
    /** Themes made by the user; `theme` and `mobileTheme` name one by its id. */
    customThemes?: import('./customThemes').CustomTheme[];
    /** Accent colour (#rrggbb) replacing the theme's; empty = the theme's own. */
    accentColor?: string;
    /** How far the accent goes: only the essential, the settings too (default), or everywhere. */
    accentPresence?: 'discreet' | 'balanced' | 'strong';
    /** Colours kept in the colour picker of the widgets (#rrggbb). */
    favoriteColors?: string[];
    mode?: 'light' | 'dark';
    // Tab customization
    tabOrder?: string[];
    hiddenTabs?: string[];
    tabIcons?: Record<string, string>;
    // Tabs visibility overrides
    tabs?: {
      home?: {
        hideDockerActions?: boolean;
        hideTailscaleStatus?: boolean;
        hideDevices?: boolean;
        hideQuickStats?: boolean;
        hideClock?: boolean;
        hideCalendar?: boolean;
        hideWeather?: boolean;
        hideNetworkGraph?: boolean;
        hideDockerContainers?: boolean;
        hideLeftSidebar?: boolean;
        hideRightSidebar?: boolean;
        hideBottomPanel?: boolean;
        bottomPanelTitle?: string;
        leftSidebarPosition?: 'left' | 'right';
        rightSidebarPosition?: 'left' | 'right';
      };
      widgets?: {
        hideDockerActions?: boolean;
        hideTailscaleStatus?: boolean;
        hideDevices?: boolean;
        hideQuickStats?: boolean;
        hideClock?: boolean;
        hideCalendar?: boolean;
        hideWeather?: boolean;
        hideNetworkGraph?: boolean;
        hideDockerContainers?: boolean;
      };
      docker?: {
        hideDockerActions?: boolean;
        hideTailscaleStatus?: boolean;
        hideDevices?: boolean;
        hideQuickStats?: boolean;
        hideClock?: boolean;
        hideCalendar?: boolean;
        hideWeather?: boolean;
        hideNetworkGraph?: boolean;
        hideDockerContainers?: boolean;
        hideWidgetsSidebar?: boolean;
        widgetsSidebarPosition?: 'left' | 'right';
        dockerPanelPosition?: 'left' | 'right';
      };
      networks?: {
        hideDockerActions?: boolean;
        hideTailscaleStatus?: boolean;
        hideDevices?: boolean;
        hideQuickStats?: boolean;
        hideClock?: boolean;
        hideCalendar?: boolean;
        hideWeather?: boolean;
        hideNetworkGraph?: boolean;
        hideDockerContainers?: boolean;
        hideWidgetsSidebar?: boolean;
        widgetsSidebarPosition?: 'left' | 'right';
        networksPanelPosition?: 'left' | 'right';
        cardSize?: 'auto' | 'standard' | 'compact' | 'mini';
      };
    };
    widgetsOrder?: string[];
    widgetsTotalSlots?: number;
    homeWidgets?: (CustomTabWidgetInfo & { id: string, order: number })[];
    networkTopology?: NetworkTopology;
    // Advanced Customization
    hideDockerActions?: boolean;
    hideTailscaleStatus?: boolean;
    hideDevices?: boolean;
    hideQuickStats?: boolean;
    hideClock?: boolean;
    hideCalendar?: boolean;
    hideWeather?: boolean;
    hideNetworkGraph?: boolean;
    hideDockerContainers?: boolean;
    hideWidgetTitles?: boolean;
    hideCategoryTitles?: boolean;
    categoryTitlePosition?: 'inside' | 'above';
    weatherLocation?: { lat: number; lon: number; name: string };
    weatherLocations?: { id: string; lat: number; lon: number; name: string }[];
    /** Content widget sources, shared by every widget of the type (Settings → Widgets). */
    rssFeeds?: { id: string; url: string; title?: string }[];
    bookmarks?: BookmarkItem[];
    marketSymbols?: { id: string; symbol: string; label?: string; kind?: string; exchange?: string }[];
    quotes?: { id: string; text: string; author?: string }[];
    /** Online quote sources (ids from `quoteProviders.ts`). */
    quoteProviders?: string[];
    weatherWidgetStyle?: 'default' | 'currentOnly' | 'minimal' | 'extended';
    activeWeatherLocationId?: string;
    hideDock?: boolean;
    calendarUrl?: string;
    /** Read-only indication for viewers; the subscription capability stays server-side. */
    calendarConfigured?: boolean;
    clockDesign?: 'default' | 'minimal' | 'glow' | 'split';
    dockerContainersStyle?: 'standard' | 'extended' | 'minimalist' | 'grid'; // grid: legacy demo/config compatibility
    dockerContainersAutoScroll?: boolean;
    allowDockerActions?: boolean;
    securityMode?: 'public' | 'private';
    clockTimezone?: string;
    customCss?: string;
    backgroundImage?: string;
    mobileWallpaper?: string;
    mobileTheme?: string;
    mobileGlobalFont?: string;
    mobileBorderRadius?: number;
    mobileCardOpacity?: number;
    mobileTitleAnimation?: string;
    mobileAppearanceProfiles?: AppearanceProfile[];
    // Developer options
    enablePerfMonitor?: boolean;
    // Sidebar widget alignment positions
    devicesSidebar?: 'left' | 'right' | 'bottom';
    quickStatsSidebar?: 'left' | 'right' | 'bottom';
    tailscaleSidebar?: 'left' | 'right' | 'bottom';
    dockerActionsSidebar?: 'left' | 'right' | 'bottom';
    clockSidebar?: 'left' | 'right' | 'bottom';
    calendarSidebar?: 'left' | 'right' | 'bottom';
    weatherSidebar?: 'left' | 'right' | 'bottom';
    networkGraphSidebar?: 'left' | 'right' | 'bottom';
    dockerContainersSidebar?: 'left' | 'right' | 'bottom';
    // Sidebar widget order preferences
    devicesOrder?: number;
    quickStatsOrder?: number;
    tailscaleOrder?: number;
    dockerActionsOrder?: number;
    clockOrder?: number;
    calendarOrder?: number;
    weatherOrder?: number;
    networkGraphOrder?: number;
    dockerContainersOrder?: number;
    // Premium Design options
    globalFont?: string;
    /** The interface's own font when no other one is chosen: Outfit (`sans`, new installations) or Geist Mono (`mono`, installations from before 0.4.5). */
    interfaceFont?: 'sans' | 'mono';
    borderRadius?: number;
    cardOpacity?: number;
    /** Calme: hide the outline of widgets, cards and dialogs. */
    hideOutlines?: boolean;
    /** Background blur (px) behind widgets, dialogs and settings. */
    surfaceBlur?: number;
    /** The theme whose pictures the shipped wallpapers take; left out, the one worn (or the closest to it). */
    wallpaperTheme?: string;
    /** Veil over the wallpaper (0–0.8): darkens it in dark mode, lightens it in light mode. */
    wallpaperDim?: number;
    /** Soft edges (px): surfaces fade into the page instead of ending on a hard line. */
    softEdges?: number;
    emojiTheme?: string;
    /** The Home page's first steps were closed by an admin. */
    onboardingDismissed?: boolean;
    /** The version whose news an administrator has read (`src/lib/news.ts`). */
    newsSeen?: string;
    /**
     * A new installation whose first-run guide is not finished: only the fresh-install template sets it, never a
     * recovered configuration. Cleared by `/api/setup` when the administrator completes or skips the guide.
     */
    setupPending?: boolean;
    /** Rhythms of the background tasks and the backup schedule (Settings → Tasks). */
    tasks?: {
      monitoringSeconds?: number;
      idleMonitoringSeconds?: number;
      pingSeconds?: number;
      backupSchedule?: 'off' | 'daily' | 'weekly';
      backupKeep?: number;
    };
  };
}

export interface SystemStats {
  network?: {
    latency: number;
  };
}

// ==================== CUSTOM TABS ====================

export type CustomTabRowType = '1-col' | '50-50' | '25-75' | '75-25' | '3-col';

export interface CustomTabWidgetInfo {
  type: string; // 'clock', 'weather', 'quickstats', 'spacer'
  height?: number; // For spacer widgets
  props?: Record<string, unknown>;
}

export interface CustomTabColumn {
  id: string;
  width: string; // '100%', '50%', '25%', '75%', '33%'
  content: CustomTabWidgetInfo | CustomTabRow | null; // legacy or nested row
  widgets?: CustomTabWidgetInfo[]; // new array-based multiple widgets
}

export interface CustomTabRow {
  id: string;
  type: CustomTabRowType;
  columns: CustomTabColumn[];
}

export interface CustomTabLayout {
  id: string; // matches the TabDef id
  rows: CustomTabRow[];
}

// ==================== NETWORKS ====================

export interface NetworkNode {
  id: string;
  name: string;
  type: 'infra' | 'device' | 'netsvc' | 'stdsvc';
  icon: string;
  ip?: string;
  ports?: number[];
  groupId?: string;
  linkedServiceId?: string;
  linkedDeviceId?: string;
  linkedContainerId?: string;
}

export interface NetworkGroup {
  id: string;
  name: string;
  type: 'infra' | 'device' | 'netsvc' | 'stdsvc';
  mergeIncomingLinks?: boolean;
}

export interface NetworkConnection {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
  type?: 'directional' | 'bidirectional';
  fromPort?: 'auto' | 'top' | 'bottom' | 'left' | 'right';
  toPort?: 'auto' | 'top' | 'bottom' | 'left' | 'right';
}

export interface NetworkTopology {
  nodes: NetworkNode[];
  groups: NetworkGroup[];
  connections: NetworkConnection[];
}
