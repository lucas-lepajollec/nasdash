'use client';


import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { useDocker } from '@/hooks/useDocker';
import { useI18n } from '@/i18n/I18nProvider';
import type { DockerHost } from '@/lib/types';
import ConfirmModal from '../../modals/ConfirmModal';

/**
 * Page-level state shared by the linked Docker widgets: the active host, the
 * selected container, pending confirmations and the host form. Widgets placed
 * on the same page stay in sync; each page has its own workspace.
 */

export type ContainerAction = 'start' | 'stop' | 'restart' | 'remove';

/** Fields of the container list used by the Docker widgets. */
export interface DockerContainerSummary {
  id: string;
  fullId: string;
  names: string[];
  image: string;
  state: string;
  status: string;
  created?: number;
  labels?: Record<string, string>;
}

type DockerState = ReturnType<typeof useDocker>;

interface DockerWorkspaceValue extends DockerState {
  hosts: DockerHost[];
  /** Containers minus those matching hidden secret services. */
  visibleContainers: DockerContainerSummary[];
  requestAction: (id: string, action: ContainerAction, name: string) => void;
  /** Saves the order of the hosts. */
  orderHosts: (ids: readonly string[]) => void;
  /** The page still has the former counters widget: the hosts widget leaves its counters to it. */
  summaryOnPage: boolean;
  /** Which other Docker widgets the page has: without the hosts one, the containers choose their host themselves. */
  hostsOnPage: boolean;
  explorerOnPage: boolean;
  /** The page is on screen: its widgets may ask the engine for more. */
  onScreen: boolean;
}

const DockerWorkspaceContext = createContext<DockerWorkspaceValue | null>(null);

export function DockerWorkspaceProvider({ enabled, widgetTypes, children }: { enabled: boolean; /** The widgets shown on the page. */ widgetTypes: readonly string[]; children: React.ReactNode }) {
  const { t } = useI18n();
  const { config, showSecretSections, reorderDockerHosts } = useConfig();
  const hosts = useMemo(() => config?.dockerHosts || [], [config?.dockerHosts]);
  const docker = useDocker(hosts, enabled);
  const { activeHostId, setActiveHostId, containers, containerAction } = docker;
  const [pendingConfirm, setPendingConfirm] = useState<{ id: string; action: ContainerAction; name: string } | null>(null);

  useEffect(() => {
    if (!activeHostId && hosts.length > 0) setActiveHostId(hosts[0].id);
    if (activeHostId && !hosts.some(host => host.id === activeHostId)) setActiveHostId(hosts[0]?.id ?? null);
  }, [activeHostId, hosts, setActiveHostId]);

  const categories = config?.categories;
  const visibleContainers = useMemo<DockerContainerSummary[]>(() => {
    const list = containers as DockerContainerSummary[];
    if (showSecretSections || !categories) return list;
    const secretServiceNames = new Set<string>();
    categories.forEach(category => {
      if (category.isSecret) category.services.forEach(service => secretServiceNames.add(service.name.toLowerCase().trim()));
    });
    return list.filter(container => !(container.names || []).some(name => (
      secretServiceNames.has(name.replace(/^\//, '').toLowerCase().trim())
    )));
  }, [containers, categories, showSecretSections]);

  const requestAction = (id: string, action: ContainerAction, name: string) => {
    if (action === 'start') containerAction(id, action).catch(() => undefined);
    else setPendingConfirm({ id, action, name });
  };

  const orderHosts = (ids: readonly string[]) => {
    const next = [...hosts].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    if (next.some((host, index) => host.id !== hosts[index].id)) void reorderDockerHosts(next);
  };

  const value: DockerWorkspaceValue = {
    ...docker,
    hosts,
    visibleContainers,
    requestAction,
    orderHosts,
    summaryOnPage: widgetTypes.includes('docker-summary'),
    hostsOnPage: widgetTypes.includes('docker-hosts'),
    explorerOnPage: widgetTypes.includes('docker-explorer'),
    onScreen: enabled,
  };

  const demoMode = config?.demoMode === true;
  const actionVerb = pendingConfirm?.action === 'stop' ? t('arrêter') : pendingConfirm?.action === 'restart' ? t('redémarrer') : t('supprimer');

  return (
    <DockerWorkspaceContext.Provider value={value}>
      {docker.actionError && !pendingConfirm && <p role="alert" className="ndc-dialog-hint" style={{ color: 'var(--nd-red)' }}>{docker.actionError}</p>}
      {children}
      <ConfirmModal
        isOpen={!!pendingConfirm}
        onClose={() => setPendingConfirm(null)}
        onConfirm={async () => { if (pendingConfirm) await containerAction(pendingConfirm.id, pendingConfirm.action); }}
        title={
          pendingConfirm?.action === 'stop' ? t('Arrêter le conteneur')
            : pendingConfirm?.action === 'restart' ? t('Redémarrer le conteneur')
              : t('Supprimer le conteneur')
        }
        description={demoMode
          ? t('docker.demoAction', { name: pendingConfirm?.name || '' })
          : t('docker.confirmAction', { action: actionVerb, name: pendingConfirm?.name || '' })}
        confirmLabel={
          pendingConfirm?.action === 'stop' ? t('Arrêter')
            : pendingConfirm?.action === 'restart' ? t('Redémarrer')
              : t('Supprimer')
        }
        tone={pendingConfirm?.action === 'restart' ? 'normal' : 'danger'}
        cancelLabel={t('Annuler')}
      />
    </DockerWorkspaceContext.Provider>
  );
}

export function useDockerWorkspace(): DockerWorkspaceValue {
  const context = useContext(DockerWorkspaceContext);
  if (!context) throw new Error('Docker widgets must be rendered inside a DockerWorkspaceProvider');
  return context;
}
