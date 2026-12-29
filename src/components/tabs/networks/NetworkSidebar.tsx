import { demoFetch } from '@/lib/demoTransport';
import React, { useState, useEffect, useMemo } from 'react';
import { ShieldAlert, CheckCircle, AlertTriangle, RefreshCw, HelpCircle, Network } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { usePlacedCategories } from '@/hooks/useVisibleCategories';
import { useI18n } from '@/i18n/I18nProvider';
import { WidgetHeaderActions } from '@/components/widgets/WidgetHeaderActions';

import { buildPortInventory, type PortEntry } from './portInventory';
import { SearchField } from '@/components/ui/SearchField';
import { Switch } from '@/components/ui/Checks';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { WidgetSettingsButton } from '@/components/widgets/content/kit';
import type { WidgetSettings } from '@/lib/pages/types';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';

/** Where a port was found, in the interface language: the service category, the Docker host, or both. */
function sourceLabel(item: PortEntry, t: (key: string) => string): string {
  if (item.origins.includes('service')) {
    const label = item.secondary ? t('ports.secondaryAddress') : (item.category ? t(item.category) : 'NasDash');
    return item.origins.includes('docker') ? `${label} · Docker` : label;
  }
  return item.dockerHost ? `Docker · ${item.dockerHost}` : 'Docker';
}

/** The tools under the list of ports, each shown unless switched off. */
const TOOLS = ['checker', 'generator'] as const;

