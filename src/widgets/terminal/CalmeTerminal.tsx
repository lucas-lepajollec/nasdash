'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Power, RotateCcw } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import type { WidgetSettings } from '@/lib/pages/types';
import type { TerminalMachine } from '@/lib/terminal/machines';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import CustomSelect from '@/components/shared/CustomSelect';
import { Emoji } from '@/components/shared/Emoji';
import { WidgetSettingsButton } from '@/components/widgets/content/kit';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import type { LinkState } from '@/components/terminal/link';
import { TerminalPane, type Held, type TerminalPaneHandle } from '@/components/terminal/TerminalPane';
import { AutoScrollSwitch, TerminalBackgroundField, terminalBackgroundOf, TerminalHeightField, terminalHeightOf } from '@/components/terminal/TerminalControls';
import { HeldNotice, TerminalNotice } from '@/components/terminal/TerminalNotice';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { Switch } from '@/components/ui/Checks';
import { GuestAccessDialog } from '../proxmox/GuestAccessDialog';
import { useServerMachines } from '../proxmox/useServerMachines';
import { CalmeWidget } from '../calme';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

type PaneStatus = LinkState['status'] | 'idle';

/** A machine in the list: its icon, its name and, after it, the state of its session as a dot. */
function MachineLabel({ icon, name, status, statusLabel }: { icon: string; name: string; status: PaneStatus; statusLabel: string }) {
  return (
    <span className="ndw-terminal-machine-label">
      <Emoji emoji={icon} className="ndw-terminal-machine-icon" />
      <span className="ndw-terminal-machine-text">{name}</span>
      <span className={`ndw-terminal-dot is-${status}`} title={statusLabel} aria-hidden="true" />
      <span className="ndw-terminal-sr">{statusLabel}</span>
    </span>
  );
}

function storedMachine(widgetId: string): string | null {
  try { return localStorage.getItem(`nasdash.terminal.machine.${widgetId}`); } catch { return null; }
}

/**
 * A terminal on the machines that have terminal access (set in each
 * machine's settings, or in Proxmox's widgets for its virtual machines and
 * containers). A list switches between them; each one keeps its
 * shell while another is shown, and finds it again after a reload.
 */
