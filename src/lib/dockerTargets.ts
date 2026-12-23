import type { DockerActionConfig, DockerContainer } from './types';

const normalize = (name: string) => name.replace(/^\//, '').trim().toLowerCase();
/** Resolve exact names first, then Compose labels/suffixes; never arbitrary substrings. */
export function resolveDockerTarget(containers: DockerContainer[], target: string): DockerContainer {
  const wanted = normalize(target);
  if (!wanted) throw new Error('docker.failure.missing_target');
  const exact = containers.filter(container => (container.names || []).some(name => normalize(name) === wanted));
  const matches = exact.length ? exact : containers.filter(container =>
    container.labels?.['com.docker.compose.service'] === wanted
    || (container.names || []).some(name => {
      const value = normalize(name);
      return value.endsWith(`-${wanted}`) || value.endsWith(`_${wanted}`)
        || new RegExp(`[-_]${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[-_]\\d+$`).test(value);
    })
  );
  if (matches.length !== 1) throw new Error(matches.length ? 'docker.failure.ambiguous_target' : 'docker.failure.missing_target');
  return matches[0];
}

/** How many of an action's containers run; null when one of them cannot be read. */
export function dockerActionState(action: DockerActionConfig, byHost: Record<string, DockerContainer[] | undefined>): { running: number; total: number } | null {
  if (!action.targets.length) return null;
  let running = 0;
  for (const target of action.targets) {
    const containers = byHost[target.hostId];
    if (!containers) return null;
    try { if (resolveDockerTarget(containers, target.containerName).state === 'running') running++; } catch { return null; }
  }
  return { running, total: action.targets.length };
}

/** A switch is on when most of its containers run: pressing it stops them. */
export const mostlyRunning = ({ running, total }: { running: number; total: number }) => running > total / 2;
