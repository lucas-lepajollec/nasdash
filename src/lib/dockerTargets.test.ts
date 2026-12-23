import { describe, expect, it } from 'vitest';
import { dockerActionState, mostlyRunning, resolveDockerTarget } from './dockerTargets';
import type { DockerActionConfig, DockerContainer } from './types';
const container = (name: string, id: string, service?: string) => ({ id, fullId: id, names: [name], state: 'running', labels: service ? { 'com.docker.compose.service': service } : {} } as DockerContainer);

describe('Docker quick action target resolution', () => {
  it('ignores a backup prefix and chooses the Compose suffix regardless of list order', () => {
    const backup = container('audit-db-backup', 'backup');
    const db = container('audit-db', 'database');
    for (const list of [[backup, db], [db, backup]]) expect(resolveDockerTarget(list, 'db')).toBe(db);
  });
  it('prioritises exact container names over Compose service labels', () => {
    const exact = container('/DB', 'exact');
    expect(resolveDockerTarget([container('stack-other', 'other', 'db'), exact], 'db')).toBe(exact);
  });
  it('supports Compose v1 and v2 replica suffixes while refusing ambiguous replicas', () => {
    const first = container('stack_db_1', 'one');
    expect(resolveDockerTarget([first], 'db')).toBe(first);
    expect(() => resolveDockerTarget([first, container('other-db-2', 'two')], 'db')).toThrow('ambiguous_target');
  });
  it('never turns an arbitrary substring into an operational target', () => {
    expect(() => resolveDockerTarget([container('database-backup', 'backup')], 'db')).toThrow('missing_target');
  });
});

describe('Docker quick action state', () => {
  const action = (...names: string[]) => ({ id: 'a', name: 'A', icon: 'Play', actionType: 'switch', targets: names.map(containerName => ({ hostId: 'nas', containerName })) } as DockerActionConfig);
  const stopped = { ...container('db', '2'), state: 'exited' } as DockerContainer;

  it('counts the containers that run', () => {
    expect(dockerActionState(action('web', 'db'), { nas: [container('web', '1'), stopped] })).toEqual({ running: 1, total: 2 });
  });
  it('says nothing when a host or a container cannot be read', () => {
    expect(dockerActionState(action('web'), { nas: undefined })).toBeNull();
    expect(dockerActionState(action('web', 'gone'), { nas: [container('web', '1')] })).toBeNull();
    expect(dockerActionState(action(), { nas: [] })).toBeNull();
  });
  it('is on when more than half of them run', () => {
    expect(mostlyRunning({ running: 1, total: 2 })).toBe(false);
    expect(mostlyRunning({ running: 2, total: 3 })).toBe(true);
  });
});