export default function CalmeTerminal({ widgetId, settings, editMode, isVisible, onUpdateSettings }: {
  widgetId: string;
  settings: WidgetSettings;
  editMode: boolean;
  isVisible: boolean;
  onUpdateSettings: (settings: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const { hidden } = useHidden();
  const { config, setDeviceModal } = useConfig();
  const { openMachines } = useOpenSettings();
  const demo = config?.demoMode === true;
  const { machines, loading, hasServers } = useServerMachines(settings.containers !== false, isVisible);
  const [guestSettings, setGuestSettings] = useState<TerminalMachine | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setPicked(storedMachine(widgetId)); }, [widgetId]);
  // The machine left open last may be a container Proxmox is still listing: no shell on another one meanwhile.
  const waiting = loading && picked !== null && !machines.some(machine => machine.id === picked);
  const current = waiting ? undefined : machines.find(machine => machine.id === picked) ?? machines[0];
  // Machines whose terminal was opened here: kept mounted, so their shell stays drawn.
  const [opened, setOpened] = useState<string[]>([]);
  const [states, setStates] = useState<Record<string, LinkState>>({});
  const [held, setHeld] = useState<Record<string, Held>>({});
  const [focusRequests, setFocusRequests] = useState<Record<string, number>>({});
  const panes = useRef<Record<string, TerminalPaneHandle | null>>({});
  const height = terminalHeightOf(settings);
  const background = terminalBackgroundOf(settings);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (!current || !isVisible) return;
    setOpened(list => list.includes(current.id) ? list : [...list, current.id]);
  }, [current, isVisible]);
  // A machine whose access was removed: its terminal goes.
  const available = machines.map(machine => machine.id).join(',');
  useEffect(() => {
    const ids = new Set(available.split(','));
    setOpened(list => list.some(id => !ids.has(id)) ? list.filter(id => ids.has(id)) : list);
  }, [available]);

  const choose = (id: string) => {
    setPicked(id);
    setFocusRequests(requests => ({ ...requests, [id]: (requests[id] ?? 0) + 1 }));
    try { localStorage.setItem(`nasdash.terminal.machine.${widgetId}`, id); } catch { /* kept for this visit only */ }
  };
  const report = useCallback((id: string, state: LinkState) => setStates(all => ({ ...all, [id]: state })), []);

  const state: LinkState = current ? states[current.id] ?? { status: 'connecting' } : { status: 'ended' };
  const title = t('widget.terminal.name');
  const settingsButton = editMode && (
    <WidgetSettingsButton title={t('widgets.settingsOf', { name: title })} settings={settings} onSave={onUpdateSettings} width={420}>
      {(draft, change) => (
        <>
          <TerminalHeightField draft={draft} change={change} />
          <TerminalBackgroundField draft={draft} change={change} />
          {hasServers && <CalmeRow label={t('widgets.terminal.containers')} info={t('widgets.terminal.containersHint')}><Switch label={t('widgets.terminal.containers')} checked={draft.containers !== false} onChange={on => change({ containers: on ? null : false })} /></CalmeRow>}
        </>
      )}
    </WidgetSettingsButton>
  );

  if (!current) {
    return (
      <CalmeWidget title={title} editMode={editMode}>
        {settingsButton}
        {waiting ? <WidgetLoading rows={[terminalHeightOf(settings)]} /> : <WidgetState title={t('widgets.terminal.emptyTitle')} text={t('widgets.terminal.emptyText')}>
          <Button size="s" onClick={openMachines}>{t('widgets.terminal.openMachines')}<ArrowRight /></Button>
        </WidgetState>}
      </CalmeWidget>
    );
  }

  const statusOf = (id: string): PaneStatus => states[id]?.status ?? (opened.includes(id) ? 'connecting' : 'idle');
  const labelOf = (status: PaneStatus) => status === 'open' ? t('widgets.terminal.status.open')
    : status === 'connecting' ? t('widgets.terminal.status.connecting')
      : status === 'ended' ? t('widgets.terminal.status.ended')
        : status === 'error' ? t('widgets.terminal.status.error')
          : t('widgets.terminal.status.idle');
  const label = (machine: TerminalMachine) => <MachineLabel icon={machine.icon} name={machine.name} status={statusOf(machine.id)} statusLabel={labelOf(statusOf(machine.id))} />;

  const openMachineSettings = () => {
    // A container entered through its server: the access is the server's.
    if (current.through) setGuestSettings(machines.find(machine => machine.id === current.through?.accessId) ?? null);
    else if (current.guest) setGuestSettings(current);
    else setDeviceModal({ open: true, device: config?.devices?.find(device => device.id === current.id) });
  };

  return (
    <CalmeWidget title={title} editMode={editMode} flush>
      {settingsButton}
      <div className={`ndw-terminal is-${background}`} style={{ '--ndw-terminal-height': `${height}px` } as React.CSSProperties}>
        <div className="ndw-terminal-bar" data-no-widget-drag>
          <CustomSelect
            inline
            value={current.id}
            onChange={choose}
            ariaLabel={t('widgets.terminal.machine')}
            options={machines.map(machine => ({ value: machine.id, label: label(machine) }))}
          />
          <span className="ndw-terminal-sr" role="status">{labelOf(state.status)}</span>
          <span className="ndw-terminal-spacer" />
          <AutoScrollSwitch checked={autoScroll} onChange={setAutoScroll} />
          {state.status === 'open' ? (
            <IconButton label={t('widgets.terminal.close')} size="m" onClick={() => panes.current[current.id]?.close()}><Power /></IconButton>
          ) : state.status !== 'connecting' && (
            <IconButton label={t('widgets.terminal.reconnect')} size="m" onClick={() => panes.current[current.id]?.reconnect()}><RotateCcw /></IconButton>
          )}
        </div>
        <div className={`ndw-terminal-body ${hidden ? 'is-covered' : ''}`} inert={hidden}>
          {hidden && <div className="ndw-terminal-cover"><WidgetState title={t('terminal.hidden')} /></div>}
          {opened.map(id => {
            const machine = machines.find(candidate => candidate.id === id);
            if (!machine) return null;
            return (
              <TerminalPane
                key={id}
                ref={handle => { panes.current[id] = handle; }}
                deviceId={id}
                machine={{ name: machine.name, address: machine.ssh.address, username: machine.ssh.username }}
                demo={demo}
                active={id === current.id}
                autoScroll={autoScroll}
                onAutoScrollChange={setAutoScroll}
                focusRequest={focusRequests[id] ?? 0}
                onState={next => report(id, next)}
                onHeld={next => setHeld(all => ((all[id] ?? null) === next ? all : { ...all, [id]: next }))}
              />
            );
          })}
          {state.status === 'open' && held[current.id] && (
            <HeldNotice held={held[current.id]!} onRun={() => panes.current[current.id]?.runHeld()} onWrap={() => panes.current[current.id]?.wrapHeld()}
              onCancel={() => { setHeld(all => ({ ...all, [current.id]: null })); panes.current[current.id]?.focus(); }} />
          )}
          <TerminalNotice state={state} onSettings={openMachineSettings} onRetry={() => panes.current[current.id]?.reconnect()} />
        </div>
      </div>
      {guestSettings?.guest && <GuestAccessDialog integrationId={guestSettings.guest.integrationId} guest={guestSettings.guest.id} name={guestSettings.name} onClose={() => setGuestSettings(null)} />}
    </CalmeWidget>
  );
}
