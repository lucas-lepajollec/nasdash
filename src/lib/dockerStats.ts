import { DockerInvalidResponseError, fetchDockerApi, readDockerJson } from './dockerClient';
import type { DockerHost } from './types';

/** What one container uses now, as the Docker engine counts it. */
export interface ContainerStats { cpuPercent: number; memUsage: number; memLimit: number; memPercent: number; netInput: number; netOutput: number }
/** The part of it a list sorts by. */
export type ContainerLoad = Pick<ContainerStats, 'cpuPercent' | 'memUsage'>;

interface RawStats {
  cpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number; online_cpus?: number };
  precpu_stats?: { cpu_usage?: { total_usage?: number }; system_cpu_usage?: number };
  memory_stats?: { usage?: number; limit?: number };
  networks?: Record<string, { rx_bytes?: number; tx_bytes?: number }>;
}

const tenth = (value: number) => Math.round(value * 10) / 10;

export function toContainerStats(answer: unknown): ContainerStats {
  const stats = answer as RawStats | null;
  if (!stats || typeof stats.cpu_stats?.cpu_usage?.total_usage !== 'number' || typeof stats.memory_stats?.usage !== 'number' || typeof stats.memory_stats?.limit !== 'number') throw new DockerInvalidResponseError();
  const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - (stats.precpu_stats?.cpu_usage?.total_usage || 0);
  const systemDelta = (stats.cpu_stats.system_cpu_usage || 0) - (stats.precpu_stats?.system_cpu_usage || 0);
  const memUsage = stats.memory_stats.usage, memLimit = stats.memory_stats.limit || 1;
  const networks = Object.values(stats.networks ?? {});
  return {
    cpuPercent: tenth(systemDelta > 0 ? (cpuDelta / systemDelta) * (stats.cpu_stats.online_cpus || 1) * 100 : 0),
    memUsage, memLimit, memPercent: tenth((memUsage / memLimit) * 100),
    netInput: networks.reduce((total, network) => total + (network.rx_bytes || 0), 0),
    netOutput: networks.reduce((total, network) => total + (network.tx_bytes || 0), 0),
  };
}

/** The engine measures for about a second before it answers. */
export async function readContainerStats(host: DockerHost, id: string): Promise<ContainerStats> {
  return toContainerStats(await readDockerJson(await fetchDockerApi(host, `/containers/${encodeURIComponent(id)}/stats?stream=false`)));
}

/** Asked together, a few at a time: an engine with a hundred containers is not flooded. */
const AT_ONCE = 12;

/** The load of every running container, by its full id; one that does not answer is left out. */
export async function readContainerLoads(host: DockerHost, ids: readonly string[]): Promise<Record<string, ContainerLoad>> {
  const waiting = [...ids], loads: Record<string, ContainerLoad> = {};
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, waiting.length) }, async () => {
    for (let id = waiting.shift(); id; id = waiting.shift()) {
      const stats = await readContainerStats(host, id).catch(() => undefined);
      if (stats) loads[id] = { cpuPercent: stats.cpuPercent, memUsage: stats.memUsage };
    }
  }));
  return loads;
}
