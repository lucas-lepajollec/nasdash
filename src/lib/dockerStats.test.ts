import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DockerHost } from './types';
import { readContainerLoads, toContainerStats } from './dockerStats';

const raw = (cpu: number, memory: number) => ({ cpu_stats: { cpu_usage: { total_usage: 200 + cpu }, system_cpu_usage: 2000, online_cpus: 4 }, precpu_stats: { cpu_usage: { total_usage: 200 }, system_cpu_usage: 1000 }, memory_stats: { usage: memory, limit: 1000 }, networks: { eth0: { rx_bytes: 5, tx_bytes: 7 }, eth1: { rx_bytes: 1 } } });

describe('container load', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is counted as Docker does, on every core together', () => {
    expect(toContainerStats(raw(100, 250))).toEqual({ cpuPercent: 40, memUsage: 250, memLimit: 1000, memPercent: 25, netInput: 6, netOutput: 7 });
    expect(() => toContainerStats({ message: 'no such container' })).toThrow();
  });

  it('is read for each container, a few at a time, without the ones that do not answer', async () => {
    let busy = 0, most = 0;
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      most = Math.max(most, busy += 1);
      await new Promise(resolve => setTimeout(resolve, 2));
      busy -= 1;
      return String(url).includes('/c7/') ? new Response('{}', { status: 404 }) : Response.json(raw(100, 250));
    }));
    const loads = await readContainerLoads({ id: 'h', name: 'h', icon: '', type: 'tcp', url: 'http://192.0.2.1:2375' } as DockerHost, Array.from({ length: 40 }, (_, index) => `c${index}`));
    expect(Object.keys(loads)).toHaveLength(39);
    expect(loads.c3).toEqual({ cpuPercent: 40, memUsage: 250 });
    expect(most).toBeLessThanOrEqual(12);
  });
});
