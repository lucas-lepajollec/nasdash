import React, { useId, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';
import { Button } from '@/components/ui/Button';
import { CalmeField } from '@/components/shared/CalmeDialog';

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `normal` when nothing is lost (start, approve, update): red is for what takes something away. */
  tone?: 'danger' | 'normal';
  /** A second, quieter way through (delete a folder with its content…), between cancel and confirm. */
  alternative?: { label: string; onConfirm: () => void | Promise<void> };
  /** What cannot be undone: this name is to be typed first. */
  typed?: string;
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  alternative,
  tone = 'danger',
  typed,
}: ConfirmModalProps) {
  const { t } = useI18n();
  const resolvedConfirmLabel = confirmLabel ?? t('Supprimer');
  const resolvedCancelLabel = cancelLabel ?? t('Annuler');
  const titleId = useId();
  const descriptionId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [entered, setEntered] = useState('');
  useEffect(() => { if (!isOpen) { setError(''); setEntered(''); } }, [isOpen]);
  const unlocked = !typed || entered.trim().toLowerCase() === typed.toLowerCase();
  const close = () => { if (!pending) onClose(); };
  const dialogRef = useDialogAccessibility(close, isOpen);
  const confirm = async (action: () => void | Promise<void> = onConfirm) => {
    if (pending || !unlocked) return;
    setPending(true); setError('');
    try { await action(); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : t('errors.dockerAction')); }
    finally { setPending(false); }
  };

  if (!isOpen) return null;

  // Calme: a plain dialog, left aligned, the destructive action in red.
  return createPortal(
    <div className="nd-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }} style={{ zIndex: 99999 }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descriptionId : undefined} tabIndex={-1} className="nd-modal ndc-confirm nd-animate-in" onClick={(e) => e.stopPropagation()}>
        <h2 id={titleId} style={{ margin: 0 }}>{title}</h2>
        {description && <p id={descriptionId} className="ndc-confirm-text">{description}</p>}
        {typed && (
          <CalmeField label={t('confirm.typed', { name: typed })} htmlFor={`${titleId}-typed`}>
            <input id={`${titleId}-typed`} className="nd-input" value={entered} onChange={event => setEntered(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') void confirm(); }} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          </CalmeField>
        )}
        {error && <p role="alert" className="ndc-dialog-hint" style={{ color: 'var(--nd-red)' }}>{error}</p>}
        <div className="ndc-confirm-actions">
          <Button disabled={pending} onClick={close}>{resolvedCancelLabel}</Button>
          {alternative && <Button disabled={pending} onClick={() => { void confirm(alternative.onConfirm); }}>{alternative.label}</Button>}
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} busy={pending} disabled={!unlocked} onClick={() => { void confirm(); }}>{resolvedConfirmLabel}</Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
