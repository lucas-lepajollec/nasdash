'use client';

import { useEffect, useState } from 'react';
import { Service } from '@/lib/types';
import { X, Upload, Trash2 } from 'lucide-react';
import { FilePick } from '@/components/ui/FilePick';
import { Button, IconButton } from '@/components/ui/Button';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { demoFetch } from '@/lib/demoTransport';
import { hasProxy, nameFor, type ServedName } from '@/lib/proxyNames';
import { Switch } from '@/components/ui/Checks';


interface ServiceFormModalProps {
  service?: Service;
  categoryId?: string;
  onClose: () => void;
  onSave: (data: { name: string; localUrl: string; secondaryUrl: string; proxyUrl: string; proxyFirst: boolean; logo: string; secondaryLogo: string; categoryId?: string }) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  onUploadLogo: (file: File) => Promise<string>;
  showSensitive?: boolean;
}

export default function ServiceFormModal({ service, categoryId, onClose, onSave, onDelete, onUploadLogo, showSensitive = false }: ServiceFormModalProps) {
  const { t } = useI18n();
  const dialogRef = useDialogAccessibility(onClose);
  const { config } = useConfig();
  const demoMode = config?.demoMode === true;
  const [name, setName] = useState(service?.name || '');
  const [localUrl, setLocalUrl] = useState(service?.localUrl || '');
  const [secondaryUrl, setSecondaryUrl] = useState(service?.secondaryUrl || service?.tailscaleUrl || '');
  const [logo, setLogo] = useState(service?.logo || '');
  const [secondaryLogo, setSecondaryLogo] = useState(service?.secondaryLogo || '');
  const [proxyUrl, setProxyUrl] = useState(service?.proxyUrl || '');
  const [proxyFirst, setProxyFirst] = useState(service?.proxyFirst === true);
  const proxyConnected = hasProxy(config?.integrations);
  // The proxy address only once a reverse proxy is connected, or when the service already has one.
  const showProxy = proxyConnected || !!service?.proxyUrl;
  const proxied = useProxyAddress(localUrl, proxyConnected);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const handleSubmit = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    setSaveError('');
    try {
      await onSave({ name, localUrl, secondaryUrl, proxyUrl: proxyUrl.trim(), proxyFirst: proxyFirst && !!proxyUrl.trim(), logo, secondaryLogo, categoryId });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Impossible d’enregistrer ce service.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteLogoFile = async (url: string, clear: () => void) => {
    if (!confirm(t("Voulez-vous supprimer définitivement ce logo du serveur ? Cette action supprimera le fichier physique."))) return;
    try {
      await fetch(`/api/logos/${url.replace('/api/logos/', '')}`, { method: 'DELETE' });
    } catch (e) {
      console.error("Logo deletion failed:", e);
    }
    clear();
  };

  /** A logo: its preview, an address or an uploaded file, detach and delete. */
  const logoField = (label: string, value: string, setValue: (v: string) => void, upload: (file: File) => Promise<void>, detachLabel: string) => (
    <CalmeField label={label}>
      <div className="ndc-logo-field">
        <span className="nd-icon-pick ndc-logo-preview" aria-hidden="true">
          {value ? <img src={value} alt="" /> : <Upload size={14} />}
        </span>
        <input className="nd-input" value={value} onChange={(e) => setValue(e.target.value)} placeholder="https://cdn.example/logo.svg" aria-label={label} />
        {!demoMode && (
          <FilePick accept="image/*" onFiles={([file]) => void upload(file)}>
            {open => <Button onClick={open}><Upload />{t("Upload")}</Button>}
          </FilePick>
        )}
        {value && <IconButton label={detachLabel} size="m" onClick={() => setValue('')}><X /></IconButton>}
        {value.startsWith('/api/logos/') && (
          <IconButton label={t("Supprimer définitivement le fichier du serveur")} size="m" tone="danger" onClick={() => deleteLogoFile(value, () => setValue(''))}><Trash2 /></IconButton>
        )}
      </div>
    </CalmeField>
  );

  return (
    <div className="nd-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <CalmeDialog
        dialogRef={dialogRef}
        label={service ? t("Modifier un service") : t("Ajouter un service")}
        title={t(service ? "Modifier un service" : "Ajouter un service")}
        subtitle={demoMode ? t("Ce formulaire modifie uniquement votre session de démo. Utilisez des URL fictives : NasDash ne doit recevoir ici aucune adresse privée ni information personnelle.") : undefined}
        onClose={onClose}
        danger={service && onDelete && (
          <Button variant="danger-quiet" onClick={() => onDelete(service.id)}><Trash2 />{t("Supprimer")}</Button>
        )}
        footer={<>
          <Button onClick={onClose}>{t("Annuler")}</Button>
          <Button variant="primary" onClick={handleSubmit} busy={isSaving} disabled={!name.trim()}>{service ? t("Enregistrer") : t("Ajouter")}</Button>
        </>}
      >
        <CalmeField label={t("Nom")} htmlFor="service-name">
          <input id="service-name" className="nd-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jellyfin" autoFocus />
        </CalmeField>
        <CalmeField label={t("URL Locale")} htmlFor="service-url">
          <input id="service-url" type={!showSensitive ? "password" : "text"} className="nd-input" value={localUrl} onChange={(e) => setLocalUrl(e.target.value)} placeholder="http://192.168.1.100:8080" />
        </CalmeField>
        <CalmeField label={t('service.calme.secondaryUrl')} info={t('service.calme.secondaryUrlInfo')} htmlFor="service-url2">
          <input id="service-url2" type={!showSensitive ? "password" : "text"} className="nd-input" value={secondaryUrl} onChange={(e) => setSecondaryUrl(e.target.value)} placeholder="https://vpn.example.com" />
        </CalmeField>
        {showProxy && (<>
          <CalmeField label={t('service.proxy.url')} info={t('service.proxy.urlInfo')} htmlFor="service-url3">
            <input id="service-url3" type={!showSensitive ? "password" : "text"} className="nd-input" value={proxyUrl} onChange={(e) => setProxyUrl(e.target.value)} placeholder="https://media.home.arpa" />
            {proxied.found && sameAddress(proxied.found.url, proxyUrl) === false && (
              <Button size="s" className="ndc-proxy-suggestion" onClick={() => setProxyUrl(proxied.found!.url)}>{t('service.proxy.use', { url: showSensitive ? proxied.found.host : '•••', name: proxied.found.proxy })}</Button>
            )}
          </CalmeField>
          <CalmeRow label={t('service.proxy.first')} info={t('service.proxy.firstInfo')}>
            <Switch label={t('service.proxy.first')} checked={proxyFirst && !!proxyUrl.trim()} disabled={!proxyUrl.trim()} onChange={setProxyFirst} />
          </CalmeRow>
        </>)}
        {logoField(t("Logo"), logo, setLogo, async file => setLogo(await onUploadLogo(file)), t("Détacher le logo du service"))}
        {logoField(t('service.calme.secondaryLogo'), secondaryLogo, setSecondaryLogo, async file => setSecondaryLogo(await onUploadLogo(file)), t("Détacher le logo secondaire"))}
        {saveError && <p className="ndc-dialog-hint" style={{ color: 'var(--nd-red)' }}>{saveError}</p>}
      </CalmeDialog>
    </div>
  );
}

/** Whether two addresses are the same, letter case and a final slash aside. */
function sameAddress(a: string, b: string): boolean {
  const clean = (value: string) => value.trim().toLowerCase().replace(/\/+$/, '');
  return clean(a) === clean(b);
}

/**
 * The proxy address of a local address, from the connected reverse proxies'
 * names: offered under the field (never filled in by itself).
 */
function useProxyAddress(localUrl: string, enabled: boolean) {
  const [names, setNames] = useState<ServedName[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    demoFetch('/api/proxy/names').then(response => response.ok ? response.json() : { names: [] }).then((body: { names?: ServedName[] }) => {
      if (!cancelled && Array.isArray(body.names)) setNames(body.names);
    }).catch(() => { /* no proxy names: nothing is offered */ });
    return () => { cancelled = true; };
  }, [enabled]);
  const match = localUrl ? nameFor(localUrl, names) : undefined;
  return { found: match ? { host: match.host, proxy: match.proxy, url: `https://${match.host}` } : undefined };
}
