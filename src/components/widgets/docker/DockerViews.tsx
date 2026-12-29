'use client';

import { demoFetch } from '@/lib/demoTransport';

import { useMemo, useState } from 'react';
import React from 'react';
import { createPortal } from 'react-dom';
import { imageResourceRows, volumeResourceRows } from '@/lib/dockerResourceList';
import { DockerResourceBrowser } from './DockerResourceBrowser';
import { useConfig } from '@/hooks/useConfig';
import { Play, Square, RotateCcw, Trash2 } from 'lucide-react';
import { IconPickButton } from '@/components/ui/IconPickButton';
import EmojiPickerModal from '../../modals/EmojiPickerModal';
import useSWR from 'swr';
import { Button, IconButton } from '@/components/ui/Button';
import { Emoji } from '../../shared/Emoji';
import { dockerJsonFetcher, getDockerErrorPresentation, readDockerResponse, dockerActionError, DockerRequestError } from '@/lib/dockerErrorContract';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import type { DockerHost } from '@/lib/types';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { LogsHead, LogView, logLookOf, showsLogs, type LogLook } from '@/components/terminal/LogView';
import { plainText, toneOf, type LogLine } from '@/components/terminal/logText';
import { shows } from '@/components/widgets/content/ShowSwitches';
import type { WidgetSettings } from '@/lib/pages/types';
import { CheckRow, Switch } from '@/components/ui/Checks';
import type { DockerEnvironment } from '@/lib/dockerEnvironments';
import { Segmented } from '@/components/ui/Choices';
import { Figure, Figures } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';

const fetcher = dockerJsonFetcher;

/**
 * Views shared by the Docker widgets (formerly the fixed Docker page).
 * Behaviour and markup are unchanged; only their placement became modular.
 */

export function DockerErrorNotice({ error, compact = false }: { error: unknown; compact?: boolean }) {
  const { t } = useI18n();
  const presentation = getDockerErrorPresentation(error);
  return (
    <div className={compact ? undefined : 'nd-docker-detail'}><WidgetState error title={t(presentation.title)} text={t(presentation.hint)} /></div>
  );
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function formatUptime(dateStr: string, t: (key: string, variables?: Record<string, string | number>) => string): string {
  const started = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - started.getTime();
  const days = Math.floor(diffMs / 86400000);
  const hours = Math.floor((diffMs % 86400000) / 3600000);
  const mins = Math.floor((diffMs % 3600000) / 60000);
  if (days > 0) return t('duration.daysHours', { days, hours });
  if (hours > 0) return t('duration.hoursMinutes', { hours, minutes: mins });
  return t('duration.minutes', { minutes: mins });
}

export function formatTimestamp(ts: number, locale: string): string {
  return new Date(ts * 1000).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function condensePorts(ports: any[]): Array<{ hostDisplay: string; containerDisplay: string }> {
  if (!ports || ports.length === 0) return [];

  const parsed = ports.map(p => {
    let hostPort: number | null = null;
    let hostIp = '';

    if (p.hostBindings && p.hostBindings.length > 0) {
      const binding = p.hostBindings[0];
      const parts = binding.split(':');
      if (parts.length > 1) {
        hostIp = parts.slice(0, -1).join(':');
        const parsedPort = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(parsedPort)) hostPort = parsedPort;
      } else {
        const parsedPort = parseInt(binding, 10);
        if (!isNaN(parsedPort)) hostPort = parsedPort;
      }
    }

    const containerPort = typeof p.containerPort === 'number' ? p.containerPort : parseInt(p.containerPort, 10);
    const validContainerPort = !isNaN(containerPort) ? containerPort : 0;

    return {
      raw: p,
      hostPort,
      hostIp,
      containerPort: validContainerPort,
      type: p.type || 'tcp'
    };
  });

  parsed.sort((a, b) => {
    if (a.hostPort !== null && b.hostPort !== null) {
      if (a.hostPort !== b.hostPort) return a.hostPort - b.hostPort;
    } else if (a.hostPort !== null) {
      return -1;
    } else if (b.hostPort !== null) {
      return 1;
    }
    return a.containerPort - b.containerPort;
  });

  const groups: Array<typeof parsed> = [];
  parsed.forEach(p => {
    if (groups.length === 0) {
      groups.push([p]);
      return;
    }

    const currentGroup = groups[groups.length - 1];
    const last = currentGroup[currentGroup.length - 1];

    const isHostSequential = (p.hostPort !== null && last.hostPort !== null && p.hostPort === last.hostPort + 1 && p.hostIp === last.hostIp);
    const isHostBothNull = (p.hostPort === null && last.hostPort === null);

    const isContainerSequential = (p.containerPort === last.containerPort + 1);
    const isSameType = (p.type === last.type);

    if ((isHostSequential || isHostBothNull) && isContainerSequential && isSameType) {
      currentGroup.push(p);
    } else {
      groups.push([p]);
    }
  });

  return groups.map(group => {
    const first = group[0];
    const last = group[group.length - 1];

    let hostDisplay = '—';
    if (first.hostPort !== null) {
      const ipPrefix = first.hostIp ? `${first.hostIp}:` : '';
      if (first.hostPort === last.hostPort || last.hostPort === null) {
        hostDisplay = `${ipPrefix}${first.hostPort}`;
      } else {
        hostDisplay = `${ipPrefix}${first.hostPort}-${last.hostPort}`;
      }
    }

    let containerDisplay = '';
    if (first.containerPort === last.containerPort) {
      containerDisplay = `${first.containerPort}/${first.type}`;
    } else {
      containerDisplay = `${first.containerPort}-${last.containerPort}/${first.type}`;
    }

    return {
      hostDisplay,
      containerDisplay
    };
  });
}

// ======================== DOCKER HOST FORM MODAL ========================
/** What the form sends: an HTTP(S) address (direct or socket proxy) or a mounted Unix socket. */
export type DockerHostDraft =
  | { name: string; icon: string; type: 'tcp'; url: string; allowSelfSigned?: boolean }
  | { name: string; icon: string; type: 'socket'; socketPath: string }
  | { name: string; icon: string; type: 'portainer' | 'dockhand'; url: string; target: string; token: string; allowSelfSigned?: boolean };

type DockerConnection = DockerHostDraft['type'];

/** Address and port of a direct host's URL, for the edit form (`http://nas:2375` → `nas`, `2375`). */
function splitHostUrl(url: string): { host: string; port: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.protocol === 'https:' ? `https://${parsed.hostname}` : parsed.hostname, port: parsed.port || (parsed.protocol === 'https:' ? '443' : '2375') };
  } catch {
    return { host: url, port: '2375' };
  }
}

