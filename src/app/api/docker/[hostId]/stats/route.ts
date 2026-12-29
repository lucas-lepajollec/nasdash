import { NextResponse } from 'next/server';
import { readConfig } from '@/lib/config';
import { checkReadAccess, READ_ACCESS } from '@/lib/access';
import { classifyDockerError, dockerFailureStatus, fetchDockerApi, readDockerJson, requireDockerArray } from '@/lib/dockerClient';
import { readContainerLoads, type ContainerLoad } from '@/lib/dockerStats';
import { isDemoMode } from '@/lib/demoMode';
import { getDemoContainerState, withDemoSession } from '@/lib/demoSession';
import { demoServicesOf, demoContainerStats } from '@/lib/demoDockerFixtures';
import { TtlCache } from '@/lib/widgetData/cache';

export const dynamic = 'force-dynamic';

/** One reading for every browser: the engine works for it. */
const loads = new TtlCache<Record<string, ContainerLoad>>(10_000, 50, 60_000);

/** GET /api/docker/[hostId]/stats: what each running container uses, by full id. Asked only while a list sorts by it. */
async function handleGET(request: Request, segmentData: { params: Promise<{ hostId: string }> }) {
  const config = readConfig();
  const access = checkReadAccess(request, config.settings?.securityMode || 'public', READ_ACCESS.dockerContainers);
  if (access.error) return access.error;
  const { hostId } = await segmentData.params;
  const host = config.dockerHosts?.find(item => item.id === hostId);
  if (!host) return NextResponse.json({ error: 'Docker host not found' }, { status: 404 });
  if (isDemoMode()) {
    return NextResponse.json(Object.fromEntries(demoServicesOf(hostId).flatMap(service => {
      const state = getDemoContainerState(service.id, service.defaultState), { cpuPercent, memUsage } = demoContainerStats(service, state);
      return state === 'running' ? [[service.id.padEnd(64, '0'), { cpuPercent, memUsage }]] : [];
    })));
  }
  try {
    return NextResponse.json(await loads.get(JSON.stringify([host.id, host.type, host.url, host.socketPath, host.target]), async () => {
      const running = requireDockerArray<{ Id: string; State?: string }>(await readDockerJson(await fetchDockerApi(host, '/containers/json?all=false')), 'Id');
      return readContainerLoads(host, running.filter(container => !container.State || container.State.toLowerCase() === 'running').map(container => container.Id));
    }));
  } catch (error) {
    const failure = classifyDockerError(error);
    return NextResponse.json(failure, { status: dockerFailureStatus(failure) });
  }
}

export const GET = (request: Request, segmentData: { params: Promise<{ hostId: string }> }) => withDemoSession(request, () => handleGET(request, segmentData));
