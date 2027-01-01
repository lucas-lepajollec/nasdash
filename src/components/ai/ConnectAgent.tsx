'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { StatusDot } from '@/components/ui/Parts';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CopyCommand } from '@/components/shared/CopyCommand';
import { useI18n } from '@/i18n/I18nProvider';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { AiJoin } from './AiAnswer';
import { useAiRequests } from './useAiRequests';

/**
 * One message for any agent: it reads how to connect, comes with its code, and
 * is let in from this same window. The message is all a person has to carry.
 */
export function ConnectAgent({ pair, onByHand, onClose }: {
  /** Makes a code; throws the message to show. */
  pair: () => Promise<{ code: string; until: number }>;
  onByHand: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { requests } = useAiRequests();
  const [code, setCode] = useState(''), [error, setError] = useState(''), [answered, setAnswered] = useState<string | null>(null);
  const asked = useRef(false);
  const make = () => { pair().then(made => { setCode(made.code); setError(''); }, (reason: Error) => setError(reason.message)); };
  // One code for this window, also when React mounts it twice.
  useEffect(() => { if (!asked.current) { asked.current = true; make(); } });
  const newcomer = requests.find(request => request.kind === 'join' && request.id !== answered), title = t('mcp.connect.title');
  // Over the internet without HTTPS, anyone on the way reads the key.
  const open = typeof window !== 'undefined' && window.location.protocol === 'http:' && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.|\[|[^.]+$)|\.(local|lan|home|internal|arpa|ts\.net)$/i.test(window.location.hostname);
  const message = t('mcp.connect.message', { address: `${typeof window === 'undefined' ? '' : window.location.origin}/agent.md`, code: code || '…' });
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={newcomer || answered ? undefined : t('mcp.connect.text')} onClose={onClose} width={560} className="nd-ai-dialog"
          start={newcomer || answered ? undefined : <Button variant="link" onClick={onByHand}>{t('mcp.connect.byHand')}</Button>} footer={newcomer ? null : <Button variant={answered ? 'primary' : 'secondary'} onClick={onClose}>{t(answered ? 'mcp.connect.done' : 'Fermer')}</Button>}>
          {newcomer ? <AiJoin key={newcomer.id} request={newcomer} onDone={() => setAnswered(newcomer.id)} />
            : answered ? <p className="ndc-dialog-hint">{t('mcp.connect.in')}</p>
              : <div className="ndc-form">
                <CalmeField label={t('mcp.connect.give')}><CopyCommand wrap command={message} label={t('mcp.connect.copy')} /></CalmeField>
                {error ? <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{t(error)} <Button variant="link" onClick={make}>{t('Réessayer')}</Button></p>
                  : <p className="nd-ai-waiting" role="status"><StatusDot state="warn" />{t('mcp.connect.waiting')}</p>}
                <p className="ndc-dialog-hint">{t('mcp.connect.reach')}</p>
                {open && <p className="ndc-dialog-hint">{t('mcp.connect.open')}</p>}
              </div>}
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