export function DockerHostFormModal({ onClose, onSave, initialConnection = 'tcp', host: editing }: {
  onClose: () => void;
  /** One host, or every one chosen on a Portainer or Dockhand server. */
  onSave: (hosts: DockerHostDraft[]) => Promise<void>;
  /** Kind of connection selected when the form opens (from the Integrations page tiles). */
  initialConnection?: DockerHostDraft['type'];
  /** Host being edited; its API key is never shown and is kept when left empty. */
  host?: DockerHost;
}) {
  const { t } = useI18n();
  const { hidden } = useHidden();
  const { config } = useConfig();
  const demoMode = config?.demoMode === true;
  const direct = editing?.type === 'tcp' || (editing && !editing.type) ? splitHostUrl(editing.url) : null;
  const [name, setName] = useState(editing?.name ?? '');
  const [icon, setIcon] = useState(editing?.icon || '🐳');
  const [host, setHost] = useState(direct?.host ?? '');
  const [port, setPort] = useState(direct?.port ?? '2375');
  const [connection, setConnection] = useState<DockerConnection>(editing?.type ?? initialConnection);
  const [serverUrl, setServerUrl] = useState(editing?.type === 'portainer' || editing?.type === 'dockhand' ? editing.url : '');
  const [environment, setEnvironment] = useState(editing?.target ?? '1');
  // A new Portainer or Dockhand: its hosts are looked for, all chosen at first; one is typed by hand only when the server does not tell.
  const [found, setFound] = useState<DockerEnvironment[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [byHand, setByHand] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const relay = connection === 'portainer' || connection === 'dockhand';
  // Editing a relay host of the same kind: an empty key keeps the saved one.
  const keepsKey = !!editing && editing.type === connection && relay && !!editing.token;
  const [socketPath, setSocketPath] = useState(editing?.socketPath || '/var/run/docker.sock');
  const [allowSelfSigned, setAllowSelfSigned] = useState(editing?.allowSelfSigned === true);
  const isHttps = (relay ? serverUrl : host).trim().startsWith('https://');
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const dialogRef = useDialogAccessibility(onClose);
  const relayUrl = serverUrl.trim() && (/^https?:\/\//.test(serverUrl.trim()) ? serverUrl.trim() : `http://${serverUrl.trim()}`).replace(/\/$/, '');
  const looking = relay && !editing && !byHand;
  const added = new Set((config?.dockerHosts ?? []).filter(item => item.type === connection && item.url.replace(/\/$/, '') === relayUrl).map(item => item.target));
  /** Another server, or another key: what was found is not theirs. */
  const forget = () => { setFound(null); setSaveError(''); };
  const selfSignedToo = isHttps && allowSelfSigned ? { allowSelfSigned: true } : {};
  const look = async () => {
    setIsSaving(true); setSaveError(''); setByHand(false);
    try {
      const { environments } = await readDockerResponse(await demoFetch('/api/docker/environments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ connection, url: relayUrl, token: apiKey, ...selfSignedToo }) })) as { environments: DockerEnvironment[] };
      setFound(environments);
      setPicked(environments.filter(item => !added.has(item.id)).map(item => item.id));
    } catch (error) {
      setSaveError(t(error instanceof DockerRequestError ? error.hint : 'docker.failure.invalid_response'));
      // Its key does not let it tell its hosts: one can still be named.
      if (error instanceof DockerRequestError && error.hint === 'docker.environments.notTold') setByHand(true);
    } finally { setIsSaving(false); }
  };
  const addFound = async () => {
    setIsSaving(true); setSaveError('');
    try { await onSave((found ?? []).filter(item => picked.includes(item.id)).map(item => ({ name: item.name, icon, type: connection as 'portainer' | 'dockhand', url: relayUrl, target: item.id, token: apiKey, ...selfSignedToo }))); }
    catch { setSaveError(t('docker.failure.save_host')); }
    finally { setIsSaving(false); }
  };

  const submit = async () => {
              if (looking) return found ? addFound() : look();
              if (!name) return;
              if (relay) {
                if (!serverUrl.trim() || !environment.trim() || (!apiKey && !keepsKey)) return;
                setIsSaving(true);
                setSaveError('');
                try {
                  await onSave([{ name: name.trim(), icon, type: connection, url: relayUrl, target: environment.trim(), token: apiKey, ...selfSignedToo }]);
                } catch (error) {
                  setSaveError(error instanceof Error && /socket/i.test(error.message) ? t('docker.failure.invalid_socket') : t('docker.failure.save_host'));
                } finally {
                  setIsSaving(false);
                }
                return;
              }
              if (connection === 'socket') {
                setIsSaving(true);
                setSaveError('');
                try {
                  await onSave([{ name: name.trim(), icon, type: 'socket', socketPath: socketPath.trim() }]);
                } catch (error) {
                  setSaveError(error instanceof Error && /socket/i.test(error.message) ? t('docker.failure.invalid_socket') : t('docker.failure.save_host'));
                } finally {
                  setIsSaving(false);
                }
                return;
              }
              if (!host) return;
              const portNumber = Number(port || '2375');
              if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65_535) {
                setSaveError(t('docker.invalidPort'));
                return;
              }
              setIsSaving(true);
              setSaveError('');
              try {
                // "https://nas" keeps HTTPS; a bare name or IP means HTTP (socket proxy, TCP).
                const scheme = isHttps ? 'https' : 'http';
                const address = host.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
                await onSave([{ name: name.trim(), icon, type: 'tcp', url: `${scheme}://${address}:${portNumber}`, ...selfSignedToo }]);
              } catch (error) {
                setSaveError(error instanceof Error && /socket/i.test(error.message) ? t('docker.failure.invalid_socket') : t('docker.failure.save_host'));
              } finally {
                setIsSaving(false);
              }
  };
  const selfSigned = isHttps && (
    <CalmeRow label={t('integrations.allowSelfSigned')} info={t('integrations.allowSelfSignedHint')}>
      <Switch label={t('integrations.allowSelfSigned')} checked={allowSelfSigned} onChange={setAllowSelfSigned} />
    </CalmeRow>
  );
  const connectionHint = relay
    ? t(looking ? (connection === 'portainer' ? 'docker.portainerKeyHint' : 'docker.dockhandKeyHint') : connection === 'portainer' ? 'docker.portainerHint' : 'docker.dockhandHint')
    : connection === 'socket' ? t('docker.socketHint', { proxy: 'docker-socket-proxy' }) : t('docker.proxyHint', { proxy: 'docker-socket-proxy' });

  return (
    <div className="nd-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <CalmeDialog
        dialogRef={dialogRef}
        label={t(editing ? 'docker.hosts.editTitle' : 'Ajouter un hôte Docker')}
        title={t(editing ? 'docker.hosts.editTitle' : 'Ajouter un hôte Docker')}
        subtitle={demoMode ? t('docker.hostDemoHint', { example: 'docker-demo.invalid' }) : undefined}
        width={480}
        onClose={onClose}
        danger={relay && !editing && byHand ? <Button disabled={isSaving || !relayUrl || !apiKey} onClick={() => { void look(); }}>{t('docker.environments.again')}</Button> : undefined}
        footer={<>
          <Button onClick={onClose} disabled={isSaving}>{t("Annuler")}</Button>
          <Button variant="primary" busy={isSaving} disabled={looking ? (found ? !picked.length : !relayUrl || !apiKey) : !name} onClick={() => { void submit(); }}>{looking ? (found ? t('docker.environments.add', { count: picked.length }) : t('docker.environments.look')) : t(editing ? 'Enregistrer' : 'Ajouter')}</Button>
        </>}
      >
        {/* Hosts found on a server come with their own names. */}
        {!looking && <div className="ndc-field-inline">
          <IconPickButton label={t("Choisir l’icône de l’hôte Docker")} onClick={() => setIsPickerOpen(true)}><Emoji emoji={icon} /></IconPickButton>
          <CalmeField label={t("Nom de l&apos;hôte")} htmlFor="docker-host-name">
            <input id="docker-host-name" className="nd-input" value={name} onChange={e => setName(e.target.value)} placeholder={t("Mon NAS")} />
          </CalmeField>
        </div>}
        {!demoMode && (
          <CalmeField label={t('docker.connection')} info={connectionHint}>
            <Segmented
              label={t('docker.connection')}
              value={connection}
              onChange={value => { setConnection(value); setByHand(false); forget(); }}
              options={[
                { value: 'tcp', label: t('docker.calme.address') },
                { value: 'socket', label: t('docker.calme.socket') },
                { value: 'portainer', label: t('docker.connection.portainer') },
                { value: 'dockhand', label: t('docker.connection.dockhand') },
              ]}
            />
          </CalmeField>
        )}
        {relay ? (
          <>
            <CalmeField label={t('docker.serverUrl')} htmlFor="docker-serverUrl">
              <input id="docker-serverUrl" aria-label={t('docker.serverUrl')} className="nd-input" value={serverUrl} onChange={e => { setServerUrl(e.target.value); forget(); }} placeholder={connection === 'portainer' ? 'https://portainer.lan:9443' : 'http://dockhand.lan:3000'} />
            </CalmeField>
            <div className={looking ? undefined : 'ndc-field-grid'}>
              {!looking && <CalmeField label={t('docker.environmentId')} htmlFor="docker-environment">
                <input id="docker-environment" aria-label={t('docker.environmentId')} className="nd-input" value={environment} onChange={e => setEnvironment(e.target.value)} placeholder="1" />
              </CalmeField>}
              <CalmeField label={t('docker.apiKey')} htmlFor="docker-apiKey">
                <input id="docker-apiKey" aria-label={t('docker.apiKey')} className="nd-input" type="password" value={apiKey} onChange={e => { setApiKey(e.target.value); forget(); }} placeholder={keepsKey ? t('docker.hosts.keepKey') : '••••••••'} />
              </CalmeField>
            </div>
            {selfSigned}
            {looking && found && (
              <CalmeField label={t('docker.environments.found')} info={t('docker.environments.foundHint')}>
                {found.length === 0 ? <p className="ndc-dialog-hint">{t('docker.environments.none')}</p> : (
                  <div className="ndc-dlg-list">
                    {found.map(item => added.has(item.id)
                      ? <span key={item.id} className="nd-check-row ndc-dlg-known"><span className="ndc-dlg-name">{item.name}</span><span className="ndc-dlg-note">{t('docker.environments.known')}</span></span>
                      : (
                        <CheckRow key={item.id} checked={picked.includes(item.id)} onChange={() => setPicked(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id])}>
                          <span className="ndc-dlg-name">{item.name}</span>
                        </CheckRow>
                      ))}
                  </div>
                )}
              </CalmeField>
            )}
          </>
        ) : connection === 'socket' ? (
          <CalmeField label={t('docker.socketPath')} htmlFor="docker-socketPath">
            <input id="docker-socketPath" aria-label={t('docker.socketPath')} className="nd-input" value={socketPath} onChange={e => setSocketPath(e.target.value)} placeholder="/var/run/docker.sock" />
          </CalmeField>
        ) : (
          <>
            <div className="ndc-field-grid" style={{ gridTemplateColumns: '1fr 110px' }}>
              <CalmeField label={t("Adresse / Hôte Docker")} info={demoMode ? undefined : connectionHint}>
                <input id="docker-host" type={hidden ? 'password' : 'text'} aria-label={t('Adresse / Hôte Docker')} className="nd-input" value={host} onChange={e => setHost(e.target.value)} placeholder={demoMode ? 'docker-demo.invalid' : t("docker-proxy ou 192.168.0.200")} />
              </CalmeField>
              <CalmeField label={t("Port API Docker")}>
                <input id="docker-port" aria-label={t('Port API Docker')} className="nd-input" value={port} onChange={e => setPort(e.target.value)} placeholder="2375" />
              </CalmeField>
            </div>
            {selfSigned}
          </>
        )}
        {saveError && <p className="ndc-dialog-hint" style={{ color: 'var(--nd-red)' }}>{saveError}</p>}
      </CalmeDialog>
      {isPickerOpen && (
        <EmojiPickerModal
          initialEmoji={icon}
          onSelect={(emoji: string) => {
            setIcon(emoji);
            setIsPickerOpen(false);
          }}
          onClose={() => setIsPickerOpen(false)}
        />
      )}
    </div>
  );
}

// ======================== CONTAINER LOGS ========================
export function ContainerLogs({ hostId, containerId, showSensitive, enabled, look }: { hostId: string; containerId: string; showSensitive: boolean; enabled: boolean; look: LogLook }) {
  const { t } = useI18n();
  const { data, error } = useSWR<{ lines?: string[] }>(
    enabled ? `/api/docker/${hostId}/containers/${containerId}/logs?tail=150` : null,
    fetcher,
    { refreshInterval: 3000 }
  );
  const lines = useMemo(() => (showSensitive ? data?.lines ?? [] : []).map((line, id): LogLine => ({ id, text: plainText(line), tone: toneOf(line) })), [data, showSensitive]);
  if (error) return <div><LogsHead /><DockerErrorNotice error={error} /></div>;
  return <LogView lines={lines} look={look} empty={t(!showSensitive ? 'Logs masqués — désactivez le mode secret pour afficher' : 'Aucun log disponible')} />;
}

// ======================== CONTAINER DETAIL VIEW ========================
export function ContainerDetailView({ hostId, detail, onAction, actionLoading, showSensitive, isVisible, settings }: {
  hostId: string;
  detail: any;
  onAction: (id: string, action: 'start' | 'stop' | 'restart' | 'remove') => void;
  actionLoading: string | null;
  showSensitive: boolean;
  isVisible: boolean;
  /** Which parts are shown, and how the logs are. */
  settings: WidgetSettings;
}) {
  const { t } = useI18n();
  if (!detail) return null;

  const isRunning = detail.state === 'running';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div className="nd-docker-detail">
        <div className="nd-docker-detail-header">
          <div>
            <div className="nd-docker-detail-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className={`nd-status-dot nd-status-dot--${detail.state}`} />
              {detail.name}
            </div>
            <div className="nd-docker-detail-image">{detail.image}</div>
          </div>
          {shows(settings, 'actions') && <div style={{ display: 'flex', gap: 6 }}>
            {isRunning ? (
              <>
                <IconButton label={t("Redémarrer")} size="m" onClick={() => onAction(detail.fullId, 'restart')} disabled={!!actionLoading}><RotateCcw /></IconButton>
                <IconButton label={t("Arrêter")} size="m" tone="danger" onClick={() => onAction(detail.fullId, 'stop')} disabled={!!actionLoading}><Square /></IconButton>
                <IconButton label={t("Supprimer")} size="m" tone="danger" onClick={() => onAction(detail.fullId, 'remove')} disabled={!!actionLoading}><Trash2 /></IconButton>
              </>
            ) : (
              <>
                <IconButton label={t("Démarrer")} size="m" onClick={() => onAction(detail.fullId, 'start')} disabled={!!actionLoading}><Play /></IconButton>
                <IconButton label={t("Supprimer")} size="m" tone="danger" onClick={() => onAction(detail.fullId, 'remove')} disabled={!!actionLoading}><Trash2 /></IconButton>
              </>
            )}
          </div>}
        </div>

        {/* Stats */}
        {detail.stats && isRunning && shows(settings, 'load') && (
          <Figures className="is-tiles nd-docker-stats">
            <Figure value={detail.stats.cpuPercent} unit="%" label="CPU" />
            <Figure value={detail.stats.memPercent} unit="%" label={t('docker.stats.memory', { used: formatBytes(detail.stats.memUsage), limit: formatBytes(detail.stats.memLimit) })} />
            <Figure value={formatBytes(detail.stats.netInput)} label={t("↓ Réseau (IN)")} />
            <Figure value={formatBytes(detail.stats.netOutput)} label={t("↑ Réseau (OUT)")} />
          </Figures>
        )}

        {/* Ports */}
        {detail.ports && detail.ports.length > 0 && shows(settings, 'ports') && (
          <div style={{ marginBottom: 12 }}>
            <div className="nd-docker-detail-label">{t("Ports")}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {condensePorts(detail.ports).map((p: any, i: number) => (
                <span key={i} className="nd-port-pill">
                  {!showSensitive ? '***' : p.hostDisplay} → {!showSensitive ? '***' : p.containerDisplay}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Mounts */}
        {detail.mounts && detail.mounts.length > 0 && shows(settings, 'mounts') && (
          <div style={{ marginBottom: 12 }}>
            <div className="nd-docker-detail-label">{t("Volumes")}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              {detail.mounts.map((m: any, i: number) => (
                <div key={i} style={{ font: 'var(--nd-type-code-small)', color: 'var(--nd-text-dimmed)', display: 'flex', gap: 6 }}>
                  <span style={{ color: 'var(--nd-text-muted)' }}>{!showSensitive ? '***' : m.source?.substring(0, 40)}</span>
                  <span>→</span>
                  <span style={{ color: 'var(--nd-accent)' }}>{!showSensitive ? '***' : m.destination}</span>
                  <span style={{ opacity: 0.5 }}>{m.rw ? 'rw' : 'ro'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Uptime */}
        {isRunning && detail.startedAt && shows(settings, 'uptime') && (
          <div style={{ font: 'var(--nd-type-micro)', color: 'var(--nd-text-dimmed)', marginTop: 4 }}>
            {t("Démarré il y a")} {formatUptime(detail.startedAt, t)}
          </div>
        )}
      </div>

      {detail.statsError && <DockerErrorNotice error={new DockerRequestError(502, detail.statsError)} compact />}
      {/* Logs */}
      {isRunning && showsLogs(settings) && (
        <ContainerLogs hostId={hostId} containerId={detail.fullId} showSensitive={showSensitive} enabled={isVisible} look={logLookOf(settings)} />
      )}
    </div>
  );
}

// ======================== RESOURCE TABS ========================
export function ImagesTab({ images, error, loading, containers, hostId, refreshImages, selectedContainer }: { images: any[]; error?: unknown; loading: boolean; containers: any[]; hostId: string; refreshImages: () => void; selectedContainer?: any }) {
  return <DockerResourceBrowser key={`images-${hostId}`} kind="images" rows={imageResourceRows(images, containers, selectedContainer)} hostId={hostId} loading={loading} errorNotice={error ? <DockerErrorNotice error={error} /> : undefined} refresh={refreshImages} formatSize={formatBytes} />;
}

export function VolumesTab({ volumes, error, loading, containers, hostId, refreshVolumes, selectedContainer }: { volumes: any[]; error?: unknown; loading: boolean; containers: any[]; hostId: string; refreshVolumes: () => void; selectedContainer?: any }) {
  return <DockerResourceBrowser key={`volumes-${hostId}`} kind="volumes" rows={volumeResourceRows(volumes, containers, selectedContainer)} hostId={hostId} loading={loading} errorNotice={error ? <DockerErrorNotice error={error} /> : undefined} refresh={refreshVolumes} formatSize={formatBytes} />;
}

// ======================== MAIN DOCKER TAB ========================
