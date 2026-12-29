'use client';

import { takeBoot } from '@/lib/bootFetch';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { applyDashboardLook } from '@/lib/dashboardLook';
import { DashboardConfig, Category, Service, Device, DockerActionConfig, DockerHost, LocalCalendarEvent, type IntegrationInstance } from '@/lib/types';
import { isCustomCssSafeMode, sanitizeCustomCss } from '@/lib/sanitizeCss';
import { AuthContext } from './AuthProvider';
import { fetchPingBatches } from '@/lib/pingBatches';
import { taskSettings } from '@/lib/tasks';
import type { ThemeDraft } from '@/lib/customThemes';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { activateDemoTransport, demoFetch } from '@/lib/demoTransport';

export interface DashboardContextType {
  config: DashboardConfig | null;
  loading: boolean;
  configError: string | null;
  refresh: () => Promise<void>;
  showSecretSections: boolean;
  setShowSecretSections: React.Dispatch<React.SetStateAction<boolean>>;
  /** Resolves with the created category so a view of it can be placed on a page. */
  addCategory: (title: string, emoji: string, isSecret?: boolean, layout?: Category['layout']) => Promise<Category | null>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  addService: (categoryId: string, service: Omit<Service, 'id'>) => Promise<void>;
  updateService: (id: string, updates: Partial<Service>) => Promise<void>;
  deleteService: (id: string) => Promise<void>;
  saveCategories: (newCategories: Category[]) => Promise<void>;
  addDevice: (device: Omit<Device, 'id'>) => Promise<void>;
  reorderDevices: (newDevices: Device[]) => Promise<void>;
  updateDevice: (id: string, updates: Partial<Device>) => Promise<void>;
  deleteDevice: (id: string) => Promise<void>;
  updateConfig: (updates: DashboardConfigUpdate) => Promise<boolean>;
  /** While a theme is made, the page keeps its colours and takes its wallpaper; null goes back to what is saved. */
  setThemeDraft: (draft: ThemeDraft | null) => void;
  /** Saves one service connection (`config.integrations`); empty or masked secrets are kept. */
  /** Saves a connection and returns it (secrets masked). */
  saveIntegration: (update: IntegrationUpdate) => Promise<IntegrationInstance>;
  deleteIntegration: (id: string) => Promise<void>;
  uploadLogo: (file: File) => Promise<string>;
  
  // Docker Actions
  addDockerAction: (action: Omit<DockerActionConfig, 'id'>) => Promise<void>;
  updateDockerAction: (id: string, updates: Partial<DockerActionConfig>) => Promise<void>;
  deleteDockerAction: (id: string) => Promise<void>;
  reorderDockerActions: (newActions: DockerActionConfig[]) => Promise<void>;
  /** Saves the order of the Docker hosts (shown at once, reloaded if refused). */
  reorderDockerHosts: (newHosts: DockerHost[]) => Promise<void>;

  // Local Events
  addLocalEvent: (event: Omit<LocalCalendarEvent, 'id'>) => Promise<void>;
  updateLocalEvent: (id: string, updates: Partial<LocalCalendarEvent>) => Promise<void>;
  deleteLocalEvent: (id: string) => Promise<void>;
  pingResults: Record<string, { status: string; statusText: string; latency: number; selfSigned?: boolean; proxy?: string }>;
}

export type DashboardConfigUpdate = { type?: string } & Record<string, unknown>;

export interface IntegrationUpdate {
  id?: string;
  type: string;
  name?: string;
  settings?: Record<string, string>;
  secrets?: Record<string, string | null>;
}

