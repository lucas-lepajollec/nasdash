'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Magnet, Palette, Plus, Redo2, Undo2, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { magnetEnabled, setMagnetEnabled, subscribeMagnet } from '@/lib/pages/magnet';
import { useI18n } from '@/i18n/I18nProvider';
import { pickedWidgets, setPickedWidgets, subscribePicked } from '@/lib/pages/look';
import { usePages } from '@/providers/PagesProvider';
import { WidgetLookPanel } from './WidgetLookPanel';
import ConfirmModal from '../modals/ConfirmModal';

/**
 * Floating bar shown while building pages. Layout changes are drafts until
 * "Save"; undo/redo also respond to Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z (or +Y).
 */
export function PageEditorBar({ onAddWidget }: { onAddWidget: () => void }) {
  const { t } = useI18n();
  const {
    editing, undo, redo, canUndo, canRedo, dirty, saving, saveError, conflict, resolveConflict,
    finishEditing, cancelEditing,
  } = usePages();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const magnet = useSyncExternalStore(subscribeMagnet, magnetEnabled, () => true);
  const looking = useSyncExternalStore(subscribePicked, pickedWidgets, () => null) !== null;

  useEffect(() => {
    if (!editing) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, redo, undo]);

  if (!editing) return null;

  return (
    <>
      <div className="nd-page-editor-bar" role="toolbar" aria-label={t('pages.editor.toolbar')}>
        <div className="nd-page-editor-group">
          <Button variant="quiet" className="nd-page-editor-add" data-tour="add-widget" onClick={onAddWidget} disabled={saving} title={t('pages.editor.addWidget')} aria-label={t('pages.editor.addWidget')}><Plus /><span className="nd-page-editor-label">{t('pages.editor.addWidget')}</span></Button>
          <Button variant="quiet" className="nd-page-editor-look" onClick={() => setPickedWidgets(looking ? null : [])} aria-pressed={looking} disabled={saving} title={t('pages.look.title')} aria-label={t('pages.look.title')}><Palette /><span className="nd-page-editor-label">{t('settings.calme.appearance')}</span></Button>
        </div>
        <div className="nd-page-editor-group">
          <IconButton label={t('pages.editor.undo')} size="m" onClick={undo} disabled={!canUndo || saving}><Undo2 /></IconButton>
          <IconButton label={t('pages.editor.redo')} size="m" onClick={redo} disabled={!canRedo || saving}><Redo2 /></IconButton>
          {/* Only where widgets are dragged on the grid (hidden on phones and tablets by CSS). */}
          <IconButton className="nd-page-editor-magnet" label={t('pages.editor.magnetShort')} title={t(magnet ? 'pages.editor.magnetOn' : 'pages.editor.magnetOff')} size="m" pressed={magnet} onClick={() => setMagnetEnabled(!magnet)}><Magnet /></IconButton>
        </div>
        {/* What is left to save is said by the button: "Done" until something changed, then "Save", beside the way back. */}
        <div className="nd-page-editor-group">
          {dirty && <Button variant="quiet" onClick={() => setConfirmCancel(true)} disabled={saving} title={t('Annuler')} aria-label={t('Annuler')}><X className="nd-page-editor-cancel" /><span className="nd-page-editor-label">{t('Annuler')}</span></Button>}
          <Button variant="primary" busy={saving} onClick={() => void finishEditing()}>{dirty ? t('pages.editor.save') : t('pages.editor.done')}</Button>
        </div>
        <span className="nd-page-editor-status" role="status">{saving ? t('pages.editor.saving') : dirty ? t('pages.editor.unsaved') : t('pages.editor.editing')}</span>
      </div>
      <WidgetLookPanel />
      {(saveError || conflict) && (
        <div className="nd-page-editor-alert" role="alert">
          <span>{conflict ? t('pages.editor.conflict') : t('pages.editor.saveFailed', { error: t(saveError ?? '') })}</span>
          {conflict && (
            <span className="nd-page-editor-alert-actions">
              <Button size="s" onClick={() => void resolveConflict('reload')}>{t('pages.editor.conflictReload')}</Button>
              <Button variant="primary" size="s" onClick={() => void resolveConflict('overwrite')}>{t('pages.editor.conflictKeep')}</Button>
            </span>
          )}
        </div>
      )}
      <ConfirmModal
        isOpen={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={() => { setConfirmCancel(false); cancelEditing(); }}
        title={t('pages.editor.discardTitle')}
        description={t('pages.editor.discardDescription')}
        confirmLabel={t('pages.editor.discard')}
        cancelLabel={t('pages.editor.keepEditing')}
      />
    </>
  );
}
