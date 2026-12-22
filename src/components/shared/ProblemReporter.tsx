'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CalmeSegmented } from '@/components/modals/settings/shared/CalmeControls';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { captureProblem, problemReportFile, startProblemRecorder, type ProblemCapture, type ProblemPersistence } from '@/lib/problemReport';

const OPEN_EVENT = 'nasdash:report-problem';
export const PROBLEM_SHORTCUT = 'Ctrl + Alt + B';

/** Opens the report window (Settings → Help). */
export function requestProblemReport() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * Keeps the last minutes of technical events, and opens the report window
 * with the shortcut: the state is read before the window shows, with the
 * pointer still on the problem. The report is a file the user saves.
 */
export function ProblemReporter() {
  const [capture, setCapture] = useState<ProblemCapture | null>(null);

  useEffect(() => startProblemRecorder(), []);

  useEffect(() => {
    const open = () => setCapture(current => current ?? captureProblem());
    const onKey = (event: KeyboardEvent) => {
      if (!event.ctrlKey || !event.altKey || event.shiftKey || event.code !== 'KeyB') return;
      event.preventDefault();
      event.stopPropagation();
      open();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener(OPEN_EVENT, open);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener(OPEN_EVENT, open);
    };
  }, []);

  return capture && <ProblemDialog capture={capture} onClose={() => setCapture(null)} />;
}

function ProblemDialog({ capture, onClose }: { capture: ProblemCapture; onClose: () => void }) {
  const { t } = useI18n();
  const [note, setNote] = useState('');
  const [afterOpening, setAfterOpening] = useState<ProblemPersistence>('unknown');
  const [screenshot, setScreenshot] = useState<string>();
  const input = useRef<HTMLInputElement>(null);

  const read = (file: File | null | undefined) => {
    if (!file?.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setScreenshot(String(reader.result));
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const paste = (event: ClipboardEvent) => read(Array.from(event.clipboardData?.files ?? []).find(file => file.type.startsWith('image/')));
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  const save = () => {
    const file = problemReportFile(capture, { note, afterOpening, screenshot });
    const url = URL.createObjectURL(new Blob([file.text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    onClose();
  };

  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog
          className="ndc-report"
          dialogRef={ref}
          label={t('report.title')}
          title={t('report.title')}
          subtitle={t('report.subtitle')}
          onClose={onClose}
          footer={<>
            <button type="button" className="nd-btn" onClick={onClose}>{t('Annuler')}</button>
            <button type="button" className="nd-btn nd-btn-accent" onClick={save}>{t('report.save')}</button>
          </>}
        >
          <CalmeField label={t('report.note')} htmlFor="nd-report-note">
            <textarea id="nd-report-note" className="nd-input" rows={3} maxLength={2000} value={note} placeholder={t('report.notePlaceholder')} onChange={event => setNote(event.target.value)} data-dialog-autofocus />
          </CalmeField>
          <CalmeField label={t('report.after')} info={t('report.afterInfo')}>
            <CalmeSegmented
              label={t('report.after')}
              value={afterOpening}
              onChange={setAfterOpening}
              options={[
                { value: 'gone', label: t('report.after.gone') },
                { value: 'stayed', label: t('report.after.stayed') },
                { value: 'unknown', label: t('report.after.unknown') },
              ]}
            />
          </CalmeField>
          <CalmeField label={t('report.screenshot')} info={t('report.screenshotInfo')}>
            {screenshot ? (
              <div className="ndc-report-shot">
                {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL, nothing to optimise */}
                <img src={screenshot} alt={t('report.screenshot')} />
                <button type="button" className="ndc-icon-button" onClick={() => setScreenshot(undefined)} aria-label={t('report.screenshotRemove')} title={t('report.screenshotRemove')}><X size={14} /></button>
              </div>
            ) : (
              <button type="button" className="ndc-report-drop" onClick={() => input.current?.click()}><ImagePlus size={15} aria-hidden="true" /> {t('report.screenshotAdd')}</button>
            )}
            <input ref={input} type="file" accept="image/*" hidden onChange={event => { read(event.target.files?.[0]); event.target.value = ''; }} />
          </CalmeField>
          <p className="ndc-set-row-hint">{t('report.privacy')}</p>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
