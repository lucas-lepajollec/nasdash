'use client';

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { copyText } from '@/lib/clipboard';

/** Something to take elsewhere (a command, an address, a key): in full, with a button that copies it. */
export function CopyCommand({ command, label, wrap }: { command: string; label?: string; /** Words rather than a command: shown whole, on as many lines as needed. */ wrap?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await copyText(command); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* It stays selectable. */ }
  };
  return (
    <div className={`ndw-command ${wrap ? 'is-words' : ''}`}>
      <code>{command}</code>
      <IconButton label={label ?? t('welcome.copyCommand')} size="m" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}</IconButton>
    </div>
  );
}
