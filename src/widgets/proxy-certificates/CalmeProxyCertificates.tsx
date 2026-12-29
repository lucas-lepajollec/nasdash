'use client';

import React, { useMemo, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { WidgetSettings } from '@/lib/pages/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { CalmeRow, CalmeSlider } from '@/components/modals/settings/shared/CalmeControls';
import { KitWidget } from '@/components/widgets/content/KitWidget';
import { bounded, pick } from '@/components/widgets/content/kit';
import { Segmented } from '@/components/ui/Choices';
import { WidgetState } from '@/components/ui/WidgetState';

export const ROWS = { min: 3, max: 40, default: 6 } as const;
const STYLES = ['list', 'summary', 'tile'] as const;
const HOUR = 3_600_000, DAY = 24 * HOUR;

export type CertificateState = 'ok' | 'soon' | 'expired';
export interface CertificateRow { host: string; issuer?: string; notAfter: number; left: number; share: number; state: CertificateState }

/**
 * The certificate of each name, by time left. "Soon" is the last fifth of its
 * life and, for certificates of a few days or more, under a week: a local
 * authority's 12-hour certificates are renewed every few hours, Let's
 * Encrypt's 90-day ones a month before their end.
 */
export function certificateRows(routes: readonly ProxyRoute[], now = Date.now()): CertificateRow[] {
  return routes.flatMap(route => {
    const certificate = route.certificate;
    if (!certificate?.notAfter) return [];
    const left = certificate.notAfter - now;
    const life = certificate.notBefore && certificate.notAfter > certificate.notBefore ? certificate.notAfter - certificate.notBefore : 90 * DAY;
    const share = Math.max(0, Math.min(1, left / life));
    const soon = share < 0.2 && (life < 3 * DAY || left < 7 * DAY);
    return [{ host: route.host, issuer: certificate.issuer, notAfter: certificate.notAfter, left, share, state: left <= 0 ? 'expired' : soon ? 'soon' : 'ok' } as CertificateRow];
  }).sort((a, b) => a.left - b.left);
}

/** Time left, short: "11 h", "9 d", "3 mo". */
export function useTimeLeft() {
  const { locale } = useI18n();
  return (left: number) => {
    const unit = (value: number, kind: 'hour' | 'day' | 'month') => new Intl.NumberFormat(locale, { style: 'unit', unit: kind, unitDisplay: 'short', maximumFractionDigits: 0 }).format(value);
    if (left < 2 * DAY) return unit(Math.max(1, Math.round(left / HOUR)), 'hour');
    if (left < 60 * DAY) return unit(Math.round(left / DAY), 'day');
    return unit(Math.round(left / (30 * DAY)), 'month');
  };
}

/**
 * The certificates of the reverse proxy's names (Caddy, Nginx Proxy Manager or
 * Traefik), as NasDash reads them when it opens each name: who signed them and
 * how long they last. As a list, a summary or a single figure.
 */
export default function CalmeProxyCertificates(props: { widgetId: string; settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  return (
    <KitWidget<ProxyDomainsSummary> widget="proxy-certificates" refreshMs={120_000} skeleton={[36, 36, 36]} {...props}
      extraSettings={(draft, change) => (
        <>
          <CalmeRow label={t('widgets.display')}>
            <Segmented label={t('widgets.display')} value={pick(draft.style, STYLES, 'list')} options={STYLES.map(value => ({ value, label: t(`widgets.certs.style.${value}`) }))} onChange={value => change({ style: value === 'list' ? null : value })} />
          </CalmeRow>
          {pick(draft.style, STYLES, 'list') === 'list' && (
            <CalmeRow label={t('widgets.proxy.rows')} stacked>
              <CalmeSlider label={t('widgets.proxy.rows')} min={ROWS.min} max={ROWS.max} step={1} value={bounded(draft.rows, ROWS.min, ROWS.max, ROWS.default)}
                onChange={value => change({ rows: value })} onCommit={value => change({ rows: value === ROWS.default ? null : value })} format={String} />
            </CalmeRow>
          )}
        </>
      )}>
      {data => <Certificates data={data} settings={props.settings} />}
    </KitWidget>
  );
}

function Certificates({ data, settings }: { data: ProxyDomainsSummary; settings: WidgetSettings }) {
  const { t } = useI18n();
  const rows = useMemo(() => certificateRows(data.routes), [data.routes]);
  const style = pick(settings.style, STYLES, 'list');
  const problems = rows.filter(row => row.state !== 'ok');
  const unread = data.routes.filter(route => route.kind === 'proxy' && !route.disabled && !route.host.startsWith('*.') && !route.certificate).length;
  if (rows.length === 0) return <WidgetState title={t('widgets.certs.none')} />;
  if (style === 'tile') return <Tile rows={rows} problems={problems} />;
  if (style === 'summary') return <Summary rows={rows} problems={problems} unread={unread} />;
  return <List rows={rows} limit={bounded(settings.rows, ROWS.min, ROWS.max, ROWS.default)} />;
}

function List({ rows, limit }: { rows: CertificateRow[]; limit: number }) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const timeLeft = useTimeLeft();
  const [expanded, setExpanded] = useState(false);
  const hidden = Math.max(0, rows.length - limit);
  return (
    <div className="ndw-kit ndw-cert">
      <ul className="ndw-cert-list">
        {(expanded ? rows : rows.slice(0, limit)).map(row => (
          <li key={row.host} className={`ndw-cert-row is-${row.state}`}>
            <span className="ndw-cert-main">
              <span className="ndw-cert-host">{hide(row.host)}</span>
              {row.issuer && <span className="ndw-media-sub">{row.issuer}</span>}
            </span>
            <span className="ndw-cert-bar" aria-hidden="true"><span style={{ width: `${Math.round(row.share * 100)}%` }} /></span>
            <span className="ndw-cert-left">{row.state === 'expired' ? t('widgets.certs.expired') : timeLeft(row.left)}</span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <Button variant="link" size="s" aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>{expanded ? t('widgets.updates.less') : t('widgets.updates.more', { count: hidden })}</Button>
      )}
    </div>
  );
}

function Summary({ rows, problems, unread }: { rows: CertificateRow[]; problems: CertificateRow[]; unread: number }) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const timeLeft = useTimeLeft();
  const valid = rows.length - rows.filter(row => row.state === 'expired').length;
  const radius = 26, circumference = 2 * Math.PI * radius;
  const issuers = [...new Set(rows.map(row => row.issuer).filter(Boolean))];
  return (
    <div className="ndw-kit ndw-cert">
      <div className="ndw-cert-summary">
        <svg className="ndw-cert-ring" viewBox="0 0 64 64" role="img" aria-label={t('widgets.certs.validOf', { count: valid, total: rows.length })}>
          <circle cx="32" cy="32" r={radius} />
          <circle cx="32" cy="32" r={radius} className={problems.length ? 'is-bad' : ''} strokeDasharray={`${(valid / rows.length) * circumference} ${circumference}`} transform="rotate(-90 32 32)" />
        </svg>
        <span className="ndw-upd-label">
          <span className="ndw-cert-figure">{valid}<small> / {rows.length}</small></span>
          <span className="ndw-media-sub">{issuers.length === 1 ? t('widgets.certs.validBy', { issuer: issuers[0]! }) : t('widgets.certs.valid')}</span>
        </span>
      </div>
      {problems.length > 0 ? (
        <ul className="ndw-cert-problems">
          {problems.slice(0, 4).map(row => (
            <li key={row.host} className={`is-${row.state}`}><span className="ndw-cert-host">{hide(row.host)}</span><span>{row.state === 'expired' ? t('widgets.certs.expired') : t('widgets.certs.endsIn', { time: timeLeft(row.left) })}</span></li>
          ))}
        </ul>
      ) : <span className="ndw-kit-state"><CircleCheck size={13} aria-hidden="true" /><span className="ndw-kit-word">{t('widgets.certs.allGood', { time: timeLeft(rows[0].left) })}</span></span>}
      {unread > 0 && <span className="ndw-media-sub is-quiet">{t('widgets.certs.unread', { count: unread })}</span>}
    </div>
  );
}

/** One figure, the next certificate to end, and a strip with one segment per certificate. */
function Tile({ rows, problems }: { rows: CertificateRow[]; problems: CertificateRow[] }) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const timeLeft = useTimeLeft();
  const valid = rows.length - rows.filter(row => row.state === 'expired').length;
  const issuers = [...new Set(rows.map(row => row.issuer).filter(Boolean))];
  // Rows are sorted by time left: the first is the next to end (or already ended).
  const next = rows[0];
  return (
    <div className="ndw-kit ndw-cert">
      <div className="ndw-cert-tile">
        <div className="ndw-cert-tile-head">
          <span className="ndw-upd-label">
            <span className="ndw-cert-figure">{valid}<small> / {rows.length}</small></span>
            <span className="ndw-media-sub">{issuers.length === 1 ? t('widgets.certs.validBy', { issuer: issuers[0]! }) : problems.length ? t('widgets.certs.toCheck') : t('widgets.certs.valid')}</span>
          </span>
          <span className="ndw-cert-next" title={hide(next.host)}>
            <b>{next.state === 'expired' ? t('widgets.certs.expired') : timeLeft(next.left)}</b>{hide(next.host.split('.')[0])}
          </span>
        </div>
        <ul className="ndw-cert-strip" aria-label={t('widgets.certs.validOf', { count: valid, total: rows.length })}>
          {rows.map(row => (
            <li key={row.host} className={`is-${row.state}`} title={hide(row.host)}>
              <span style={{ height: `${Math.max(row.state === 'expired' ? 0 : 12, Math.round(row.share * 100))}%` }} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
