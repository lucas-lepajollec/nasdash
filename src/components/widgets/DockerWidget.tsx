'use client';

import { demoFetch } from '@/lib/demoTransport';

import React, { useState } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { DockerActionConfig, DockerContainer } from '@/lib/types';
import useSWR, { useSWRConfig } from 'swr';
import { Plus, Pencil, GripVertical, Power, Play, RefreshCw, Layers, Loader2, Square, type LucideIcon } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useI18n } from '@/i18n/I18nProvider';
import { pick, useFitGrid, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { IconGlyph } from '@/components/shared/IconGlyph';
import { CalmeField } from '@/components/shared/CalmeDialog';
import type { WidgetSettings } from '@/lib/pages/types';
import { WidgetHeaderActions } from './WidgetHeaderActions';
import { dockerJsonFetcher, readDockerResponse, dockerActionError } from '@/lib/dockerErrorContract';
import { dockerActionState, mostlyRunning, resolveDockerTarget } from '@/lib/dockerTargets';
import { CalmeWidget } from '@/widgets/calme';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';

const containersUrl = (hostId: string) => `/api/docker/${encodeURIComponent(hostId)}/containers?all=true`;

/** The four symbols offered before the icon window existed, still drawn as they were. */
const LEGACY_ICONS: Record<string, LucideIcon> = { Power, Play, RefreshCw, Layers };

/** An action's icon: a former symbol name, or what the icon window gives (emoji, symbol, logo). */
export function DockerActionIcon({ icon, size = 14 }: { icon?: string; size?: number }) {
  const Legacy = icon ? LEGACY_ICONS[icon] : Play;
  if (Legacy) return <Legacy size={size} />;
  return <IconGlyph icon={icon!} size={size + 2} />;
}

export type DockerActionsDisplay = 'list' | 'buttons' | 'icons';
export const DOCKER_ACTION_DISPLAYS: readonly DockerActionsDisplay[] = ['list', 'buttons', 'icons'];

type ActionState = { running: number; total: number } | null;

/** The containers of every host the actions act on, read again by itself while the page is shown. */
function useActionStates(actions: readonly DockerActionConfig[], enabled: boolean) {
  const hostIds = [...new Set(actions.flatMap(action => action.targets.map(target => target.hostId)))].sort();
  const { data, mutate } = useSWR(enabled && hostIds.length > 0 ? ['docker-actions', ...hostIds] : null, async () => {
    const lists = await Promise.allSettled(hostIds.map(hostId => dockerJsonFetcher(containersUrl(hostId)) as Promise<DockerContainer[]>));
    return Object.fromEntries(lists.map((list, index) => [hostIds[index], list.status === 'fulfilled' ? list.value : undefined]));
  }, { refreshInterval: 10_000 });
  const stateOf = (action: DockerActionConfig): ActionState => (data ? dockerActionState(action, data) : null);
  return { stateOf, refresh: mutate };
}

function SortableActionItem({ action, display, state, editMode, onEdit, onExecute, isLoading }: { action: DockerActionConfig; display: DockerActionsDisplay; state: ActionState; editMode: boolean; onEdit: () => void; onExecute: () => void; isLoading: boolean }) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: action.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1 };
  const name = t(action.name);
  const list = display === 'list';
  // Nothing left to do: they all run already, or none does.
  const done = !!state && (action.actionType === 'start' ? state.running === state.total : action.actionType === 'stop' && state.running === 0);
  const run = () => { if (!editMode && !isLoading && !(list && done)) onExecute(); };
  const stateText = !state
    ? (action.targets.length === 1 ? t('docker.calme.target') : t('docker.calme.targets', { count: action.targets.length }))
    : state.total === 1 ? t(state.running ? 'docker.calme.running' : 'docker.calme.stopped') : t('docker.calme.runningOf', { running: state.running, total: state.total });
  const dot = state && <StatusDot state={state.running === state.total ? 'ok' : state.running ? 'warn' : 'off'} />;

  // A tile with its state and its control, a button, or an icon over its name.
  return (
    <div
      ref={setNodeRef}
      style={{ ...style, opacity: isDragging ? 0.5 : 1 }}
      className={`ndc-action ndc-action--${display} ${editMode ? 'ndc-action--editing' : ''} ${list && done ? 'is-done' : ''}`}
      title={list ? undefined : [name, stateText].join(' · ')}
      aria-busy={isLoading || undefined}
      onClick={run}
      // Buttons and icons keep their look while editing: the whole action is the handle.
      {...(list ? {} : editMode ? { ...attributes, ...listeners } : {
        role: 'button', tabIndex: 0,
        onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); run(); } },
      })}
    >
      {editMode && list ? (
        <span {...attributes} {...listeners} className="ndc-action-icon ndc-action-grip"><GripVertical size={16} /></span>
      ) : (
        <span className="ndc-action-icon">
          {isLoading && !list ? <Loader2 size={display === 'icons' ? 20 : 14} className="nd-spin" /> : <DockerActionIcon icon={action.icon} size={display === 'icons' ? 20 : list ? 18 : 14} />}
          {display === 'icons' && dot}
        </span>
      )}
      <span className="ndc-action-text">
        <span className="ndc-action-name" title={list ? name : undefined}>{name}</span>
        {list && <span className="ndc-action-sub">{dot}{stateText}</span>}
      </span>
      {display === 'buttons' && !editMode && dot}
      {editMode ? (
        <IconButton label={t('Modifier')} onClick={event => { event.stopPropagation(); onEdit(); }}><Pencil /></IconButton>
      ) : list && (
        // The tile is one large target for the mouse; the control is the one the keyboard and screen readers use.
        <span className="ndc-action-control" onClick={event => event.stopPropagation()}>
          {action.actionType === 'switch' && state
            ? <Switch label={name} checked={mostlyRunning(state)} busy={isLoading} onChange={run} />
            : <IconButton label={name} title={t(action.actionType === 'stop' ? 'Arrêter' : action.actionType === 'start' ? 'Démarrer' : 'docker.calme.switch')} variant="soft" size="m" busy={isLoading} disabled={done} onClick={run}>
                {action.actionType === 'stop' ? <Square /> : action.actionType === 'start' ? <Play /> : <Power />}
              </IconButton>}
        </span>
      )}
    </div>
  );
}

