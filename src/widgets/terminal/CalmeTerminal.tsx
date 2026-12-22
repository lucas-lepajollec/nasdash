'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Power, RotateCcw } from 'lucide-react';
import type { WidgetSettings } from '@/lib/pages/types';
import type { Device } from '@/lib/types';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import CustomSelect from '@/components/shared/CustomSelect';
import { Emoji } from '@/components/shared/Emoji';
import { CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import { bounded, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import type { LinkState } from '@/components/terminal/link';
import { TerminalPane, type TerminalPaneHandle } from '@/components/terminal/TerminalPane';
import { AutoScrollSwitch, TerminalBackgroundField, terminalBackgroundOf } from '@/components/terminal/TerminalControls';
import { CalmeWidget } from '../calme';

export const TERMINAL_HEIGHT = { min: 200, max: 1200, step: 20, default: 380 } as const;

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
 * machine's settings). A list switches between them; each one keeps its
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
  const { config, setDeviceModal } = useConfig();
  const { openMachines } = useOpenSettings();
  const demo = config?.demoMode === true;
  const machines = (config?.devices ?? []).filter((device): device is Device & { ssh: NonNullable<Device['ssh']> } => !!device.ssh);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setPicked(storedMachine(widgetId)); }, [widgetId]);
  const current = machines.find(machine => machine.id === picked) ?? machines[0];
  // Machines whose terminal was opened here: kept mounted, so their shell stays drawn.
  const [opened, setOpened] = useState<string[]>([]);
  const [states, setStates] = useState<Record<string, LinkState>>({});
  const [focusRequests, setFocusRequests] = useState<Record<string, number>>({});
  const panes = useRef<Record<string, TerminalPaneHandle | null>>({});
  const height = bounded(settings.height, TERMINAL_HEIGHT.min, TERMINAL_HEIGHT.max, TERMINAL_HEIGHT.default);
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
          <CalmeRow label={t('widgets.terminal.height')} stacked>
            <CalmeSlider label={t('widgets.terminal.height')} min={TERMINAL_HEIGHT.min} max={TERMINAL_HEIGHT.max} step={TERMINAL_HEIGHT.step}
              value={bounded(draft.height, TERMINAL_HEIGHT.min, TERMINAL_HEIGHT.max, TERMINAL_HEIGHT.default)}
              onChange={value => change({ height: value })} onCommit={value => change({ height: value === TERMINAL_HEIGHT.default ? null : value })} format={value => `${value} px`} />
          </CalmeRow>
          <TerminalBackgroundField draft={draft} change={change} />
        </>
      )}
    </WidgetSettingsButton>
  );

  if (!current) {
    return (
      <CalmeWidget title={title} editMode={editMode}>
        {settingsButton}
        <div className="ndc-callout ndw-terminal-empty">
          <span className="ndc-callout-title">{t('widgets.terminal.emptyTitle')}</span>
          <span className="ndc-callout-text">{t('widgets.terminal.emptyText')}</span>
          <button type="button" className="nd-btn nd-btn-accent" onClick={openMachines}>{t('widgets.terminal.openMachines')}</button>
        </div>
      </CalmeWidget>
    );
  }

  const statusOf = (id: string): PaneStatus => states[id]?.status ?? (opened.includes(id) ? 'connecting' : 'idle');
  const labelOf = (status: PaneStatus) => status === 'open' ? t('widgets.terminal.status.open')
    : status === 'connecting' ? t('widgets.terminal.status.connecting')
      : status === 'ended' ? t('widgets.terminal.status.ended')
        : status === 'error' ? t('widgets.terminal.status.error')
          : t('widgets.terminal.status.idle');
  const label = (machine: Device) => <MachineLabel icon={machine.icon} name={machine.name} status={statusOf(machine.id)} statusLabel={labelOf(statusOf(machine.id))} />;

  return (
    <CalmeWidget title={title} editMode={editMode} flush>
      {settingsButton}
      <div className={`ndw-terminal is-${background}`} style={{ '--ndw-terminal-height': `${height}px` } as React.CSSProperties}>
        <div className="ndw-terminal-bar" data-no-widget-drag>
          <CustomSelect
            className="ndw-terminal-machine"
            value={current.id}
            onChange={choose}
            ariaLabel={t('widgets.terminal.machine')}
            options={machines.map(machine => ({ value: machine.id, label: label(machine) }))}
          />
          <span className="ndw-terminal-sr" role="status">{labelOf(state.status)}</span>
          <span className="ndw-terminal-spacer" />
          <AutoScrollSwitch checked={autoScroll} onChange={setAutoScroll} />
          {state.status === 'open' ? (
            <button type="button" className="ndw-terminal-action" onClick={() => panes.current[current.id]?.close()} title={t('widgets.terminal.close')} aria-label={t('widgets.terminal.close')}>
              <Power size={16} />
            </button>
          ) : state.status !== 'connecting' && (
            <button type="button" className="ndw-terminal-action" onClick={() => panes.current[current.id]?.reconnect()} title={t('widgets.terminal.reconnect')} aria-label={t('widgets.terminal.reconnect')}>
              <RotateCcw size={16} />
            </button>
          )}
        </div>
        <div className="ndw-terminal-body">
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
              />
            );
          })}
          {(state.status === 'error' || state.status === 'ended') && (
            <div className="ndw-terminal-notice" role={state.status === 'error' ? 'alert' : undefined}>
              {state.status === 'error' ? (
                <>
                  <span className="ndw-terminal-notice-text">{t(state.message, { fingerprint: state.fingerprint ?? '' })}</span>
                  <span className="ndw-terminal-notice-actions">
                    {['hostKeyChanged', 'authFailed', 'notConfigured'].includes(state.code) && (
                      <button type="button" className="nd-btn" onClick={() => setDeviceModal({ open: true, device: current })}>{t('widgets.terminal.machineSettings')}</button>
                    )}
                    <button type="button" className="nd-btn nd-btn-accent" onClick={() => panes.current[current.id]?.reconnect()}>{t('widgets.terminal.retry')}</button>
                  </span>
                </>
              ) : (
                <>
                  <span className="ndw-terminal-notice-text">{t('widgets.terminal.endedText')}</span>
                  <button type="button" className="nd-btn nd-btn-accent" onClick={() => panes.current[current.id]?.reconnect()}>{t('widgets.terminal.newSession')}</button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </CalmeWidget>
  );
}
