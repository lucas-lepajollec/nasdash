import React, { useState } from 'react';
import useSWR from 'swr';
import { Plus } from 'lucide-react';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { WallpaperPreview } from '@/components/modals/ThemePreview';
import { Button } from '@/components/ui/Button';
import { Choices } from '@/components/ui/Choices';
import { FilePick } from '@/components/ui/FilePick';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import type { DashboardConfig } from '@/lib/types';
import { CalmeHeading } from './CalmeControls';

interface UploadedWallpaper { name: string; url: string; preview: boolean }

export const readFiles = async <T,>(url: string): Promise<T[]> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return ((await response.json()) as { files?: T[] }).files ?? [];
};

const drawn = new Set<string>();
/** The small version the gallery shows next time, drawn once from the picture just loaded. */
function savePreview(image: HTMLImageElement, url: string) {
  const width = 480, scale = width / image.naturalWidth;
  if (!(scale < 1) || drawn.has(url)) return;
  drawn.add(url);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(image.naturalHeight * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  canvas.toBlob(blob => { if (blob) void fetch(url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob }).catch(() => undefined); }, 'image/jpeg', 0.82);
}

/**
 * The uploaded wallpapers, shared by the computer's and the phone's setting: import, pick, delete. `children` goes
 * between the heading and the pictures.
 */
export function WallpaperGallery({ title, info, empty, value, onPick, children }: {
  title: string;
  info?: string;
  /** Said when there is none; left out, nothing is. */
  empty?: string;
  value: string;
  onPick: (url: string) => void;
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const demoMode = config?.demoMode === true;
  // Kept between two openings of the settings: the pictures are there at once.
  const { data: files, mutate } = useSWR('/api/wallpapers', readFiles<UploadedWallpaper>, { revalidateOnFocus: false });
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState('');

  const upload = async (file: File) => {
    setError('');
    const form = new FormData();
    form.append('file', file);
    form.append('type', 'background');
    const response = await fetch('/api/upload', { method: 'POST', body: form }).catch(() => null);
    const saved = response?.ok ? await response.json().catch(() => null) as { url?: string } | null : null;
    if (saved?.url) onPick(saved.url); else setError(t('media.uploadFailed'));
    await mutate();
  };

  const remove = async (url: string) => {
    setError('');
    const response = await fetch(url, { method: 'DELETE' }).catch(() => null);
    if (!response?.ok && response?.status !== 404) { setError(t('media.deleteFailed')); return; }
    const settings = config?.settings;
    const cleared: Partial<DashboardConfig['settings']> = {
      ...(settings?.backgroundImage === url ? { backgroundImage: '' } : {}),
      ...(settings?.mobileWallpaper === url ? { mobileWallpaper: '' } : {}),
    };
    if (Object.keys(cleared).length) await updateConfig(cleared);
    await mutate();
  };

  return (
    <section className="ndc-set-block">
      <CalmeHeading
        info={info}
        action={!demoMode && (
          <FilePick accept="image/*" onFiles={([file]) => void upload(file)}>
            {open => <Button variant="link" onClick={open}><Plus />{t('settings.calme.importImage')}</Button>}
          </FilePick>
        )}
      >{title}</CalmeHeading>
      {children}
      {error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{error}</p>}
      {files?.length === 0 && empty && <div className="ndc-set-empty">{empty}</div>}
      {!!files?.length && (
        <Choices
          label={title}
          frame="picture"
          min={96}
          className="ndc-wallpapers"
          value={value}
          onChange={onPick}
          options={files.map(file => ({
            value: file.url,
            label: file.name,
            preview: <WallpaperPreview url={`${file.url}?preview=1`} onLoad={file.preview || demoMode ? undefined : event => savePreview(event.currentTarget, file.url)} />,
            onRemove: demoMode ? undefined : () => setRemoving(file.url),
            removeLabel: t("Supprimer l'image de fond"),
          }))}
        />
      )}
      <ConfirmModal
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing ? remove(removing) : undefined}
        title={t("Supprimer l'image de fond")}
        description={t("Êtes-vous sûr de vouloir supprimer cette image ? Elle sera supprimée du serveur.")}
      />
    </section>
  );
}
