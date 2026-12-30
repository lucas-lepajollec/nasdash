'use client';

import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import { CalmeDialog, CalmeField } from '@/components/shared/CalmeDialog';
import { CopyCommand } from '@/components/shared/CopyCommand';
import { Emoji } from '@/components/shared/Emoji';
import { CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { connectedTo } from '@/lib/inUse';
import { MCP_AREAS, MCP_LEVELS, MCP_PRIVATE, startLevels, type McpAccess, type McpArea } from '@/lib/mcp/areas';
import { DialogPortal } from '@/widgets/devices/ColorDialog';

const NAMELESS = 'mcp.error.name', CLAUDE_CODE = 'Claude Code';
export type AiAccessDraft = Pick<McpAccess, 'name' | 'levels' | 'shows'>;

/** Lets an AI in, or changes what it may see: a level for each part of the installation, then the private kinds, all closed at first. */
export function AiAccessDialog({ access, onSave, onClose }: {
  /** The one being changed; none for a new one. */
  access?: McpAccess;
  /** The new key when one was made; throws the message to show. */
  onSave: (draft: AiAccessDraft) => Promise<string | undefined>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { config } = useConfig();
  const connected = useMemo(() => connectedTo(config), [config]);
  const [draft, setDraft] = useState<AiAccessDraft>(() => ({ name: access?.name ?? '', levels: access?.levels ?? startLevels(), shows: access?.shows ?? [] }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [key, setKey] = useState('');

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) { setError(NAMELESS); return; }
    setBusy(true); setError('');
    try {
      const made = await onSave({ ...draft, name: draft.name.trim() });
      if (made) setKey(made); else onClose();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'widgets.error.network'); }
    setBusy(false);
  };
  if (key) return <KeyDialog name={draft.name.trim()} secret={key} onClose={onClose} />;

  // A part nothing is connected for waits out of sight, as everywhere else.
  const areas = (MCP_AREAS as readonly McpArea[]).filter(area => !area.reads || area.reads.some(type => connected.has(type)));
  const title = access ? t('mcp.edit', { name: access.name }) : t('mcp.add');
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={t('mcp.dialogText')} onClose={onClose} width={560}
          footer={<><Button onClick={onClose}>{t('Annuler')}</Button><Button variant="primary" busy={busy} type="submit" form="nd-ai-access">{access ? t('Enregistrer') : t('mcp.create')}</Button></>}>
          <form id="nd-ai-access" className="ndc-form" onSubmit={save}>
            <CalmeField label={t('settings.themes.name')} info={t('mcp.nameHint')} htmlFor="ai-access-name"><input id="ai-access-name" className="nd-input" value={draft.name} maxLength={60} placeholder={t('mcp.namePlaceholder')} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} /></CalmeField>
            {(['homelab', 'nasdash'] as const).map(group => (
              <div key={group} className="ndc-notif-group">
                <h4 className="nd-type-label">{t(`mcp.group.${group}`)}</h4>
                {areas.filter(area => area.group === group).map(area => (
                  <CalmeRow key={area.id} className="ndc-ai-area" info={t(`mcp.area.${area.id}.hint`)} label={<><span className="ndc-access-icon" aria-hidden="true"><Emoji emoji={`lucide:${area.icon}`} forcedTheme="lucide" /></span>{t(`mcp.area.${area.id}`)}</>}>
                    <Segmented label={t(`mcp.area.${area.id}`)} value={draft.levels[area.id as keyof typeof draft.levels]} options={MCP_LEVELS.map(level => ({ value: level, label: t(`mcp.level.${level}`) }))} onChange={level => setDraft(current => ({ ...current, levels: { ...current.levels, [area.id]: level } }))} />
                  </CalmeRow>
                ))}
              </div>
            ))}
            <div className="ndc-notif-group">
              <h4 className="nd-type-label">{t('mcp.private')}</h4>
              {MCP_PRIVATE.map(kind => (
                <CalmeRow key={kind} label={t(`mcp.private.${kind}`)} info={t(`mcp.private.${kind}.hint`)}>
                  <Switch label={t(`mcp.private.${kind}`)} checked={draft.shows.includes(kind)} onChange={on => setDraft(current => ({ ...current, shows: MCP_PRIVATE.filter(item => (item === kind ? on : current.shows.includes(item))) }))} />
                </CalmeRow>
              ))}
            </div>
            {error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{t(error)}</p>}
          </form>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}

/** Where NasDash answers AIs, from this browser's point of view. */
export const aiAddress = () => (typeof window === 'undefined' ? '' : `${window.location.origin}/api/mcp`);

/** The key, once: what to copy, and where most applications want it. */
function KeyDialog({ name, secret, onClose }: { name: string; secret: string; onClose: () => void }) {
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
