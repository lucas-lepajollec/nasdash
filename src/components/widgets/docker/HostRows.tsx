'use client';

import React from 'react';
import useSWR from 'swr';
import { StatusDot } from '@/components/ui/Parts';
import { useI18n } from '@/i18n/I18nProvider';
import { dockerJsonFetcher } from '@/lib/dockerErrorContract';
import type { DockerHost } from '@/lib/types';
import { Emoji } from '../../shared/Emoji';

/**
 * Every Docker host at once, for the hosts widget: whether it answers and how
 * many of its containers run. The one pressed is the one the page shows. The
 * same address as the workspace's own reading: the chosen host is asked once.
 */
export function HostRows({ hosts, activeHostId, onScreen, onChoose }: { hosts: readonly DockerHost[]; activeHostId: string | null; onScreen: boolean; onChoose: (id: string) => void }) {
  const { t } = useI18n();
  return <div className="nd-containers-grid is-compact ndc-host-rows" role="group" aria-label={t('Hôtes Docker')}>{hosts.map(host => <HostRow key={host.id} host={host} active={host.id === activeHostId} onScreen={onScreen} onChoose={onChoose} />)}</div>;
}

function HostRow({ host, active, onScreen, onChoose }: { host: DockerHost; active: boolean; onScreen: boolean; onChoose: (id: string) => void }) {
  const { t } = useI18n();
  const { data, error } = useSWR<{ state: string }[]>(onScreen ? `/api/docker/${host.id}/containers?all=true` : null, dockerJsonFetcher, { refreshInterval: active ? 5_000 : 30_000, revalidateOnFocus: false });
  const list = Array.isArray(data) ? data : undefined, running = list?.filter(container => container.state === 'running').length ?? 0;
  const state = error ? t('docker.hosts.unreachable') : list ? t('docker.hosts.running', { running, total: list.length }) : t('docker.hosts.loading');
  return (
    <div className={`nd-container-card is-compact ${active ? 'is-selected' : ''}`} role="button" tabIndex={0} aria-pressed={active} onClick={() => onChoose(host.id)}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onChoose(host.id); } }}>
      <span className="ndc-host-label"><Emoji emoji={host.icon} /><span className="ndc-host-name" title={host.name}>{host.name}</span><StatusDot state={error ? 'bad' : list ? 'ok' : 'off'} /></span>
      <span className="nd-container-status">{state}</span>
    </div>
  );
}