export default function DockerWidget({ editMode, isVisible = true, settings = {}, onUpdateSettings }: { editMode?: boolean; isVisible?: boolean; settings?: WidgetSettings; onUpdateSettings?: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const fit = useFitGrid<HTMLDivElement>();
  const { config, user, setDockerActionModal, reorderDockerActions } = useConfig();
  const [loadingActions, setLoadingActions] = useState<Record<string, boolean>>({});

  const [actionResults, setActionResults] = useState<Record<string, string>>({});
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const { mutate } = useSWRConfig();
  const { stateOf, refresh } = useActionStates(config?.dockerActions ?? [], isVisible);

  if (!config) return null;

  const display = pick(settings.display, DOCKER_ACTION_DISPLAYS, 'list');
  const actions = config.dockerActions || [];

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = actions.findIndex((a) => a.id === active.id);
      const newIndex = actions.findIndex((a) => a.id === over.id);
      const newActions = [...actions];
      const [moved] = newActions.splice(oldIndex, 1);
      newActions.splice(newIndex, 0, moved);
      reorderDockerActions(newActions);
    }
  };

  const executeAction = async (action: DockerActionConfig) => {
    setLoadingActions(prev => ({ ...prev, [action.id]: true }));
    setActionResults(prev => ({ ...prev, [action.id]: '' }));
    try {
      const containerStates: { hostId: string, containerId: string, running: boolean, name: string }[] = [];
      
      // 1. Group targets by hostId to fetch container lists only once per host
      const uniqueHostIds = Array.from(new Set(action.targets.map(t => t.hostId)));
      const hostContainersMap: Record<string, DockerContainer[]> = {};

      await Promise.all(uniqueHostIds.map(async hostId => {
        hostContainersMap[hostId] = await dockerJsonFetcher(containersUrl(hostId));
      }));
      // Validate every configured target before sending any operation.
      for (const target of action.targets) {
        const container = resolveDockerTarget(hostContainersMap[target.hostId], target.containerName);
        containerStates.push({ hostId: target.hostId, containerId: container.fullId || container.id, running: container.state === 'running', name: target.containerName });
      }
      if (!containerStates.length) throw new Error('docker.failure.missing_target');

      let targetOperation: 'start' | 'stop' = 'start';
      if (action.actionType === 'start') targetOperation = 'start';
      else if (action.actionType === 'stop') targetOperation = 'stop';
      else if (action.actionType === 'switch') {
        targetOperation = mostlyRunning({ running: containerStates.filter(c => c.running).length, total: containerStates.length }) ? 'stop' : 'start';
      }

      const results: string[] = [];
      let quiet = true;
      for (const container of containerStates) {
        const label = container.name;
        if (targetOperation === 'start' && container.running || targetOperation === 'stop' && !container.running) {
          results.push(`${label}: ${t('docker.action.unchanged')}`); continue;
        }
        try {
          await readDockerResponse(await demoFetch(`/api/docker/${encodeURIComponent(container.hostId)}/containers/${encodeURIComponent(container.containerId)}?action=${targetOperation}`, { method: 'POST', credentials: 'include' }));
          results.push(`${label}: ${t('docker.action.success')}`);
        } catch (error) { quiet = false; results.push(`${label}: ${dockerActionError(error, t)}`); }
      }
      // Docker needs a moment to say so; then this widget and the lists beside it show the new state.
      await new Promise(resolve => setTimeout(resolve, 500));
      await Promise.all([refresh(), ...uniqueHostIds.map(hostId => mutate(containersUrl(hostId)))]);
      // Done: the state says it. Otherwise, what happened to each container.
      if (!quiet) setActionResults(prev => ({ ...prev, [action.id]: results.join(' · ') }));
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith('docker.failure.') ? t(error.message) : dockerActionError(error, t);
      setActionResults(prev => ({ ...prev, [action.id]: message }));
    } finally {
      setLoadingActions(prev => ({ ...prev, [action.id]: false }));
    }
  };

  const addButton = editMode && (
    <WidgetHeaderActions>
      <IconButton label={t("Ajouter une action")} onClick={() => setDockerActionModal({ open: true })} style={{ marginLeft: 'auto' }}><Plus /></IconButton>
    </WidgetHeaderActions>
  );

  const list = (
    <>
      {actions.length === 0 && (
        <WidgetState title={t("Aucune action rapide configurée.")}>
          {user?.role === 'admin' && <Button size="s" onClick={() => setDockerActionModal({ open: true })}><Plus />{t('Ajouter une action')}</Button>}
        </WidgetState>
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={actions.map(a => a.id)} strategy={rectSortingStrategy}>
          {actions.map((action) => (
            <React.Fragment key={action.id}>
            <SortableActionItem
              action={action}
              display={display}
              state={stateOf(action)}
              editMode={!!editMode}
              onEdit={() => setDockerActionModal({ open: true, action })}
              onExecute={() => executeAction(action)}
              isLoading={!!loadingActions[action.id]}
            />
            {actionResults[action.id] && <p role="status" className="ndc-dialog-hint ndc-action-result">{actionResults[action.id]}</p>}
            </React.Fragment>
          ))}
        </SortableContext>
      </DndContext>
    </>
  );

  return (
    <CalmeWidget title={t("Actions Docker")} editMode={editMode}>
      {addButton}
      {editMode && onUpdateSettings && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.dockeractions.name') })} settings={settings} onSave={onUpdateSettings} shared={{ tab: 'widget-dockeractions', label: t('widgets.dockeractions.manage') }}>
          {(draft, change) => (
            <CalmeField label={t('widgets.display')}>
              <Segmented label={t('widgets.display')} value={pick(draft.display, DOCKER_ACTION_DISPLAYS, 'list')} options={DOCKER_ACTION_DISPLAYS.map(value => ({ value, label: t(`widgets.dockeractions.display.${value}`) }))} onChange={value => change({ display: value })} />
            </CalmeField>
          )}
        </WidgetSettingsButton>
      )}
      <div ref={fit} className={`ndc-actions ndc-actions--${display}`}>{list}</div>
    </CalmeWidget>
  );
}
