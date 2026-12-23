'use client';

import { copyText } from '@/lib/clipboard';

import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { FilePick } from '@/components/ui/FilePick';
import { Button, IconButton } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import ConfirmModal from '../../ConfirmModal';
import { CalmeHeading } from '../shared/CalmeControls';
import { readFiles } from '../shared/WallpaperGallery';
import { AppearanceTab } from './AppearanceTab';
import { Segmented } from '@/components/ui/Choices';

interface MediaFile { name: string; url: string; mtime: number; used: boolean }

/**
 * Media: every file of the dashboard in one place. The wallpapers, then the
 * logos: upload, where each file is used, its address to paste in a service,
 * and removal, one by one or every unused one at once.
 */
export function MediaTab({ onOpenThemeGallery }: { onOpenThemeGallery: (tab: 'themes' | 'emojis') => void }) {
  return (
    <>
      <AppearanceTab part="wallpaper" onOpenThemeGallery={onOpenThemeGallery} />
      <LogoLibrary />
    </>
  );
}

function LogoLibrary() {
  const { t } = useI18n();
  const { config } = useConfig();
  const demoMode = config?.demoMode === true;
  const { data, error: unreadable, mutate } = useSWR('/api/logos', readFiles<MediaFile>, { revalidateOnFocus: false });
  const files = data ?? (unreadable ? [] : null);
  const [filter, setFilter] = useState<'all' | 'unused'>('all');
  const [copied, setCopied] = useState<string | null>(null);
  const [removing, setRemoving] = useState<MediaFile | null>(null);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState('');

  const load = () => mutate();

  // The names of what shows each file. The server alone says whether one is used at all: it looks everywhere.
  const usage = useMemo(() => {
    const uses = new Map<string, string[]>();
    const add = (url: string | undefined, label: string) => {
      if (!url) return;
      uses.set(url, [...(uses.get(url) ?? []), label]);
    };
    for (const category of config?.categories ?? []) {
      for (const service of category.services ?? []) {
        add(service.logo, service.name);
        add(service.secondaryLogo, `${service.name} (${t('services.secondary.open')})`);
      }
    }
    add(config?.settings?.titleLogo, t('settings.calme.header'));
    for (const bookmark of config?.settings?.bookmarks ?? []) add(bookmark.icon, bookmark.title);
    return uses;
  }, [config?.categories, config?.settings?.bookmarks, config?.settings?.titleLogo, t]);

  const upload = async (file: File) => {
    setError('');
    const form = new FormData();
    form.append('file', file);
    form.append('type', 'logo');
    const response = await fetch('/api/upload', { method: 'POST', body: form }).catch(() => null);
    if (!response?.ok) setError(t('media.uploadFailed'));
    await load();
  };

  const remove = async (file: MediaFile) => {
    setError('');
    const response = await fetch(`/api/logos/${encodeURIComponent(file.name)}`, { method: 'DELETE' }).catch(() => null);
    if (!response?.ok) setError(t('media.deleteFailed'));
    await load();
  };

  const clean = async () => {
    setError('');
    const response = await fetch('/api/logos', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ names: unused.map(file => file.name) }),
    }).catch(() => null);
    if (!response?.ok) setError(t('media.deleteFailed'));
    await load();
  };

  const copy = async (file: MediaFile) => {
    try {
      await copyText(file.url);
      setCopied(file.url);
      setTimeout(() => setCopied(current => current === file.url ? null : current), 1500);
    } catch {
      setError(t('media.copyFailed'));
    }
  };

  const unused = (files ?? []).filter(file => !file.used);
  const shown = filter === 'all' ? files ?? [] : unused;

  return (
    <div className="ndc-set-page ndc-media-logos">
      <section className="ndc-set-block">
        <CalmeHeading
          info={demoMode ? t('media.demoHint') : t('media.logosHint')}
          action={!demoMode && (
            <FilePick accept=".png,.svg,.jpg,.jpeg,.webp,.ico" onFiles={([file]) => void upload(file)}>
              {open => <Button variant="link" onClick={open}><Plus />{t('media.upload')}</Button>}
            </FilePick>
          )}
        >{t('media.logos')}</CalmeHeading>
        {files && files.length > 0 && (
          <div className="ndc-media-bar">
            <Segmented
              label={t('media.filter')}
              value={filter}
              options={[{ value: 'all', label: t('media.all', { count: files.length }) }, { value: 'unused', label: t('media.unused', { count: unused.length }) }]}
              onChange={setFilter}
            />
            {filter === 'unused' && unused.length > 0 && !demoMode && (
              <Button variant="danger-quiet" onClick={() => setCleaning(true)}><Trash2 />{t('media.deleteAllUnused')}</Button>
            )}
          </div>
        )}
        {error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{error}</p>}
        {files === null ? null : shown.length === 0 ? (
          <div className="ndc-set-empty">{files.length === 0 ? t('media.empty') : t('media.noneUnused')}</div>
        ) : (
          <ul className="ndc-media-grid">
            {shown.map(file => {
              const uses = usage.get(file.url) ?? [];
              return (
                <li key={file.name} className="ndc-media-item">
                  <span className="ndc-media-thumb"><img src={file.url} alt="" loading="lazy" /></span>
                  <span className="ndc-media-text">
                    <span className="ndc-media-name" title={file.name}>{file.name}</span>
                    <span className={`ndc-media-use ${file.used ? '' : 'is-unused'}`} title={uses.join(', ')}>
                      {uses.length ? t('media.usedBy', { names: uses.slice(0, 2).join(', ') + (uses.length > 2 ? ` +${uses.length - 2}` : '') }) : t(file.used ? 'media.inUse' : 'media.notUsed')}
                    </span>
                  </span>
                  <span className="ndc-media-actions">
                    <IconButton label={[t('media.copy'), file.name].join(' · ')} title={t('media.copy')} size="m" onClick={() => void copy(file)}>{copied === file.url ? <Check /> : <Copy />}</IconButton>
                    {!demoMode && (
                      <IconButton label={[t('Supprimer'), file.name].join(' · ')} title={t('Supprimer')} size="m" tone="danger" onClick={() => setRemoving(file)}><Trash2 /></IconButton>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <ConfirmModal
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => { if (removing) void remove(removing); }}
        title={t('media.deleteTitle')}
        description={removing?.used
          ? usage.has(removing.url) ? t('media.deleteUsed', { names: (usage.get(removing.url) ?? []).join(', ') }) : t('media.deleteInUse')
          : t('media.deleteUnused')}
      />
      <ConfirmModal
        isOpen={cleaning}
        onClose={() => setCleaning(false)}
        onConfirm={clean}
        title={t('media.deleteAllTitle', { count: unused.length })}
        description={t('media.deleteAllHint')}
      />
    </div>
  );
}
