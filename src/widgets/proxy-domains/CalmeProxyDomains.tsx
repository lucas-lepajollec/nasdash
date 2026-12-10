'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock3, Code2, Globe, Plus, X } from 'lucide-react';
import type { Category, Device } from '@/lib/types';
import type { WidgetSettings } from '@/lib/pages/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeRow, CalmeSegmented, CalmeSlider, CalmeSwitch } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { KitWidget } from '@/components/widgets/content/KitWidget';
import { bounded, pick } from '@/components/widgets/content/kit';
import { AddNamesDialog, ConfigDialog } from './dialogs';
import { cleanDomain, DEFAULT_DOMAIN, pendingNames, targetMachine, targetUrl, usualDomain, type PendingName } from './names';

export const ROWS = { min: 3, max: 40, default: 8 } as const;
const STYLES = ['list', 'machines', 'compact'] as const;

/** The category service an address belongs to (same host and port), for its logo and name. */
export function serviceFor(addresses: readonly string[], categories: readonly Category[] | undefined) {
  const wanted = new Set(addresses.map(targetUrl).filter((url): url is string => !!url).map(url => new URL(url).host));
  if (!wanted.size) return undefined;
  for (const category of categories ?? []) {
    for (const service of category.services ?? []) {
      for (const address of [service.localUrl, service.secondaryUrl, service.proxyUrl]) {
        const url = address ? targetUrl(address) : undefined;
        if (url && wanted.has(new URL(url).host)) return service;
      }
    }
  }
  return undefined;
}

/** The names a widget lists: files and redirects only when asked. */
export function shownRoutes(routes: readonly ProxyRoute[], settings: WidgetSettings): ProxyRoute[] {
  return settings.others === true ? [...routes] : routes.filter(route => route.kind === 'proxy');
}

/**
 * The reverse proxy's names (Caddy, Nginx Proxy Manager or Traefik): each
 * name, where it sends, and whether it answers. An administrator lists new
 * names to create (from the category services or any address); the widget
 * prepares the configuration to paste into the proxy, and a name leaves the
 * list once the proxy serves it. NasDash never writes the proxy's configuration.
 */
export default function CalmeProxyDomains(props: { widgetId: string; settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <KitWidget<ProxyDomainsSummary> widget="proxy-domains" refreshMs={120_000} skeleton={[40, 40, 40, 40]} {...props}
      extraSettings={(draft, change, data) => (
        <>
          <CalmeRow label={t('widgets.display')}>
            <CalmeSegmented label={t('widgets.display')} value={pick(draft.style, STYLES, 'list')} options={STYLES.map(value => ({ value, label: t(`widgets.proxy.style.${value}`) }))} onChange={value => change({ style: value === 'list' ? null : value })} />
          </CalmeRow>
          <CalmeRow label={t('widgets.proxy.rows')} stacked>
            <CalmeSlider label={t('widgets.proxy.rows')} min={ROWS.min} max={ROWS.max} step={1} value={bounded(draft.rows, ROWS.min, ROWS.max, ROWS.default)}
              onChange={value => change({ rows: value })} onCommit={value => change({ rows: value === ROWS.default ? null : value })} format={String} />
          </CalmeRow>
          <CalmeField label={t('widgets.proxy.domain')} info={t('widgets.proxy.domainHint')}>
            <input className="nd-input" value={typeof draft.domain === 'string' ? draft.domain : ''} maxLength={200} placeholder={(data && usualDomain(data.routes)) ?? DEFAULT_DOMAIN} onChange={event => change({ domain: event.target.value || null })} />
          </CalmeField>
          <CalmeRow label={t('widgets.proxy.others')} info={t('widgets.proxy.othersHint')}>
            <CalmeSwitch label={t('widgets.proxy.others')} checked={draft.others === true} onChange={on => change({ others: on || null })} />
          </CalmeRow>
        </>
      )}>
      {data => <Domains data={data} settings={props.settings} onUpdateSettings={props.onUpdateSettings} />}
    </KitWidget>
  );
}

