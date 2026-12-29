import { NextResponse } from 'next/server';
import { readConfig } from '@/lib/config';
import { isAdmin, checkAdmin } from '@/lib/auth';
import { checkReadAccess, READ_ACCESS } from '@/lib/access';
import {
  classifyDockerError,
  dockerFailureStatus,
  fetchDockerApi,
  readDockerJson,
  requireDockerObject,
  requireDockerFields,
  DockerInvalidResponseError,
  reportDockerFailure,
  reportDockerSuccess,
} from '@/lib/dockerClient';
import { readContainerStats, type ContainerStats } from '@/lib/dockerStats';
import { isDemoMode } from '@/lib/demoMode';
import { containerStopWanted } from '@/lib/notifications/watch';
import {
  getDemoContainerState,
  isDemoContainerRemoved,
  normalizeDemoContainerId,
  removeDemoContainer,
  setDemoContainerState,
  withDemoSession,
} from '@/lib/demoSession';
import { demoContainerSeed, demoContainerStats, demoContainerStatus, demoStackOf, demoStartedAt, getDemoDockerService } from '@/lib/demoDockerFixtures';

export const dynamic = 'force-dynamic';

interface DockerInspectMount {
  Type: string;
  Name?: string;
  Source: string;
  Destination: string;
  RW: boolean;
}

interface DockerPortBinding {
  HostIp?: string;
  HostPort?: string;
}

interface DockerContainerInspect {
  Id?: string;
  Name?: string;
  Config?: {
    Image?: string;
    Env?: string[];
    Labels?: Record<string, string>;
  };
  State?: { Status?: string; StartedAt?: string; FinishedAt?: string };
  HostConfig?: { PortBindings?: Record<string, DockerPortBinding[] | null> };
  Mounts?: DockerInspectMount[];
  Created?: string;
  RestartCount?: number;
}

function getDockerHost(hostId: string) {
  const config = readConfig();
  return (config.dockerHosts || []).find(h => h.id === hostId);
}

