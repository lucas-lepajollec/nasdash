'use client';

import React from 'react';
import type { Category } from '@/lib/types';
import { useI18n } from '@/i18n/I18nProvider';
import { WidgetState } from '@/components/ui/WidgetState';
import { CalmeWidget } from '../calme';

/** Ports used by the services' addresses, sorted, each with the names of its services. */
export function servicePorts(categories: Category[]): { port: string; services: string[] }[] {
  const ports = new Map<string, Set<string>>();
  for (const category of categories || []) {
    for (const service of category.services ?? []) {
      for (const url of [service.localUrl, service.tailscaleUrl]) {
        if (!url) continue;
        try {
          const port = new URL(/^https?:\/\//.test(url) ? url : `http://${url}`).port;
          if (port) ports.set(port, (ports.get(port) ?? new Set()).add(service.name));
        } catch { /* not an address */ }
      }
    }
  }
  return [...ports].map(([port, names]) => ({ port, services: [...names] })).sort((a, b) => Number(a.port) - Number(b.port));
}

/**
 * Calme ports: the ports in use as quiet chips, with the services behind them,
 * hidden until sensitive data is shown.
 */
export default function CalmeServicePorts({ categories, showSensitive, editMode }: {
  categories: Category[];
  showSensitive: boolean;
  editMode?: boolean;
}) {
  const { t } = useI18n();
  const ports = servicePorts(categories);
  return (
    <CalmeWidget title={t('Ports')} editMode={editMode} aside={ports.length ? String(ports.length) : undefined}>
      {ports.length === 0 ? <WidgetState title={t('widgets.servicePorts.none')} /> : (
        <div className="ndc-ports">
          {ports.map(({ port, services }) => (
            <span key={port} className="ndc-port"><strong>{showSensitive ? port : '••••'}</strong>{services.join(', ')}</span>
          ))}
        </div>
      )}
    </CalmeWidget>
  );
}
