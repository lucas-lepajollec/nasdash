'use client';

import React from 'react';
import { Button } from '@/components/ui/Button';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CopyCommand } from '@/components/shared/CopyCommand';
import { useI18n } from '@/i18n/I18nProvider';
import { DialogPortal } from '@/widgets/devices/ColorDialog';

const CLAUDE_CODE = 'Claude Code';
/** Where NasDash answers AIs, from this browser's point of view. */
export const aiAddress = () => (typeof window === 'undefined' ? '' : `${window.location.origin}/api/mcp`);

/** The key, once: what to copy, and where most applications want it. */
export function KeyDialog({ name, secret, onClose }: { name: string; secret: string; onClose: () => void }) {
  const { t } = useI18n();
  const title = t('mcp.key.title', { name });
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={t('mcp.key.text')} onClose={onClose} width={560} footer={<Button variant="primary" onClick={onClose}>{t('mcp.key.done')}</Button>}>
          <div className="ndc-form">
            <CalmeField label={t('mcp.key')}><CopyCommand command={secret} label={t('mcp.key.copy')} /></CalmeField>
            <CalmeField label={t('mcp.address')}><CopyCommand command={aiAddress()} label={t('mcp.address.copy')} /></CalmeField>
            <CalmeField label={CLAUDE_CODE} info={t('mcp.example.claude')}><CopyCommand command={`claude mcp add --transport http nasdash ${aiAddress()} --header "Authorization: Bearer ${secret}"`} /></CalmeField>
            <CalmeField label={t('mcp.example.other')} info={t('mcp.example.otherHint')}><CopyCommand command={JSON.stringify({ mcpServers: { nasdash: { type: 'http', url: aiAddress(), headers: { Authorization: `Bearer ${secret}` } } } })} /></CalmeField>
          </div>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}
