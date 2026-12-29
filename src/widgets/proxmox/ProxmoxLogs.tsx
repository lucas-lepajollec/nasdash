'use client';

import React, { useState } from 'react';
import { LogsHead, logLookOf } from '@/components/terminal/LogView';
import { MachineLogs } from '@/components/terminal/MachineLogs';
import { Button } from '@/components/ui/Button';
import { WidgetState } from '@/components/ui/WidgetState';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { TerminalMachine } from '@/lib/terminal/machines';
import type { ProxmoxNode } from '@/lib/widgetData/contracts';
import type { GuestSource } from './guest';
import { GuestAccessDialog } from './GuestAccessDialog';
import { ServerAccessDialog } from './ServerAccessDialog';
import { useGuestSelection } from './selection';

/**
 * System logs, live: a guest's or a server's. One access given to the server
 * shows them all; a guest may also have an access of its own.
 */
export function ProxmoxLogs({ machine, source, isVisible, hidden, mute = false, height, server, own }: {
  machine?: TerminalMachine;
  source: GuestSource;
  isVisible: boolean;
  /** What is sensitive is hidden for now. */
  hidden: boolean;
  /** Reached, but it has nothing to answer with. */
  mute?: boolean;
  /** Another height than the widget's. */
  height?: number;
  server: { node: Pick<ProxmoxNode, 'id' | 'address'>; nodes: readonly ProxmoxNode[] };
  own?: { guest: string; name: string; addresses?: string[] };
}) {
  const { t } = useI18n();
  const { config } = useConfig();
  const { connection } = useGuestSelection(source.settings);
  const [editing, setEditing] = useState<'server' | 'own' | null>(null);
  // The access was just looked at, and maybe the server put right: connected again.
  const [visits, setVisits] = useState(0);
  const close = () => { setEditing(null); setVisits(visits + 1); };
  const chosen = logLookOf(source.settings), look = height ? { ...chosen, height } : chosen;
  return (
    <div>
      {machine && !mute && !hidden && isVisible
        ? <MachineLogs key={`${machine.id}:${visits}`} machine={machine} demo={config?.demoMode === true} look={look} onSettings={() => setEditing(machine.through || !own ? 'server' : 'own')} />
        : (
          <>
            <LogsHead />
            <div className="ndc-box">
              {mute ? <WidgetState title={t('widgets.proxmox.access.noAgent')} text={t('widgets.proxmox.access.noAgentText')}><Button size="s" onClick={() => setEditing('own')}>{t('widgets.proxmox.access.ownSetUp')}</Button></WidgetState>
                : !machine ? (
                  <WidgetState title={t('widgets.proxmox.access.noLogs')} text={t('widgets.proxmox.access.why', { server: server.node.id })}>
                    <Button size="s" onClick={() => setEditing('server')}>{t('widgets.proxmox.access.setUp')}</Button>
                    {own && <Button size="s" variant="link" onClick={() => setEditing('own')}>{t('widgets.proxmox.access.ownOnly')}</Button>}
                  </WidgetState>
                )
                  : hidden ? <WidgetState title={t('Logs masqués — désactivez le mode secret pour afficher')} />
                    // Out of sight, nothing stays connected.
                    : <div style={{ height: look.height }} />}
            </div>
          </>
        )}
      {editing === 'server' && <ServerAccessDialog integrationId={connection} node={server.node} nodes={server.nodes} onClose={close} />}
      {editing === 'own' && own && <GuestAccessDialog integrationId={connection} guest={own.guest} name={own.name} addresses={own.addresses} onClose={close} />}
    </div>
  );
}
