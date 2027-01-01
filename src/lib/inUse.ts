import { INTEGRATION_REACH, OWN_RULES, WIDGET_REACH, type Reach } from './reach';
import type { RuleId } from './notifications/rules';
import type { DashboardConfig } from './types';
import type { OverviewItem } from '@/widgets/quickstats/overview';

/**
 * Only what is used here is in sight: the widgets, the notifications and the
 * figures of the overview that need something NasDash is not connected to wait
 * apart, until it is. Nothing is chosen by hand and nothing is lost: it all
 * comes from what `reach.ts` says each one reads, and shows up by itself once
 * the connection exists.
 */

/** What NasDash is connected to: integration ids, `docker`, and `ai` when assistants may come in. */
export function connectedTo(config: Pick<DashboardConfig, 'integrations' | 'devices' | 'dockerHosts' | 'demoMode' | 'aiAccess'> | null | undefined): ReadonlySet<string> {
  const kinds = new Set((config?.integrations ?? []).map(instance => instance.type as string));
  if (config?.dockerHosts?.length) kinds.add('docker');
  // A machine kept from an older version, or without a source: the machine widgets show it all the same.
  if (config?.devices?.length) kinds.add('custom');
  // What the assistants write and ask, once one may come in.
  if (config?.aiAccess) kinds.add('ai');
  // The demo draws its private network without a connection.
  if (config?.demoMode) kinds.add('tailscale');
  return kinds;
}

/** What a widget shows comes from one of these; nothing when it works by itself. */
export function readsOf(widgetType: string): readonly string[] {
  const reach = WIDGET_REACH[widgetType];
  return reach && 'reads' in reach ? reach.reads : [];
}

/** Something it can show is connected, or it needs nothing. */
export function isWidgetInUse(widgetType: string, connected: ReadonlySet<string>): boolean {
  const reads = readsOf(widgetType);
  return reads.length === 0 || reads.some(type => connected.has(type));
}

const listed = <T>(value: readonly T[] | string): readonly T[] => (typeof value === 'string' ? [] : value);
/** What the widgets that work by themselves bring, and what is connected. */
const reaching = (connected: ReadonlySet<string>): Reach[] => [
  ...Object.values(WIDGET_REACH).filter((reach): reach is Reach => !('reads' in reach)),
  ...Object.entries(INTEGRATION_REACH).filter(([type]) => connected.has(type)).map(([, reach]) => reach),
];

export const rulesInUse = (connected: ReadonlySet<string>): ReadonlySet<RuleId> => new Set([...OWN_RULES, ...reaching(connected).flatMap(reach => listed(reach.notifications))]);
export const figuresInUse = (connected: ReadonlySet<string>): ReadonlySet<OverviewItem> => new Set(reaching(connected).flatMap(reach => listed(reach.overview)));
