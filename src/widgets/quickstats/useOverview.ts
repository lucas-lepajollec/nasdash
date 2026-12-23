'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import { useConfig } from '@/hooks/useConfig';
import { useVisibleCategories } from '@/hooks/useVisibleCategories';
import { usePages } from '@/providers/PagesProvider';
import { dockerJsonFetcher } from '@/lib/dockerErrorContract';
import type { DockerContainer } from '@/lib/types';
import type { ContainerUpdatesSummary, DownloadsResponse } from '@/lib/widgetData/contracts';
import { useWidgetData } from '@/components/widgets/content/kit';
import { useDevicesData } from '../devices/deviceData';
import { stateOf } from '../devices/parts';
import { shownUpdates } from '../container-updates/CalmeContainerUpdates';
import { overviewProblems, serviceHealth, type OverviewHost, type OverviewItem, type OverviewMachine } from './overview';

/** Everything the overview reads. Nothing is asked for what it does not show (`needs`). */
export function useOverview(needs: { items: ReadonlySet<OverviewItem>; problems: boolean }, isVisible: boolean) {
  const { config, pingResults, showSecretSections } = useConfig();
  const categories = useVisibleCategories();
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

  // Updates and downloads are read through their own widget, wherever it is: its connection, its choices, and who may see it.
  const widgetOf = (type: string) => pages.flatMap(page => page.widgets).find(widget => widget.type === type && !widget.hidden);
  const updatesWidget = widgetOf('container-updates'), downloadsWidget = widgetOf('media-downloads');
  const updates = useWidgetData<ContainerUpdatesSummary>('/api/widgets/kit', updatesWidget?.id ?? '', updatesWidget?.settings ?? {}, {
    refreshMs: 5 * 60_000, isVisible, method: 'GET', params: { widget: 'container-updates' }, enabled: !!updatesWidget && needs.items.has('updates'),
  });
  const downloads = useWidgetData<DownloadsResponse>('/api/widgets/downloads', downloadsWidget?.id ?? '', downloadsWidget?.settings ?? {}, {
    refreshMs: 15_000, isVisible, method: 'GET', enabled: !!downloadsWidget && needs.items.has('downloads'),
  });

  return {
    categories, services, machines, hosts,
    health: serviceHealth(services, pingResults),
    problems: needs.problems ? overviewProblems({ services, pings: pingResults, machines, hosts }) : [],
    /** Everything asked has answered at least once: "all good" can be said. */
    ready: (services.length === 0 || Object.keys(pingResults).length > 0) && machines.every(machine => machine.state !== 'waiting') && (dockerHosts.length === 0 || !!lists),
    updates: updates.data ? shownUpdates(updates.data.updates, updatesWidget?.settings ?? {}).filter(update => update.status !== 'updated').length : undefined,
    downloads: downloads.data ? downloads.data.clients.reduce((sum, client) => ({ active: sum.active + client.active, bps: sum.bps + client.downloadBps }), { active: 0, bps: 0 }) : undefined,
    hasWidget: { updates: !!updatesWidget, downloads: !!downloadsWidget },
  };
}
