import type { IntegrationInstance } from '@/lib/types';
import { object, serviceJson, ServiceError } from '@/lib/widgetData/services';

/**
 * Proxmox VE's API for the widgets, through the monitoring connection already
 * saved for the machines (address, port, API token): nothing more to set up.
 * `serviceJson` adds the deadline, the size limit and the certificate choice.
 */
export const proxmoxBase = ({ settings }: IntegrationInstance) => `https://${(settings.ip ?? '').replace(/^https?:\/\//, '').replace(/\/+$/, '')}:${settings.port || '8006'}`;

export async function proxmoxRequest<T = unknown>(instance: IntegrationInstance, path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', params?: Record<string, string>): Promise<T> {
  const { username } = instance.settings, password = instance.secrets?.password;
  if (!instance.settings.ip || !username || !password) throw new ServiceError('integrations.error.missingCredentials', 400);
  const answer = await serviceJson<{ data?: T }>(
    { ...instance, settings: { ...instance.settings, url: proxmoxBase(instance) } }, `/api2/json${path}`,
    // Proxmox refuses a POST without a length; an empty form is enough.
    { method, headers: { Authorization: `PVEAPIToken=${username}=${password}`, Accept: 'application/json', ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) }, ...(method === 'POST' ? { body: new URLSearchParams(params).toString() } : {}) },
  );
  if (!('data' in object(answer))) throw new ServiceError('widgets.error.parse');
  return answer.data as T;
}

/** The token is known but may not do this: said apart from a wrong token. */
export const isRefused = (error: unknown) => error instanceof ServiceError && error.parameters?.status === 403;
