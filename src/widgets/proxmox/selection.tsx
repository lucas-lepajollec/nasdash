'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { chosenConnection } from '@/components/widgets/content/ConnectionPicker';
import { useConfig } from '@/hooks/useConfig';
import type { WidgetInstance, WidgetSettings } from '@/lib/pages/types';

/**
 * Page-level state shared by the linked Proxmox widgets, as for Docker: the
 * Proxmox chosen in one of them is the one the others show, unless a widget
 * keeps a connection of its own; the guest picked in the list is the one the
 * detail widget shows. Remembered in this browser.
 */
interface Selection {
  /** The connection chosen on the page. */
  server?: string;
  picked: Record<string, string>;
  /** Raised when a guest is picked in a list: its detail comes into view. */
  reveal: { connection: string; count: number };
  lists: ReadonlySet<string>;
  details: ReadonlySet<string>;
  pick: (connection: string, guest: string, reveal: boolean) => void;
  pickServer: (connection: string) => void;
}

const NOTHING: ReadonlySet<string> = new Set();
const SelectionContext = createContext<Selection>({ picked: {}, reveal: { connection: '', count: 0 }, lists: NOTHING, details: NOTHING, pick: () => {}, pickServer: () => {} });
const STORAGE_KEY = 'nasdash.proxmox.guest', SERVER_KEY = 'nasdash.proxmox.server';

function stored(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
}

export function GuestSelectionProvider({ widgets, children }: { widgets: readonly WidgetInstance[]; children: React.ReactNode }) {
  const { config } = useConfig();
  const integrations = config?.integrations;
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [wanted, setWanted] = useState<string | null>(null);
  const [reveal, setReveal] = useState({ connection: '', count: 0 });
  useEffect(() => {
    setPicked(stored());
    try { setWanted(localStorage.getItem(SERVER_KEY)); } catch { /* the first one, then */ }
  }, []);
  // A connection removed since is forgotten: the first one again.
  const server = (chosenConnection(integrations, ['proxmox'], wanted) ?? chosenConnection(integrations, ['proxmox'], undefined))?.id;
  const of = useCallback((type: string) => new Set(widgets.filter(widget => !widget.hidden && widget.type === type)
    .map(widget => chosenConnection(integrations, ['proxmox'], widget.settings.integrationId ?? server)?.id).filter((id): id is string => !!id)), [integrations, server, widgets]);
  const lists = useMemo(() => of('proxmox-guests'), [of]);
  const details = useMemo(() => of('proxmox-guest'), [of]);
  const pick = useCallback((connection: string, guest: string, show: boolean) => {
    setPicked(current => ({ ...current, [connection]: guest }));
    if (show) setReveal(current => ({ connection, count: current.count + 1 }));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored(), [connection]: guest })); } catch { /* kept for this visit only */ }
  }, []);
  const pickServer = useCallback((connection: string) => {
    setWanted(connection);
    try { localStorage.setItem(SERVER_KEY, connection); } catch { /* kept for this visit only */ }
  }, []);
  const value = useMemo(() => ({ server, picked, reveal, lists, details, pick, pickServer }), [server, picked, reveal, lists, details, pick, pickServer]);
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

/** The selection as one Proxmox widget sees it, through its own connection or the one chosen on the page. */
export function useGuestSelection(settings: WidgetSettings) {
  const { config } = useConfig();
  const { server, picked, reveal, lists, details, pick, pickServer } = useContext(SelectionContext);
  const connection = chosenConnection(config?.integrations, ['proxmox'], settings.integrationId ?? server)?.id ?? '';
  return {
    connection,
    /** What the widget follows when it has no connection of its own: also told to the server. */
    follows: settings.integrationId == null && connection ? connection : undefined,
    picked: picked[connection] as string | undefined,
    revealed: reveal.connection === connection ? reveal.count : 0,
    /** The page has a list, or a detail widget, of the same connection. */
    hasList: lists.has(connection),
    hasDetail: details.has(connection),
    pick: (guest: string, show = false) => pick(connection, guest, show),
    pickServer,
  };
}