export const DashboardContext = createContext<DashboardContextType | undefined>(undefined);

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const [themeDraft, setThemeDraft] = useState<ThemeDraft | null>(null);
  const auth = useContext(AuthContext);
  const fetchWithAuth = auth?.fetchWithAuth || fetch;
  const user = auth?.user || null;
  const authLoading = auth?.authLoading ?? true;

  const [config, setConfig] = useState<DashboardConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);
  const [pingResults, setPingResults] = useState<Record<string, { status: string; statusText: string; latency: number; selfSigned?: boolean; proxy?: string }>>({});
  const [showSecretSections, setShowSecretSections] = useState(false);
  const [activeBgUrl, setActiveBgUrl] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const customCssSafeMode = typeof window === 'undefined' || isCustomCssSafeMode(window.location.search);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('nd-theme-preset');
      if (savedTheme && savedTheme !== 'nasdash') {
        document.body.classList.add(`theme-${savedTheme}`);
        if (document.body.classList.contains('light')) {
          document.body.classList.remove('light');
          localStorage.setItem('nd-theme', 'dark');
        }
      }
      const savedBg = localStorage.getItem('nd-bg-preset');
      if (savedBg) {
        setActiveBgUrl(savedBg);
      }
    }
  }, []);

  useEffect(() => {
    if (user?.role !== 'admin') {
      setShowSecretSections(false);
    }
  }, [user]);

  /** Settings on their way to the server, one after the other, and how many changes were made. */
  const settingsSaves = useRef<Promise<unknown>>(Promise.resolve()), settingsChanges = useRef(0);
  const fetchConfig = useCallback(async (retryCount = 0): Promise<void> => {
    try {
      // What is being saved is on screen already: read before it lands, the settings would undo it for a moment.
      await settingsSaves.current;
      const changes = settingsChanges.current;
      const res = await (takeBoot('/api/config') ?? fetch('/api/config'));
      if (res.status === 401) {
        const isLoginPage = window.location.pathname === '/login';
        if (!isLoginPage) {
          // A full reload prevents stale dashboard state surviving a rejected session.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
        }
        return;
      }

      if (!res.ok) {
        throw new Error(`Failed to fetch config: ${res.status}`);
      }
      let data = await res.json();
      if (activateDemoTransport(data)) {
        const local = await demoFetch('/api/config');
        if (!local.ok) throw new Error('Demo workspace unavailable');
        data = await local.json();
      }
      if (changes !== settingsChanges.current) return fetchConfig(retryCount);
      if (!data.devices) data.devices = [];
      setConfig(data);
      setConfigError(null);
      setLoading(false);
    } catch (err) {
      console.error('Failed to fetch config:', err);
      if (retryCount < 3) {
        setTimeout(() => fetchConfig(retryCount + 1), 500);
      } else {
        setConfigError('errors.configLoad');
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  // Redirection automatique vers /login en mode privé si non authentifié
  useEffect(() => {
    if (loading || authLoading || !config) return;
    
    const securityMode = config.settings?.securityMode || 'public';
    const isLoginPage = window.location.pathname === '/login';
    
    // The demo has nobody but its fictional administrator.
    if ((securityMode === 'private' || config.demoMode) && !user && !isLoginPage) {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(config.demoMode ? inSameLanguage('/login') : `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }
  }, [config, user, loading, authLoading]);

  // Appearance: the same for the dashboard and for what comes before it.
  useEffect(() => {
    if (config) setActiveBgUrl(applyDashboardLook(config.settings ?? {}, isMobile, themeDraft));
  }, [config, isMobile, themeDraft]);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Addresses to ping, as a stable key: saving an unrelated setting (theme,
  // blur…) no longer restarts every ping.
  const securityMode = config?.settings?.securityMode || 'public';
  const pingKey = React.useMemo(() => {
    const urls = new Set<string>();
    config?.categories?.forEach(cat => cat.services?.forEach(svc => {
      if (svc.localUrl) urls.add(svc.localUrl);
      if (svc.secondaryUrl) urls.add(svc.secondaryUrl);
      else if (svc.tailscaleUrl) urls.add(svc.tailscaleUrl);
      if (svc.proxyUrl) urls.add(svc.proxyUrl);
    }));
    return Array.from(urls).join('\n');
  }, [config?.categories]);

  // Grouped ping of every service at the rhythm of Settings → Tasks (30 s by
  // default; saves browser sockets), paused while the tab is in the background.
  const pingEveryMs = taskSettings(config).pingSeconds * 1000;
  useEffect(() => {
    if (!pingKey) return;
    // Private mode without a session: nothing to ping.
    if (securityMode === 'private' && !user) return;
    const urlsArray = pingKey.split('\n');

    let cancelled = false;
    let nextRun: ReturnType<typeof setTimeout> | undefined;
    let pending = false;

    const runBatchPing = async () => {
      if (document.visibilityState === 'hidden') { pending = true; return; }
      try {
        const results = await fetchPingBatches(urlsArray);
        if (!cancelled) setPingResults(results);
      } catch (err) {
        console.error('Failed to run batch ping:', err);
      } finally {
        if (!cancelled) nextRun = setTimeout(runBatchPing, pingEveryMs);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && pending && !cancelled) { pending = false; void runBatchPing(); }
    };

    document.addEventListener('visibilitychange', onVisible);
    runBatchPing();
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      if (nextRun) clearTimeout(nextRun);
    };
  }, [pingKey, securityMode, user, pingEveryMs]);

  // API operations
  const assertApiOk = async (response: Response, fallback: string) => {
    if (response.ok) return;
    const payload = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(payload?.error ? t(payload.error) : `${t(fallback)} (${response.status}).`);
  };

  const addCategory = async (title: string, emoji: string, isSecret = false, layout?: Category['layout']) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'category', title, emoji, isSecret, layout }),
    });
    await assertApiOk(res, 'errors.categoryAdd');
    const created = await res.json().catch(() => null) as Category | null;
    await fetchConfig();
    return created && typeof created.id === 'string' ? created : null;
  };

  const updateCategory = async (id: string, updates: Partial<Category>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'category', id, ...updates }),
    });
    await assertApiOk(res, 'errors.categoryUpdate');
    await fetchConfig();
  };

  const deleteCategory = async (id: string) => {
    const res = await fetchWithAuth(`/api/config?type=category&id=${id}`, { method: 'DELETE' });
    await assertApiOk(res, 'errors.categoryDelete');
    await fetchConfig();
  };

  const addService = async (categoryId: string, service: Omit<Service, 'id'>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'service', categoryId, ...service }),
    });
    await assertApiOk(res, 'errors.serviceAdd');
    await fetchConfig();
  };

  const updateService = async (id: string, updates: Partial<Service>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'service', id, ...updates }),
    });
    await assertApiOk(res, 'errors.serviceUpdate');
    await fetchConfig();
  };

  const deleteService = async (id: string) => {
    const res = await fetchWithAuth(`/api/config?type=service&id=${id}`, { method: 'DELETE' });
    await assertApiOk(res, 'errors.serviceDelete');
    await fetchConfig();
  };

  const saveCategories = async (newCategories: Category[]) => {
    if (!config) return;
    setConfig(prev => prev ? { ...prev, categories: newCategories } : prev);
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'reorder', categories: newCategories }),
    });
    if (!res.ok) await fetchConfig();
  };

  const addDevice = async (device: Omit<Device, 'id'>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'device', ...device }),
    });
    await assertApiOk(res, 'errors.deviceAdd');
    await fetchConfig();
  };

  const reorderDevices = async (newDevices: Device[]) => {
    if (!config) return;
    setConfig(prev => prev ? { ...prev, devices: newDevices } : prev);
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'reorderDevices', devices: newDevices }),
    });
    if (!res.ok) await fetchConfig();
  };

  const updateDevice = async (id: string, updates: Partial<Device>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'device', id, ...updates }),
    });
    await assertApiOk(res, 'errors.deviceUpdate');
    await fetchConfig();
  };

  const deleteDevice = async (id: string) => {
    const res = await fetchWithAuth(`/api/config?type=device&id=${id}`, { method: 'DELETE' });
    await assertApiOk(res, 'errors.deviceDelete');
    await fetchConfig();
  };

  const saveIntegration = async (update: IntegrationUpdate) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'integration', integration: update }),
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null) as { error?: string } | null;
      throw new Error(payload?.error ? t(payload.error) : t('errors.configSave', { status: res.status }));
    }
    const saved = await res.json() as IntegrationInstance;
    await fetchConfig();
    return saved;
  };

  const deleteIntegration = async (id: string) => {
    const res = await fetchWithAuth(`/api/config?type=integration&id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await assertApiOk(res, 'errors.configSave');
    await fetchConfig();
  };

  const updateConfig = async (updates: DashboardConfigUpdate) => {
    settingsChanges.current += 1;
    setConfig(prev => {
      if (!prev) return prev;
      const next = { ...prev };
      const settingsUpdates: Record<string, unknown> = {};

      Object.keys(updates).forEach(key => {
        if (key === 'type') {
          return;
        }
        if (key === 'appearanceProfiles' || key === 'categories' || key === 'devices' || key === 'dockerHosts' || key === 'dockerActions' || key === 'localEvents') {
          Object.assign(next, { [key]: updates[key] });
        } else {
          settingsUpdates[key] = updates[key];
        }
      });

      next.settings = {
        ...next.settings,
        ...settingsUpdates
      };

      return next;
    });

    try {
      const sent = settingsSaves.current.then(() => fetchWithAuth('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'settings', ...updates }),
      }));
      settingsSaves.current = sent.catch(() => {});
      const response = await sent;
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(payload?.error ? t(payload.error) : t('errors.configSave', { status: response.status }));
      }
      return true;
    } catch (err) {
      console.warn('Failed to persist config update:', err);
      // The UI updates optimistically. Restore the last persisted state when
      // validation, authentication, persistence or the network rejects it.
      await fetchConfig();
      return false;
    }
  };

  const uploadLogo = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetchWithAuth('/api/upload', { method: 'POST', body: formData });
    await assertApiOk(res, 'errors.logoUpload');
    const data = await res.json();
    return data.url;
  };

  const addDockerAction = async (action: Omit<DockerActionConfig, 'id'>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'dockerAction', ...action }),
    });
    await assertApiOk(res, 'errors.configSave');
    await fetchConfig();
  };

  const updateDockerAction = async (id: string, updates: Partial<DockerActionConfig>) => {
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'dockerAction', id, ...updates }),
    });
    await assertApiOk(res, 'errors.configSave');
    await fetchConfig();
  };

  const deleteDockerAction = async (id: string) => {
    const res = await fetchWithAuth(`/api/config?type=dockerAction&id=${id}`, { method: 'DELETE' });
    await assertApiOk(res, 'errors.configSave');
    await fetchConfig();
  };

  const reorderDockerActions = async (newActions: DockerActionConfig[]) => {
    if (!config) return;
    setConfig(prev => prev ? { ...prev, dockerActions: newActions } : prev);
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'reorderDockerActions', dockerActions: newActions }),
    });
    if (!res.ok) await fetchConfig();
  };

  const reorderDockerHosts = async (newHosts: DockerHost[]) => {
    if (!config) return;
    setConfig(prev => prev ? { ...prev, dockerHosts: newHosts } : prev);
    const res = await fetchWithAuth('/api/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'reorderDockerHosts', ids: newHosts.map(host => host.id) }),
    });
    if (!res.ok) await fetchConfig();
  };

  const addLocalEvent = async (event: Omit<LocalCalendarEvent, 'id'>) => {
    const res = await fetchWithAuth('/api/config/calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
    });
    if (!res.ok) throw new Error('Calendar request failed');
    await fetchConfig();
  };

  const updateLocalEvent = async (id: string, updates: Partial<LocalCalendarEvent>) => {
    const res = await fetchWithAuth('/api/config/calendar', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...updates }),
    });
    if (!res.ok) throw new Error('Calendar request failed');
    await fetchConfig();
  };

  const deleteLocalEvent = async (id: string) => {
    const res = await fetchWithAuth(`/api/config/calendar?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Calendar request failed');
    await fetchConfig();
  };

  return (
    <DashboardContext.Provider
      value={{
        config,
        loading,
        configError,
        refresh: fetchConfig,
        showSecretSections: user?.role === 'admin' ? showSecretSections : false,
        setShowSecretSections: user?.role === 'admin' ? setShowSecretSections : () => {},
        addCategory,
        updateCategory,
        deleteCategory,
        addService,
        updateService,
        deleteService,
        saveCategories,
        addDevice,
        reorderDevices,
        updateDevice,
        deleteDevice,
        updateConfig,
        setThemeDraft,
        saveIntegration,
        deleteIntegration,
        uploadLogo,
        addDockerAction,
        updateDockerAction,
        deleteDockerAction,
        reorderDockerActions,
        reorderDockerHosts,
        addLocalEvent,
        updateLocalEvent,
        deleteLocalEvent,
        pingResults
      }}
    >
      <div
        className="nd-wallpaper"
        style={{
          // Its height is in mobile.css.
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          zIndex: -1,
          backgroundColor: 'var(--nd-bg)',
          // The veil of Appearance sits between the wallpaper and the cards (dark in dark mode, light in light mode).
          // Until the settings arrive, the wallpaper of the last visit (set before the first paint by the layout).
          backgroundImage: activeBgUrl ? `linear-gradient(var(--nd-wallpaper-veil), var(--nd-wallpaper-veil)), url("${activeBgUrl}")` : config ? 'var(--nd-bg-gradient)' : 'var(--nd-boot-wallpaper, var(--nd-bg-gradient))',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          pointerEvents: 'none',
        }}
      />
      {!customCssSafeMode && config?.settings?.customCss && (
        <style>{sanitizeCustomCss(config.settings.customCss)}</style>
      )}
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboard() {
  const context = useContext(DashboardContext);
  if (context === undefined) {
    throw new Error('useDashboard must be used within a DashboardProvider');
  }
  return context;
}