function Domains({ data, settings, onUpdateSettings }: { data: ProxyDomainsSummary; settings: WidgetSettings; onUpdateSettings: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const { config, user } = useConfig();
  // Names are kept in the widget's settings: only an administrator lists them (the to-do widget does the same).
  const admin = user?.role === 'admin';
  const style = pick(settings.style, STYLES, 'list');
  const routes = useMemo(() => shownRoutes(data.routes, settings), [data.routes, settings]);
  const saved = useMemo(() => pendingNames(settings.pending), [settings.pending]);
  const served = useMemo(() => new Set(data.routes.map(route => route.host)), [data.routes]);
  const pending = saved.filter(name => !served.has(name.host));
  const domain = cleanDomain(settings.domain) ?? usualDomain(data.routes) ?? DEFAULT_DOMAIN;
  const [dialog, setDialog] = useState<'add' | 'config' | null>(null);
  const down = routes.filter(route => route.state === 'down');

  // A name the proxy serves now is done: it leaves the waiting list.
  useEffect(() => {
    if (admin && pending.length !== saved.length) onUpdateSettings({ pending: pending.length ? pending : null });
  }, [admin, onUpdateSettings, pending, saved.length]);

  const savePending = (next: PendingName[]) => onUpdateSettings({ pending: next.length ? next : null });
  const summary = [
    t(`widgets.proxy.provider.${data.provider}`),
    down.length ? t('widgets.proxy.downCount', { count: down.length }) : t('widgets.proxy.allUp'),
    pending.length ? t('widgets.proxy.pendingCount', { count: pending.length }) : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className={`ndw-kit ndw-upd ndw-pxy is-${style}`}>
      <div className="ndw-upd-head">
        <span className="ndw-upd-count">
          <span className="ndw-upd-number">{routes.length}</span>
          <span className="ndw-upd-label">
            <span className="ndw-upd-label-main">{t('widgets.proxy.names')}</span>
            <span className="ndw-media-sub">{summary}</span>
          </span>
        </span>
        {admin && (
          <span className="ndw-pxy-actions">
            {pending.length > 0 && <button type="button" className="nd-btn nd-btn-compact" onClick={() => setDialog('config')}><Code2 size={13} aria-hidden="true" />{t('widgets.proxy.showConfig')}</button>}
            <button type="button" className="nd-btn nd-btn-compact" onClick={() => setDialog('add')}><Plus size={13} aria-hidden="true" />{t('widgets.proxy.add')}</button>
          </span>
        )}
      </div>
      {style === 'compact' ? <Compact routes={routes} pending={pending} />
        : style === 'machines' ? <Machines routes={routes} pending={pending} devices={config?.devices} />
          : <List routes={routes} pending={pending} rows={bounded(settings.rows, ROWS.min, ROWS.max, ROWS.default)} categories={config?.categories} admin={admin} onRemove={id => savePending(saved.filter(name => name.id !== id))} />}
      {dialog === 'add' && <AddNamesDialog domain={domain} routes={data.routes} pending={pending} categories={config?.categories} onChange={savePending} onShowConfig={() => setDialog('config')} onClose={() => setDialog(null)} />}
      {dialog === 'config' && <ConfigDialog provider={data.provider} names={pending} onClose={() => setDialog(null)} />}
    </div>
  );
}

function StateDot({ route }: { route: Pick<ProxyRoute, 'state'> }) {
  const { t } = useI18n();
  return <span className={`ndw-pxy-dot is-${route.state}`} role="img" aria-label={t(`widgets.proxy.state.${route.state}`)} title={t(`widgets.proxy.state.${route.state}`)} />;
}

function Logo({ src, name }: { src?: string; name?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="ndw-upd-icon" aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- the category service's own logo, with a fallback */}
      {src && !failed ? <img src={src} alt="" width={18} height={18} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : name ? <span className="ndw-pxy-letter">{name.charAt(0).toUpperCase()}</span> : <Globe size={14} />}
    </span>
  );
}

function List({ routes, pending, rows, categories, admin, onRemove }: { routes: ProxyRoute[]; pending: PendingName[]; rows: number; categories?: Category[]; admin: boolean; onRemove: (id: string) => void }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  // Problems first, then the names in order: what needs a look is never past "show more".
  const ordered = useMemo(() => [...routes].sort((a, b) => Number(b.state === 'down') - Number(a.state === 'down')), [routes]);
  const hidden = Math.max(0, ordered.length - rows);
  return (
    <>
      <ul className="ndw-upd-list">
        {pending.map(name => {
          // The service it was chosen from, else the one at its address.
          const service = (name.service ? categories?.flatMap(category => category.services ?? []).find(item => item.name === name.service) : undefined) ?? serviceFor([name.target], categories);
          return (
            <li key={name.id} className="ndw-upd-row is-pending">
              <Logo src={service?.logo} name={service?.name} />
              <span className="ndw-upd-main">
                <span className="ndw-upd-name"><span>{name.host}</span></span>
                <span className="ndw-upd-versions"><span>{[name.target.replace(/^http:\/\//, ''), service?.name].filter(Boolean).join(' · ')}</span></span>
              </span>
              <span className="ndw-upd-side">
                <span className="ndw-pxy-wait"><Clock3 size={12} aria-hidden="true" />{t('widgets.proxy.pending')}</span>
                <span className="ndw-pxy-slot">{admin && <button type="button" className="ndc-icon-button" onClick={() => onRemove(name.id)} aria-label={t('widgets.proxy.remove', { name: name.host })} title={t('widgets.proxy.remove', { name: name.host })}><X size={13} /></button>}</span>
              </span>
            </li>
          );
        })}
        {(expanded ? ordered : ordered.slice(0, rows)).map(route => {
          const service = serviceFor([...route.targets, `https://${route.host}`], categories);
          const detail = route.state === 'down' ? t('widgets.proxy.state.down')
            : route.kind === 'files' ? t('widgets.proxy.kind.files')
              : route.kind === 'redirect' ? t('widgets.proxy.kind.redirect')
                : [route.targets.map(target => target.replace(/^http:\/\//, '')).join(', '), service?.name].filter(Boolean).join(' · ');
          return (
            <li key={route.host} className={`ndw-upd-row ${route.disabled ? 'is-done' : ''}`}>
              <Logo src={service?.logo} name={service?.name} />
              <span className="ndw-upd-main">
                <span className="ndw-upd-name">
                  {route.host.startsWith('*.') ? <span>{route.host}</span>
                    : <a className="ndw-pxy-link" href={`https://${route.host}`} target="_blank" rel="noreferrer noopener" title={route.host}>{route.host}</a>}
                </span>
                <span className="ndw-upd-versions"><span>{route.disabled ? t('widgets.proxy.disabled') : detail}</span></span>
              </span>
              <span className="ndw-upd-side"><span className="ndw-pxy-slot"><StateDot route={route} /></span></span>
            </li>
          );
        })}
      </ul>
      {routes.length === 0 && pending.length === 0 && <span className="ndw-media-sub is-quiet">{t('widgets.proxy.none')}</span>}
      {hidden > 0 && (
        <button type="button" className="ndw-upd-more" aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
          {expanded ? t('widgets.updates.less') : t('widgets.updates.more', { count: hidden })}
        </button>
      )}
    </>
  );
}

/** The names grouped by the machine they send to, named after the dashboard's machines when one matches. */
export function byMachine(routes: readonly ProxyRoute[], devices: readonly Device[] | undefined) {
  const groups = new Map<string, { key: string; name: string; address?: string; routes: ProxyRoute[] }>();
  for (const route of routes) {
    const machine = route.targets[0] ? targetMachine(route.targets[0]) : '';
    const device = machine ? devices?.find(item => item.host && (item.host === machine || targetUrl(item.host) && new URL(targetUrl(item.host)!).hostname === machine)) : undefined;
    const key = machine || '-';
    const group = groups.get(key) ?? { key, name: device?.name ?? machine, ...(device && machine ? { address: machine } : {}), routes: [] };
    group.routes.push(route);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.routes.length - a.routes.length || a.name.localeCompare(b.name));
}

function Machines({ routes, pending, devices }: { routes: ProxyRoute[]; pending: PendingName[]; devices?: Device[] }) {
  const { t } = useI18n();
  const groups = byMachine(routes, devices);
  return (
    <div className="ndw-pxy-machines">
      {groups.map(group => (
        <section key={group.key} className="ndw-pxy-machine">
          <span className="ndw-kit-row-head">
            <span className="ndw-kit-row-name">{group.name || t('widgets.proxy.noTarget')}{group.address && <span className="ndw-pxy-address">{group.address}</span>}</span>
            <span className="ndw-kit-row-value">{group.routes.length}</span>
          </span>
          <span className="ndw-pxy-chips">
            {group.routes.map(route => (
              <a key={route.host} className={`ndw-pxy-chip is-${route.state}`} href={route.host.startsWith('*.') ? undefined : `https://${route.host}`} target="_blank" rel="noreferrer noopener" title={route.host}>
                <StateDot route={route} />{route.host.split('.')[0]}
              </a>
            ))}
          </span>
        </section>
      ))}
      {pending.length > 0 && (
        <section className="ndw-pxy-machine">
          <span className="ndw-kit-row-head"><span className="ndw-kit-row-name">{t('widgets.proxy.pendingTitle')}</span><span className="ndw-kit-row-value">{pending.length}</span></span>
          <span className="ndw-pxy-chips">{pending.map(name => <span key={name.id} className="ndw-pxy-chip is-pending"><Clock3 size={11} aria-hidden="true" />{name.host.split('.')[0]}</span>)}</span>
        </section>
      )}
    </div>
  );
}

function Compact({ routes, pending }: { routes: ProxyRoute[]; pending: PendingName[] }) {
  const { t } = useI18n();
  const down = routes.filter(route => route.state === 'down');
  const up = routes.filter(route => route.state === 'up').length;
  return (
    <ul className="ndw-pxy-compact">
      <li><span className="ndw-pxy-dot is-up" aria-hidden="true" />{t('widgets.proxy.upCount', { count: up })}</li>
      {down.slice(0, 3).map(route => <li key={route.host}><span className="ndw-pxy-dot is-down" aria-hidden="true" />{t('widgets.proxy.isDown', { name: route.host.split('.')[0] })}</li>)}
      {down.length > 3 && <li className="ndw-pxy-more">{t('widgets.proxy.downMore', { count: down.length - 3 })}</li>}
      {pending.length > 0 && <li className="ndw-pxy-wait"><Clock3 size={12} aria-hidden="true" />{t('widgets.proxy.pendingCount', { count: pending.length })}</li>}
    </ul>
  );
}
