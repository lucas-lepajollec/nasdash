/**
 * Server half of the integration kit: what each kit integration reads, how a
 * connection is tested, its fictional demo and its actions. Read by
 * `/api/widgets/kit` and `/api/integrations/test`. Browser code uses `kit.ts`.
 */
import type { IntegrationInstance } from '@/lib/types';
import type { KitSummaryBase } from '@/lib/widgetData/contracts';
import { syncthingKit } from './syncthing/collect';
import { speedtestKit } from './speedtest/collect';
import { wudKit } from './wud/collect';
import { uptimekumaKit } from './uptimekuma/collect';
import { seerrKit } from './seerr/collect';
import { ntfyKit } from './ntfy/collect';
import { audiobookshelfKit } from './audiobookshelf/collect';
import { gotifyKit } from './gotify/collect';
import { kavitaKit } from './kavita/collect';
import { komgaKit } from './komga/collect';
import { craftyKit } from './crafty/collect';
import { minecraftKit } from './minecraft/collect';
import { rommKit } from './romm/collect';
import { forgejoKit } from './forgejo/collect';
import { giteaKit } from './gitea/collect';
import { githubKit } from './github/collect';
import { gitlabKit } from './gitlab/collect';
import { caddyKit } from './caddy/collect';
import { npmKit } from './npm/collect';
import { traefikKit } from './traefik/collect';
import { proxmoxKit } from './proxmox/kit';
// new:integration imports

export interface KitAction {
  /** `target`: what the action is about (a container id…), checked by the action itself. */
  run(instance: IntegrationInstance, target?: string): Promise<void>;
  /** The public demo: remember the action for the fictional answer, never reach a service. */
  demo?(instance: IntegrationInstance, target?: string): void;
}

export interface KitDetailOptions {
  admin: boolean;
  /** One part of the item, read apart from the rest (its tasks, what one of them said…). */
  part?: string;
}

export interface KitServer<T extends KitSummaryBase = KitSummaryBase> {
  /** How long one reading is shared by every widget on the same connection. */
  ttlMs: number;
  collect(instance: IntegrationInstance, widget?: string): Promise<T>;
  /** When one widget of the family needs more than the others: the name of its reading, kept apart. */
  reading?(widget: string): string;
  /** Reads what the widget needs, with the saved credentials: throws a `ServiceError` when it cannot. */
  test(instance: IntegrationInstance): Promise<void>;
  /** Fictional answer for the public demo (documentation addresses and invented names only). */
  demo(instance: IntegrationInstance): T;
  actions?: Record<string, KitAction>;
  /** Changes when the shared reading is out of date (an action finished in the background). */
  revision?(instance: IntegrationInstance): number;
  /**
   * An image the summary named (a cover): only ids the integration listed itself are served, read with the
   * connection's own credentials, so the browser never holds them.
   */
  image?(instance: IntegrationInstance, id: string): Promise<{ bytes: Buffer; contentType: string }>;
  /** Adds what is not cached with the reading (actions in progress), on every answer. */
  decorate?(instance: IntegrationInstance, summary: T, admin: boolean): T;
  /** One item of the summary opened by the reader: only an id the integration listed itself is read. */
  detail?(instance: IntegrationInstance, target: string, options: KitDetailOptions): Promise<unknown>;
  demoDetail?(instance: IntegrationInstance, target: string, options: KitDetailOptions): unknown;
}

const SERVERS: Record<string, KitServer> = {
  syncthing: syncthingKit,
  speedtest: speedtestKit,
  wud: wudKit,
  uptimekuma: uptimekumaKit,
  seerr: seerrKit,
  ntfy: ntfyKit,
  audiobookshelf: audiobookshelfKit,
  gotify: gotifyKit,
  kavita: kavitaKit,
  komga: komgaKit,
  crafty: craftyKit,
  minecraft: minecraftKit,
  romm: rommKit,
  forgejo: forgejoKit,
  gitea: giteaKit,
  github: githubKit,
  gitlab: gitlabKit,
  caddy: caddyKit,
  npm: npmKit,
  traefik: traefikKit,
  proxmox: proxmoxKit,
  // new:integration servers
};

export function kitServer(type: string): KitServer | undefined {
  return Object.prototype.hasOwnProperty.call(SERVERS, type) ? SERVERS[type] : undefined;
}
