import type { ToolContext } from './context';
import { ToolError } from './errors';
import { ask } from './inside';
import type { Reading } from './readings';

/** Finds what an AI names: a connection, a Docker host and its containers. What it got wrong is answered with what exists. */
export function connectionsOf(context: ToolContext, entry: Reading, wanted?: string) {
  const found = (context.config.integrations ?? []).filter(instance => entry.types.includes(instance.type));
  if (!wanted) return found;
  const name = wanted.toLowerCase(), one = found.filter(instance => instance.id === wanted || instance.name.toLowerCase() === name);
  if (!one.length) throw new ToolError(`No connection named "${wanted}" here. Connections: ${found.map(instance => instance.name).join(', ') || 'none'}.`);
  return one;
}

export interface Container { id: string; fullId?: string; names?: string[]; image?: string; state?: string; status?: string; ports?: { publicPort?: number; privatePort?: number; type?: string }[]; labels?: Record<string, string> }
export const hostsNamed = (context: ToolContext, wanted?: string) => {
  const hosts = context.config.dockerHosts ?? [], found = wanted ? hosts.filter(host => host.id === wanted || host.name.toLowerCase() === wanted.toLowerCase()) : hosts;
  if (!found.length) throw new ToolError(wanted ? `No Docker host named "${wanted}". Hosts: ${hosts.map(host => host.name).join(', ') || 'none'}.` : 'No Docker host is connected.');
  return found;
};
export async function containersOf(context: ToolContext, hostId: string) {
  const { GET } = await import('@/app/api/docker/[hostId]/containers/route');
  return ask<Container[]>(context.user, GET, `/api/docker/${encodeURIComponent(hostId)}/containers`, { params: { hostId } });
}