export function NetworkSidebar({ showSensitive = true, editMode = false, settings = {}, onUpdateSettings }: {
  showSensitive?: boolean;
  editMode?: boolean;
  settings?: WidgetSettings;
  onUpdateSettings?: (settings: WidgetSettings) => void;
}) {
  const { t } = useI18n();
  const { config, showSecretSections } = useConfig();
  const [dockerContainers, setDockerContainers] = useState<any[]>([]);
  const [loadingDocker, setLoadingDocker] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Port checker state
  const [checkPortInput, setCheckPortInput] = useState('');
  const [checkIpInput, setCheckIpInput] = useState('');
  
  // Port generator state
  const [genPortInput, setGenPortInput] = useState('');
  const [genIpInput, setGenIpInput] = useState('');

  // Fetch docker containers ports from all hosts in parallel
  const fetchDockerPorts = async () => {
    const hosts = config?.dockerHosts || [];
    if (hosts.length === 0) return;
    setLoadingDocker(true);
    try {
      const promises = hosts.map(async (host) => {
        try {
          const res = await demoFetch(`/api/docker/${host.id}/containers?all=true`);
          if (res.ok) {
            const data = await res.json();
            return (data || []).map((container: any) => ({
              ...container,
              hostName: host.name,
              hostUrl: host.url
            }));
          }
        } catch (err) {
          console.error(`Failed to fetch docker containers for host ${host.name}:`, err);
        }
        return [];
      });

      const results = await Promise.all(promises);
      const flattened = results.flat();
      setDockerContainers(flattened);
    } catch (e) {
      console.error('Failed to load docker ports:', e);
    } finally {
      setLoadingDocker(false);
    }
  };

  const dockerHostsSerialized = JSON.stringify(config?.dockerHosts || []);
  useEffect(() => {
    if (config?.dockerHosts) {
      fetchDockerPorts();
    }
  }, [dockerHostsSerialized]);

  const categories = usePlacedCategories();
  // Aggregate all ports from NasDash services config and Docker containers
  const activePorts = useMemo((): PortEntry[] => {
    return buildPortInventory({
      categories,
      containers: dockerContainers,
      showSecretSections,
    });
  }, [categories, dockerContainers, showSecretSections]);

  // Filtered active ports
  const filteredPorts = useMemo(() => {
    return activePorts.filter(item => {
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.port.toString().includes(q) ||
        item.serviceName.toLowerCase().includes(q) ||
        item.ip.toLowerCase().includes(q) ||
        sourceLabel(item, t).toLowerCase().includes(q)
      );
    });
  }, [activePorts, searchQuery]);

  // Port Checker computation
  const checkResult = useMemo(() => {
    const portToCheck = parseInt(checkPortInput, 10);
    if (isNaN(portToCheck)) return null;

    const targetIp = checkIpInput.trim().toLowerCase();
    
    // Find collisions
    const collisions = activePorts.filter(item => {
      const matchPort = item.port === portToCheck;
      if (!matchPort) return false;
      if (!targetIp) return true; // check globally if no target IP
      return (
        item.ip.toLowerCase() === targetIp ||
        targetIp === '0.0.0.0' ||
        item.ip === '0.0.0.0'
      );
    });

    return {
      available: collisions.length === 0,
      collisions
    };
  }, [activePorts, checkPortInput, checkIpInput]);

  // Port Generator suggestions
  const suggestions = useMemo(() => {
    const basePort = parseInt(genPortInput, 10);
    if (isNaN(basePort) || basePort <= 0 || basePort > 65535) return [];

    const targetIp = genIpInput.trim().toLowerCase();
    const list: number[] = [];
    let candidate = basePort;

    while (list.length < 3 && candidate <= 65535) {
      const taken = activePorts.some(item => {
        if (item.port !== candidate) return false;
        if (!targetIp) return true;
        return (
          item.ip.toLowerCase() === targetIp ||
          targetIp === '0.0.0.0' ||
          item.ip === '0.0.0.0'
        );
      });

      if (!taken) {
        list.push(candidate);
      }
      candidate++;
    }

    return list;
  }, [activePorts, genPortInput, genIpInput]);


  const checker = settings.checker !== false;
  const generator = settings.generator !== false;

  return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {editMode && onUpdateSettings && (
          <WidgetSettingsButton title={t('widgets.settingsOf', { name: t('widget.networkTools.name') })} settings={settings} onSave={onUpdateSettings} width={420}>
            {(draft, change) => TOOLS.map(tool => (
              <CalmeRow key={tool} label={t(`ports.settings.${tool}`)}>
                <Switch label={t(`ports.settings.${tool}`)} checked={draft[tool] !== false} onChange={on => change({ [tool]: on ? null : false })} />
              </CalmeRow>
            ))}
          </WidgetSettingsButton>
        )}
        {/* 1. PORTS ASSIGNMENTS */}
        <div className="nd-sidebar-card">
          <div className="nd-section-title" style={{ marginBottom: 10 }}>
            <Network size={12} style={{ color: 'var(--nd-accent)' }} />
            <span>{t("Ports du Réseau")}</span>
            {/* In edit mode this joins the widget's controls, on this same line. */}
            <span style={{ marginLeft: 'auto', display: 'inline-flex' }}>
              <WidgetHeaderActions>
                <IconButton
                  label={t("Rafraîchir")}
                  busy={loadingDocker}
                  onClick={fetchDockerPorts}
                ><RefreshCw /></IconButton>
              </WidgetHeaderActions>
            </span>
          </div>
  
          {/* Search */}
          <SearchField size="s" className="nd-ports-search" value={searchQuery} onChange={setSearchQuery} label={t("Rechercher port, IP, nom...")} />
  
          {/* Ports list container */}
          <div className="nd-ports-list">
            {filteredPorts.length === 0 ? (
              loadingDocker ? <WidgetLoading /> : <WidgetState title={searchQuery ? t("Aucun port correspondant") : t("Aucun port actif détecté")} />
            ) : (
              filteredPorts.map((item, i) => (
                <React.Fragment key={i}>
                {/* Stopped containers come last, under their own heading. */}
                {item.stopped && !filteredPorts[i - 1]?.stopped && <div className="nd-port-group">{t('ports.stopped')}</div>}
                <div className={`nd-port-row ${item.stopped ? 'nd-port-row--stopped' : ''}`}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="nd-port-tag">
                        {!showSensitive ? '•••' : item.port}
                      </span>
                      <span style={{ font: 'var(--nd-type-body)', color: 'var(--nd-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.serviceName}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4, font: 'var(--nd-type-detail)', color: 'var(--nd-text-dimmed)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <span style={{ font: 'var(--nd-type-code-small)' }}>{!showSensitive ? '•••' : item.ip}</span>
                      <span style={{ opacity: 0.3 }}>•</span>
                      <span>{sourceLabel(item, t)}</span>
                    </div>
                  </div>
                  <span className={`nd-port-protocol ${item.stopped ? 'nd-port-protocol--exited' : ''}`}>
                    {item.type}
                  </span>
                </div>
                </React.Fragment>
              ))
            )}
          </div>
        </div>
  
        {/* 2. PORT AVAILABILITY CHECKER */}
        {checker && <div className="nd-sidebar-card">
          <div className="nd-section-title" style={{ marginBottom: 8 }}>
            <ShieldAlert size={12} style={{ color: 'var(--nd-orange)' }} />
            <span>{t("Vérificateur de Disponibilité")}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input
            className="nd-input"
            type="number"
            min="1"
            max="65535"
            placeholder={t("Port (ex: 8080)")}
            value={checkPortInput}
            onChange={e => setCheckPortInput(e.target.value)}
            style={{ flex: 1, font: 'var(--nd-type-body)', height: 32 }}
          />
          <input
            className="nd-input"
            placeholder={t("IP (opt. ex: 192.168.1.50)")}
            value={checkIpInput}
            onChange={e => setCheckIpInput(e.target.value)}
            style={{ flex: 1.2, font: 'var(--nd-type-body)', height: 32 }}
          />
        </div>

        {/* Checker Results */}
        {checkResult && (
          <div 
            className={`ndc-check ${checkResult.available ? 'ndc-check--free' : 'ndc-check--busy'}`}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, font: 'var(--nd-type-body-strong)' }}>
              {checkResult.available ? <CheckCircle size={12} /> : <AlertTriangle size={12} />}
              <span>
                {checkResult.available ? t("Port disponible !") : t("Port déjà utilisé")}
              </span>
            </div>
            {!checkResult.available && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4, color: 'var(--nd-text)', font: 'var(--nd-type-detail)' }}>
                {checkResult.collisions.map((item, idx) => (
                  <div key={idx} style={{ opacity: 0.85 }}>
                    {t("Occupé par")} <strong style={{ color: 'var(--nd-accent)' }}>{item.serviceName}</strong> {t("sur")} <code>{!showSensitive ? '•••' : item.ip}</code> ({sourceLabel(item, t)})
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>}

      {/* 3. PORT GENERATOR */}
      {generator && <div className="nd-sidebar-card">
        <div className="nd-section-title" style={{ marginBottom: 8 }}>
          <HelpCircle size={12} style={{ color: 'var(--nd-purple)' }} />
          <span>{t("Générateur de Port Libre")}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <input
            className="nd-input"
            type="number"
            min="1"
            max="65535"
            placeholder={t("Port de départ")}
            value={genPortInput}
            onChange={e => setGenPortInput(e.target.value)}
            style={{ flex: 1, font: 'var(--nd-type-body)', height: 32 }}
          />
          <input
            className="nd-input"
            placeholder={t("IP cible (opt.)")}
            value={genIpInput}
            onChange={e => setGenIpInput(e.target.value)}
            style={{ flex: 1.2, font: 'var(--nd-type-body)', height: 32 }}
          />
        </div>

        {/* Suggestion list */}
        {suggestions.length > 0 && (
          <div>
            <div className="nd-type-label" style={{ marginBottom: 4 }}>
              {t("Suggestions de ports libres :")}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              {/* A suggestion goes to the checker; without it, it is only read. */}
              {suggestions.map((p, i) => !checker ? <span key={i} className="nd-port-pill">{p}</span> : (
                <Button
                  size="s"
                  className="ndc-suggestion"
                  key={i}
                  onClick={() => {
                    setCheckPortInput(String(p));
                    if (genIpInput) setCheckIpInput(genIpInput);
                  }}
                >{p}</Button>
              ))}
            </div>
          </div>
        )}
      </div>}

    </div>
  );
}
