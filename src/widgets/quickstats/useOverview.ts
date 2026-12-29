'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { useConfig } from '@/hooks/useConfig';
import { usePlacedCategories } from '@/hooks/useVisibleCategories';
import { usePages } from '@/providers/PagesProvider';
import { dockerJsonFetcher } from '@/lib/dockerErrorContract';
import type { DockerContainer } from '@/lib/types';
import type { ContainerUpdatesSummary, DnsSummary, DownloadsResponse, MediaRequestsSummary, ProxmoxSummary, UpsSummary, UptimeSummary } from '@/lib/widgetData/contracts';
import { useWidgetData } from '@/components/widgets/content/kit';
import { useDevicesData } from '../devices/deviceData';
import { stateOf } from '../devices/parts';
import { shownUpdates } from '../container-updates/CalmeContainerUpdates';
import { useNotifications } from '@/components/notifications/useNotifications';
import { overviewProblems, problemsOf, serviceHealth, THROUGH_WIDGET, type OverviewHost, type OverviewItem, type OverviewMachine } from './overview';

/** Everything the overview reads. Nothing is asked for what it does not show (`needs`). */
export function useOverview(needs: { items: ReadonlySet<OverviewItem>; problems: boolean }, isVisible: boolean) {
  const { config, pingResults, showSecretSections } = useConfig();
  const categories = usePlacedCategories();
  const { pages } = usePages();
  const services = useMemo(() => categories.flatMap(category => category.services), [categories]);

  const devices = config?.devices ?? [];
  const readsDevices = needs.problems || (['machines', 'storage', 'temperature'] as const).some(id => needs.items.has(id));
  const readings = useDevicesData(devices.map(device => device.id), 'now', isVisible && readsDevices);
  const machines: OverviewMachine[] = devices.map(device => ({ id: device.id, name: device.name, state: stateOf(readings[device.id] ?? {}), data: readings[device.id]?.data }));

  const dockerHosts = config?.dockerHosts ?? [];
  const readsDocker = isVisible && dockerHosts.length > 0 && (needs.problems || needs.items.has('containers'));
  const { data: lists } = useSWR(readsDocker ? ['overview-containers', ...dockerHosts.map(host => host.id)] : null, async () => {
    const answers = await Promise.allSettled(dockerHosts.map(host => dockerJsonFetcher(`/api/docker/${encodeURIComponent(host.id)}/containers?all=true`) as Promise<DockerContainer[]>));
    return Object.fromEntries(answers.map((answer, index) => [dockerHosts[index].id, answer.status === 'fulfilled' ? answer.value : null]));
  }, { refreshInterval: 20_000, keepPreviousData: true });
  const hidden = useMemo(() => new Set(showSecretSections ? [] : (config?.categories ?? []).filter(category => category.isSecret).flatMap(category => category.services.map(service => service.name.toLowerCase().trim()))), [config?.categories, showSecretSections]);
  const hosts: OverviewHost[] = dockerHosts.map(host => ({
    id: host.id, name: host.name, failed: lists?.[host.id] === null,
    containers: lists?.[host.id]?.filter(container => !(container.names ?? []).some(name => hidden.has(name.replace(/^\//, '').toLowerCase().trim()))),
  }));

  // Read through their own widget, wherever it is.
  const widgetOf = (item: keyof typeof THROUGH_WIDGET) => pages.flatMap(page => page.widgets).find(widget => widget.type === THROUGH_WIDGET[item] && !widget.hidden);
  const through = (item: keyof typeof THROUGH_WIDGET) => { const widget = widgetOf(item); return { id: widget?.id ?? '', settings: widget?.settings ?? {}, options: { isVisible, method: 'GET' as const, enabled: !!widget && needs.items.has(item) } }; };
  const kit = (item: keyof typeof THROUGH_WIDGET, refreshMs: number) => ({ ...through(item).options, refreshMs, params: { widget: THROUGH_WIDGET[item] } });
  const at = { updates: through('updates'), downloads: through('downloads'), guests: through('guests'), monitors: through('monitors'), power: through('power'), requests: through('requests'), blocked: through('blocked') };
  const updates = useWidgetData<ContainerUpdatesSummary>('/api/widgets/kit', at.updates.id, at.updates.settings, kit('updates', 5 * 60_000));
  const guests = useWidgetData<ProxmoxSummary>('/api/widgets/kit', at.guests.id, at.guests.settings, kit('guests', 30_000));
  const monitors = useWidgetData<UptimeSummary>('/api/widgets/kit', at.monitors.id, at.monitors.settings, kit('monitors', 60_000));
  const requests = useWidgetData<MediaRequestsSummary>('/api/widgets/kit', at.requests.id, at.requests.settings, kit('requests', 5 * 60_000));
  const downloads = useWidgetData<DownloadsResponse>('/api/widgets/downloads', at.downloads.id, at.downloads.settings, { ...at.downloads.options, refreshMs: 15_000 });
  const power = useWidgetData<UpsSummary>('/api/widgets/ups', at.power.id, at.power.settings, { ...at.power.options, refreshMs: 30_000 });
  const blocked = useWidgetData<DnsSummary>('/api/widgets/dns', at.blocked.id, at.blocked.settings, { ...at.blocked.options, refreshMs: 60_000 });
  const probes = monitors.data?.groups.flatMap(group => group.monitors);
  const { feed } = useNotifications();

  return {
    categories, services, machines, hosts,
    health: serviceHealth(services, pingResults),
    problems: needs.problems ? [...overviewProblems({ services, pings: pingResults, machines, hosts }), ...problemsOf(feed?.enabled ? feed.events : [], hidden)] : [],
    /** Everything asked has answered at least once: "all good" can be said. */
    ready: (services.length === 0 || Object.keys(pingResults).length > 0) && machines.every(machine => machine.state !== 'waiting') && (dockerHosts.length === 0 || !!lists),
    updates: updates.data ? shownUpdates(updates.data.updates, at.updates.settings).filter(update => update.status !== 'updated').length : undefined,
    downloads: downloads.data ? downloads.data.clients.reduce((sum, client) => ({ active: sum.active + client.active, bps: sum.bps + client.downloadBps }), { active: 0, bps: 0 }) : undefined,
    guests: guests.data && { running: guests.data.guests.filter(guest => guest.state === 'running').length, total: guests.data.guests.length },
    monitors: probes && { up: probes.filter(monitor => monitor.status === 'up').length, total: probes.length, down: probes.some(monitor => monitor.status === 'down') },
    power: power.data?.batteryPercent === undefined ? undefined : { percent: Math.round(power.data.batteryPercent), battery: power.data.power === 'battery' },
    requests: requests.data?.counts.pending,
    blocked: blocked.data && { percent: Math.round(blocked.data.blockedPercent), off: blocked.data.blocking === false },
    hasWidget: (item: keyof typeof THROUGH_WIDGET) => !!widgetOf(item),
  };
}
