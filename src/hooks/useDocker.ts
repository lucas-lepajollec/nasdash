'use client';

import { demoFetch } from '@/lib/demoTransport';

import { useState, useCallback, useEffect } from 'react';
import useSWR from 'swr';
import { DockerHost } from '@/lib/types';
import { dockerJsonFetcher, readDockerResponse, dockerActionError } from '@/lib/dockerErrorContract';
import { useI18n } from '@/i18n/I18nProvider';

/** An engine that stopped answering is asked again at a steady pace: its widgets come back by themselves. */
const RETRY = { onErrorRetry: (_error: unknown, _key: string, _config: unknown, revalidate: (options: { retryCount: number }) => unknown, { retryCount }: { retryCount: number }) => { setTimeout(() => void revalidate({ retryCount }), 10_000); } };

export function getDockerRequestKeys(
  activeHostId: string | null,
  selectedContainerId: string | null,
  enabled: boolean,
) {
  const hostBase = enabled && activeHostId ? `/api/docker/${activeHostId}` : null;

  return {
    containers: hostBase ? `${hostBase}/containers?all=true` : null,
    detail: hostBase && selectedContainerId ? `${hostBase}/containers/${selectedContainerId}` : null,
    images: hostBase ? `${hostBase}/images` : null,
    volumes: hostBase ? `${hostBase}/volumes` : null,
  };
}

export function useDocker(hosts: DockerHost[], enabled = true) {
  const { t } = useI18n();
  const [activeHostId, setActiveHostId] = useState<string | null>(hosts[0]?.id || null);
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  useEffect(() => { setSelectedContainerId(null); setActionError(null); }, [activeHostId]);
  const requestKeys = getDockerRequestKeys(activeHostId, selectedContainerId, enabled);

  // Containers list
  const { data: containers, error: containersError, isLoading: containersLoading, mutate: refreshContainers } = useSWR(
    requestKeys.containers,
    dockerJsonFetcher,
    { ...RETRY, refreshInterval: 5000 }
  );

  // Container detail (only when one is selected)
  const { data: containerDetail, error: detailError, mutate: refreshDetail } = useSWR(
    requestKeys.detail,
    dockerJsonFetcher,
    { ...RETRY, refreshInterval: 3000 }
  );

  // Images
  const { data: images, error: imagesError, isLoading: imagesLoading, mutate: refreshImages } = useSWR(
    requestKeys.images,
    dockerJsonFetcher,
    { ...RETRY, refreshInterval: 30000 } // Refresh every 30s — images don't change often
  );

  // Volumes
  const { data: volumes, error: volumesError, isLoading: volumesLoading, mutate: refreshVolumes } = useSWR(
    requestKeys.volumes,
    dockerJsonFetcher,
    { ...RETRY, refreshInterval: 30000 }
  );

  // Container action
  const containerAction = useCallback(async (containerId: string, action: 'start' | 'stop' | 'restart' | 'remove') => {
    if (!activeHostId) return;
    setActionLoading(`${containerId}-${action}`);
    setActionError(null);
    try {
      const res = await demoFetch(`/api/docker/${activeHostId}/containers/${containerId}?action=${action}`, {
        method: 'POST',
      });
      await readDockerResponse(res);
      // Wait a beat then refresh
      await new Promise(r => setTimeout(r, 500));
      await refreshContainers();
      if (selectedContainerId === containerId) {
        if (action === 'remove') {
          setSelectedContainerId(null);
        } else {
          await refreshDetail();
        }
      }
    } catch (e: unknown) {
      const message = dockerActionError(e, t);
      setActionError(message);
      console.error(`Docker action ${action} failed:`, message);
      throw new Error(message);
    } finally {
      setActionLoading(null);
    }
  }, [activeHostId, selectedContainerId, refreshContainers, refreshDetail, t]);

  return {
    // Host
    activeHostId,
    setActiveHostId,
    activeHost: hosts.find(h => h.id === activeHostId) || null,

    // Containers
    containers: Array.isArray(containers) ? containers : [],
    containersError,
    containersLoading,
    refreshContainers,

    // Selected container
    selectedContainerId,
    setSelectedContainerId,
    containerDetail,
    detailError,

    // Images
    images: Array.isArray(images) ? images : [],
    imagesError,
    imagesLoading,
    refreshImages,

    // Volumes
    volumes: Array.isArray(volumes) ? volumes : [],
    volumesError,
    volumesLoading,
    refreshVolumes,

    // Actions
    containerAction,
    actionLoading,
    actionError,
  };
}
