/**
 * The integration kit (browser-safe). A kit family is one widget reading one
 * kind of service: its connections get their own section in Settings →
 * Integrations, a setup guide, a place in the first-start guide, the generic
 * connection test and the generic data route `/api/widgets/kit`. Adding a
 * service to the kit takes a manifest, a server module (`kitServer.ts`), a
 * widget and its translations: `npm run new:integration` writes them.
 * See `src/integrations/README.md` → "The integration kit".
 */

/** First-start guide families a kit family joins (`FirstRunGuide`). */
export type KitGuideFamily = 'machines' | 'docker' | 'network' | 'media';

export interface KitFamily {
  /** Section of Settings → Integrations (`integrations.<section>…` keys) and setup guide (`setup.<section>…`). */
  section: string;
  /** The widget type that reads these connections. */
  widget: string;
  /** Other widget types reading the same connections and the same summary (the certificates of the proxy names…). */
  also?: readonly string[];
  /** Service integration ids (`<id>/manifest.ts`, lowercase letters only, as demo ids require). */
  types: readonly string[];
  guide: KitGuideFamily;
  /**
   * Reads a monitoring connection (the one the machines use): it is added and
   * edited in the monitoring section, and the family brings no section.
   */
  monitoring?: true;
  /**
   * A widget of the page chooses the connection for the others (Proxmox, as the
   * Docker hosts do): one without a connection of its own may be asked for any
   * of the family's.
   */
  chosenOnPage?: true;
}

const FAMILIES = [
  { section: 'sync', widget: 'syncthing', types: ['syncthing'], guide: 'machines' },
  { section: 'speedtest', widget: 'speedtest', types: ['speedtest'], guide: 'network' },
  { section: 'updates', widget: 'container-updates', types: ['wud'], guide: 'docker' },
  { section: 'uptime', widget: 'uptime', types: ['uptimekuma'], guide: 'network' },
  { section: 'requests', widget: 'media-requests', types: ['seerr'], guide: 'media' },
  { section: 'notifications', widget: 'notifications', types: ['ntfy', 'gotify'], guide: 'network' },
  { section: 'reading', widget: 'reading', types: ['audiobookshelf', 'kavita', 'komga'], guide: 'media' },
  { section: 'games', widget: 'game-servers', types: ['crafty', 'minecraft'], guide: 'media' },
  { section: 'retro', widget: 'retro-library', types: ['romm'], guide: 'media' },
  { section: 'forges', widget: 'repositories', types: ['forgejo', 'gitea', 'github', 'gitlab'], guide: 'docker' },
  { section: 'proxy', widget: 'proxy-domains', also: ['proxy-certificates'], types: ['caddy', 'npm', 'traefik'], guide: 'network' },
  { section: 'proxmox', widget: 'proxmox-guests', also: ['proxmox', 'proxmox-guest', 'proxmox-backups'], types: ['proxmox'], guide: 'machines', monitoring: true, chosenOnPage: true },
  // new:integration families
] as const satisfies readonly KitFamily[];

/** Settings → Integrations sections and setup guides brought by the kit. */
export type KitSection = (typeof FAMILIES)[number]['section'];
export const KIT_FAMILIES: readonly KitFamily[] = FAMILIES;

/** The families with connections of their own. */
export const KIT_SERVICE_FAMILIES: readonly KitFamily[] = KIT_FAMILIES.filter(family => !family.monitoring);
export const KIT_TYPES: readonly string[] = KIT_SERVICE_FAMILIES.flatMap(family => family.types);
const familyWidgets = (family: KitFamily): readonly string[] => [family.widget, ...(family.also ?? [])];
export const KIT_WIDGETS: readonly string[] = KIT_FAMILIES.flatMap(familyWidgets);
export const KIT_SECTIONS: readonly string[] = KIT_SERVICE_FAMILIES.map(family => family.section);
/** Where the connections of a family are managed, in Settings → Integrations. */
export const kitSettingsSection = (family: KitFamily): string => family.monitoring ? 'monitoring' : family.section;

export const kitFamilyOfWidget = (widget: string): KitFamily | undefined => KIT_FAMILIES.find(family => familyWidgets(family).includes(widget));
export const kitFamilyOfSection = (section: string): KitFamily | undefined => KIT_FAMILIES.find(family => family.section === section);
export const isKitType = (type: string) => KIT_TYPES.includes(type);

