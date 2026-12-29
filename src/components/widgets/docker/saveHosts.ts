import { demoFetch } from '@/lib/demoTransport';
import type { DockerHostDraft } from './DockerViews';

/** Saves new Docker hosts, or the one edited (`id`), one after the other; stops at the first refused, with why. */
export async function saveDockerHosts(drafts: readonly DockerHostDraft[], failed: string, id?: string): Promise<void> {
  for (const draft of drafts) {
    const response = await demoFetch('/api/config', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      // `type` names the update; the host's own kind travels as `connection`.
      body: JSON.stringify({ ...draft, type: 'dockerHost', connection: draft.type, ...(id ? { id } : {}) }),
    });
    if (response.ok) continue;
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error || failed);
  }
}
