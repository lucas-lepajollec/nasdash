import type { DockerHost } from './types';
import { DockerApiHttpError, DockerInvalidResponseError, readDockerJson, relayRequest } from './dockerClient';

/** One Docker engine a Portainer or Dockhand server manages: what a host's `target` names. */
export interface DockerEnvironment { id: string; name: string }

/** Portainer's kinds of environments that are Docker: direct, agent and edge agent (the others are Azure and Kubernetes). */
const PORTAINER_DOCKER = new Set([1, 2, 4]);

/**
 * Every Docker engine behind a Portainer or Dockhand server
 * (`GET /api/endpoints`; `GET /api/environments`, which asks a role for
 * `environments:view`), in its own order.
 */
export async function listEnvironments(server: Pick<DockerHost, 'type' | 'url' | 'token' | 'allowSelfSigned'>): Promise<DockerEnvironment[]> {
  const portainer = server.type === 'portainer';
  const response = await relayRequest(server, portainer ? '/api/endpoints?excludeSnapshots=true' : '/api/environments');
  if (!response.ok) throw new DockerApiHttpError(response.status);
  const answer = await readDockerJson(response);
  if (!Array.isArray(answer)) throw new DockerInvalidResponseError();
  return answer.flatMap((item): DockerEnvironment[] => {
    if (!item || typeof item !== 'object') throw new DockerInvalidResponseError();
    const { Id, id = Id, Name, name = Name, Type } = item as Record<string, unknown>;
    if ((typeof id !== 'number' && typeof id !== 'string') || !/^[A-Za-z0-9_-]{1,64}$/.test(String(id))) throw new DockerInvalidResponseError();
    if (portainer && !PORTAINER_DOCKER.has(Number(Type))) return [];
    return [{ id: String(id), name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 200) : String(id) }];
  });
}
