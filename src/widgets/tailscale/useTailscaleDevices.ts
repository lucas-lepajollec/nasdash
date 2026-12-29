'use client';

import { useEffect, useState } from 'react';
import { useConfig } from '@/hooks/useConfig';
import type { WidgetSettings } from '@/lib/pages/types';

/** Devices of the private network the widget chose (Tailscale or Headscale; else the one saved last), refreshed every minute. */
export function useTailscaleDevices(isVisible: boolean, widgetId: string, settings: WidgetSettings) {
  const { user } = useConfig();
  const [devices, setDevices] = useState<any[] | null>(null);
  const [error, setError] = useState(false);
  const [unconfigured, setUnconfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<string>();
  const chosen = typeof settings.integrationId === 'string' ? settings.integrationId : '';
  const admin = user?.role === 'admin';

  // Another network was chosen: the devices of the first are not its own.
  const [shown, setShown] = useState(chosen);
  if (shown !== chosen) { setShown(chosen); setDevices(null); setLoading(true); setError(false); setUnconfigured(false); }

  useEffect(() => {
    if (!isVisible) return;
    let current = true;
    const fetchDevices = async () => {
      try {
        const query = new URLSearchParams({ widgetId, ...(admin ? { draft: JSON.stringify(chosen ? { integrationId: chosen } : {}) } : {}) });
        const res = await fetch(`/api/tailscale?${query}`);
        const data = await res.json();
        if (!current) return;
        setProvider(data.provider);
        if (data.unconfigured) {
          setUnconfigured(true);
          setError(false);
        } else if (data.error) {
          setError(true);
          setUnconfigured(false);
        } else {
          setDevices(data.devices || []);
          setUnconfigured(false);
          setError(false);
        }
      } catch {
        if (!current) return;
        setError(true);
        setUnconfigured(false);
      } finally {
        if (current) setLoading(false);
      }
    };
    fetchDevices();
    const interval = setInterval(fetchDevices, 60000);
    return () => { current = false; clearInterval(interval); };
  }, [isVisible, widgetId, chosen, admin]);

  return { devices, error, unconfigured, loading, provider };
}