// GET /api/docker/[hostId]/containers/[id] — container details
// POST /api/docker/[hostId]/containers/[id]?action=start|stop|restart|remove
async function handleGET(
  request: Request,
  segmentData: { params: Promise<{ hostId: string; id: string }> }
) {
  let resolvedHostId = 'unknown';
  try {
    const config = readConfig();
    const access = checkReadAccess(
      request,
      config.settings?.securityMode || 'public',
      READ_ACCESS.dockerDetails
    );
    if (access.error) return access.error;

    const { hostId, id } = await segmentData.params;
    resolvedHostId = hostId;
    const host = getDockerHost(hostId);
    if (!host) return NextResponse.json({ error: 'Host not found' }, { status: 404 });

    const isAdminUser = isAdmin(request);

    // Mock details
    const isMockMode = isDemoMode();
    if (isMockMode) {
      const normalizedId = normalizeDemoContainerId(id);
      if (isDemoContainerRemoved(normalizedId)) {
        return NextResponse.json({ error: 'Container not found' }, { status: 404 });
      }

      const found = getDemoDockerService(normalizedId);
      if (!found) return NextResponse.json({ error: 'Container not found' }, { status: 404 });

      const state = getDemoContainerState(normalizedId, found.defaultState);
      const seed = demoContainerSeed(found);

      const result = {
        id: found.id,
        fullId: found.id.padEnd(64, '0'),
        name: found.name,
        image: found.image,
        state: state,
        status: demoContainerStatus(state),
        startedAt: demoStartedAt(seed % 20),
        finishedAt: '',
        created: 1780517682,
        restartCount: 0,
        ports: found.ports.map(port => ({
          containerPort: `${port.privatePort}/${port.type}`,
          hostBindings: port.publicPort ? [`0.0.0.0:${port.publicPort}`] : [],
        })),
        mounts: found.mounts,
        env: isAdminUser ? ["PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"] : ["<REDACTED - ADMINISTRATOR ONLY>"],
        labels: {
          'com.docker.compose.project': demoStackOf(found.name),
          'com.docker.compose.service': found.name,
          'io.nasdash.demo.service-id': found.serviceId,
        },
        stats: demoContainerStats(found, state),
      };
      return NextResponse.json(result);
    }

    const detailResponse = await fetchDockerApi(host, `/containers/${encodeURIComponent(id)}/json`);
    const detail = requireDockerObject<DockerContainerInspect>(await readDockerJson(detailResponse), 'Id');

    requireDockerFields(detail as unknown as Record<string, unknown>, ['Mounts'], ['Config', 'State', 'HostConfig']);
    if (detail.Mounts?.some(mount => !mount || typeof mount !== 'object')) throw new DockerInvalidResponseError();
    requireDockerFields((detail.HostConfig || {}) as Record<string, unknown>, [], ['PortBindings']);
    if (Object.values(detail.HostConfig?.PortBindings || {}).some(bindings => bindings !== null && (!Array.isArray(bindings) || bindings.some(binding => !binding || typeof binding !== 'object')))) throw new DockerInvalidResponseError();
    // Also get one-shot stats
    let stats: ContainerStats | null = null;
    let statsError = null;
    try { stats = await readContainerStats(host, id); }
    catch (error) { statsError = classifyDockerError(error); }

    const result = {
      id: detail.Id?.substring(0, 12),
      fullId: detail.Id,
      name: detail.Name?.replace(/^\//, ''),
      image: detail.Config?.Image,
      state: detail.State?.Status?.toLowerCase() || 'unknown',
      status: detail.State?.Status || '',
      startedAt: detail.State?.StartedAt,
      finishedAt: detail.State?.FinishedAt,
      created: detail.Created,
      restartCount: detail.RestartCount || 0,
      ports: Object.entries(detail.HostConfig?.PortBindings || {}).map(([containerPort, bindings]) => ({
        containerPort,
        hostBindings: (bindings || []).map(b => `${b.HostIp || '0.0.0.0'}:${b.HostPort}`),
      })),
      mounts: (detail.Mounts || []).map(m => ({
        type: m.Type,
        name: m.Name,
        source: m.Source,
        destination: m.Destination,
        rw: m.RW,
      })),
      env: isAdminUser ? (detail.Config?.Env || []).slice(0, 50) : ["<REDACTED - ADMINISTRATOR ONLY>"], // Limit and protect for safety
      labels: detail.Config?.Labels || {},
      statsAvailable: stats !== null,
      statsError,
      stats,
    };

    reportDockerSuccess(resolvedHostId);
    return NextResponse.json(result);
  } catch (error: unknown) {
    const failure = classifyDockerError(error);
    reportDockerFailure(resolvedHostId, failure);
    return NextResponse.json(failure, { status: dockerFailureStatus(failure) });
  }
}

// POST — container actions (start, stop, restart, remove)
async function handlePOST(
  request: Request,
  segmentData: { params: Promise<{ hostId: string; id: string }> }
) {
  const authError = checkAdmin(request);
  if (authError) return authError;

  let resolvedHostId = 'unknown';
  try {
    const { hostId, id } = await segmentData.params;
    resolvedHostId = hostId;
    const host = getDockerHost(hostId);
    if (!host) return NextResponse.json({ error: 'Host not found' }, { status: 404 });

    const url = new URL(request.url);
    const action = url.searchParams.get('action');

    if (!action || !['start', 'stop', 'restart', 'remove'].includes(action)) {
      return NextResponse.json({ error: 'Invalid action. Use: start, stop, restart, remove' }, { status: 400 });
    }

    // Mock action success
    const isMockModePost = isDemoMode();
    if (isMockModePost) {
      if (action === 'remove') {
        removeDemoContainer(id);
        return NextResponse.json({ ok: true, action, simulated: true });
      }
      const newState = action === 'start' ? 'running' : action === 'stop' ? 'exited' : 'running';
      setDemoContainerState(id, newState);
      return NextResponse.json({ ok: true, action, simulated: true });
    }

    const encodedId = encodeURIComponent(id);
    const endpoint = action === 'remove'
      ? `/containers/${encodedId}?force=true`
      : `/containers/${encodedId}/${action}`;
    const method = action === 'remove' ? 'DELETE' : 'POST';

    // For DELETE we need a custom fetch
    if (action === 'remove') {
      await fetchDockerApi(host, endpoint, { method: 'DELETE' }, 30_000, [304]);
      return NextResponse.json({ ok: true, action });
    }

    // Wanted, so not something to be told about.
    if (action === 'stop') containerStopWanted(hostId, id);
    await fetchDockerApi(host, endpoint, { method }, 30_000, [304]);
    return NextResponse.json({ ok: true, action });
  } catch (error: unknown) {
    const failure = classifyDockerError(error);
    reportDockerFailure(resolvedHostId, failure);
    return NextResponse.json(failure, { status: dockerFailureStatus(failure) });
  }
}

export function GET(
  request: Request,
  segmentData: { params: Promise<{ hostId: string; id: string }> },
) {
  return withDemoSession(request, () => handleGET(request, segmentData));
}

export function POST(
  request: Request,
  segmentData: { params: Promise<{ hostId: string; id: string }> },
) {
  return withDemoSession(request, () => handlePOST(request, segmentData));
}
