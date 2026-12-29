'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Plus, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import type { Category } from '@/lib/types';
import type { ProxyDomainsSummary, ProxyRoute } from '@/lib/widgetData/contracts';
import { copyText } from '@/lib/clipboard';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { configText, EXAMPLE_LABEL, LABEL, labelOf, nameTaken, newPendingId, npmFields, PENDING_MAX, targetUrl, type PendingName } from './names';

const OTHER = '';

/**
 * Lists new names for the proxy. A service of the categories fills the address
 * and suggests its name; any address can be typed instead. The dialog stays
 * open to list several names, then shows the configuration to paste.
 */
export function AddNamesDialog({ domain, routes, pending, categories, onChange, onShowConfig, onClose }: {
  domain: string;
  routes: readonly ProxyRoute[];
  pending: PendingName[];
  categories?: Category[];
  onChange: (pending: PendingName[]) => void;
  onShowConfig: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const services = useMemo(() => (categories ?? []).flatMap(category => (category.services ?? [])
    .filter(service => targetUrl(service.localUrl ?? ''))
    .map(service => ({ id: service.id, name: service.name, logo: service.logo, url: targetUrl(service.localUrl)! }))), [categories]);
  const [serviceId, setServiceId] = useState(OTHER);
  const [target, setTarget] = useState('');
  const [label, setLabel] = useState('');
  const [tried, setTried] = useState(false);
  const host = `${label}.${domain}`;
  const url = targetUrl(target);
  const taken = label ? nameTaken(host, routes, pending) : undefined;
  const problem = !LABEL.test(label) ? 'widgets.proxy.error.name' : !url ? 'widgets.proxy.error.target' : taken ? `widgets.proxy.error.${taken}` : pending.length >= PENDING_MAX ? 'widgets.proxy.error.full' : undefined;

  const choose = (id: string) => {
    setServiceId(id);
    const service = services.find(item => item.id === id);
    if (service) { setTarget(service.url); setLabel(labelOf(service.name)); }
  };
  const add = () => {
    setTried(true);
    if (problem || !url) return;
    const service = services.find(item => item.id === serviceId);
    onChange([...pending, { id: newPendingId(), host, target: url, ...(service ? { service: service.name } : {}) }]);
    setServiceId(OTHER); setTarget(''); setLabel(''); setTried(false);
  };

  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog
          dialogRef={ref}
          className="ndw-settings ndw-pxy-dialog"
          label={t('widgets.proxy.addTitle')}
          title={t('widgets.proxy.addTitle')}
          subtitle={t('widgets.proxy.addSubtitle')}
          onClose={onClose}
          width={560}
          footer={<>
            <Button onClick={onClose}>{t('Fermer')}</Button>
            <Button variant="primary" disabled={pending.length === 0} onClick={onShowConfig}>{t('widgets.proxy.showConfigCount', { count: pending.length })}</Button>
          </>}
        >
          <form className="ndc-form" onSubmit={event => { event.preventDefault(); add(); }}>
            {services.length > 0 && (
              <CalmeField label={t('widgets.proxy.service')}>
                <CustomSelect ariaLabel={t('widgets.proxy.service')} value={serviceId} onChange={choose}
                  options={[{ value: OTHER, label: t('widgets.proxy.otherAddress') }, ...services.map(service => ({ value: service.id, label: service.name }))]} />
              </CalmeField>
            )}
            <CalmeField label={t('widgets.proxy.target')} info={t('widgets.proxy.targetHint')}>
              <input className="nd-input" value={target} maxLength={300} inputMode="url" placeholder="http://192.168.1.20:8096" spellCheck={false}
                onChange={event => { setTarget(event.target.value); setServiceId(OTHER); }} aria-invalid={tried && !url} />
            </CalmeField>
            <CalmeField label={t('widgets.proxy.name')}>
              <span className="ndw-pxy-name-input">
                <input className="nd-input" value={label} maxLength={63} placeholder={EXAMPLE_LABEL} spellCheck={false} autoCapitalize="none"
                  onChange={event => setLabel(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} aria-invalid={tried && !LABEL.test(label)} />
                <span className="ndw-pxy-suffix">.{domain}</span>
              </span>
            </CalmeField>
            <div className="ndw-pxy-preview">
              <span className="ndw-pxy-preview-text">
                <span>https://{label || '…'}.{domain}</span><ArrowRight size={12} aria-hidden="true" /><span>{url ?? '…'}</span>
              </span>
              <Button type="submit" disabled={!!problem}><Plus />{t('widgets.proxy.addToList')}</Button>
            </div>
            {(tried || taken) && problem && <p className="ndw-note ndw-down" role="alert">{t(problem, { name: host })}</p>}
          </form>
          {pending.length > 0 && (
            <div className="ndw-pxy-waiting">
              <span className="ndc-field-label">{t('widgets.proxy.pendingTitle')}</span>
              <ul>
                {pending.map(name => (
                  <li key={name.id}>
                    <span className="ndw-pxy-waiting-name">{hide(name.host)}</span>
                    <span className="ndw-pxy-waiting-target">{name.target}</span>
                    <IconButton label={t('widgets.proxy.remove', { name: hide(name.host) })} size="m" tone="danger" onClick={() => onChange(pending.filter(item => item.id !== name.id))}><X /></IconButton>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}

/** What to paste into the proxy for every waiting name, with a copy button. */
export function ConfigDialog({ provider, names, onClose }: { provider: ProxyDomainsSummary['provider']; names: PendingName[]; onClose: () => void }) {
  const { t } = useI18n();
  const { hide, hideIn } = useHidden();
  const [copied, setCopied] = useState(false);
  const text = configText(provider, names);
  const copy = async () => {
    try { await copyText(text); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* the text stays selectable */ }
  };
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog
          dialogRef={ref}
          className="ndw-settings ndw-pxy-dialog"
          label={t(`widgets.proxy.configTitle.${provider}`)}
          title={t(`widgets.proxy.configTitle.${provider}`)}
          subtitle={t(`widgets.proxy.configHint.${provider}`)}
          onClose={onClose}
          width={620}
          footer={<>
            <Button onClick={onClose}>{t('Fermer')}</Button>
            <Button variant="primary" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? t('widgets.proxy.copied') : t('widgets.proxy.copy')}</Button>
          </>}
        >
          {provider === 'npm' ? (
            <table className="ndw-pxy-table">
              <thead><tr><th>{t('widgets.proxy.npm.domain')}</th><th>{t('widgets.proxy.npm.scheme')}</th><th>{t('widgets.proxy.npm.host')}</th><th>{t('widgets.proxy.npm.port')}</th></tr></thead>
              <tbody>{npmFields(names).map(field => <tr key={field.host}><td>{hide(field.host)}</td><td>{field.scheme}</td><td>{hide(field.forwardHost)}</td><td>{field.port}</td></tr>)}</tbody>
            </table>
          ) : <pre className="ndw-pxy-code" tabIndex={0}>{hideIn(text)}</pre>}
          <p className="ndw-media-sub">{t('widgets.proxy.configAfter')}</p>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
