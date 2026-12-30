'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { AiAccessDialog, aiAddress, type AiAccessDraft } from '@/components/ai/AiAccessDialog';
import { CopyCommand } from '@/components/shared/CopyCommand';
import { Button, IconButton } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checks';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';
import { useShowMore } from '@/components/widgets/content/kit';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useI18n } from '@/i18n/I18nProvider';
import { MCP_AREAS, type McpAccess, type McpSettings } from '@/lib/mcp/areas';
import ConfirmModal from '../../ConfirmModal';
import { CalmeHeading, CalmeRow } from '../shared/CalmeControls';

type Answer = McpSettings & { demo?: 'own' | 'shared'; added?: { id: string; key: string } };
const URL = '/api/mcp/settings', LOG_SHOWN = 12;

/** Which AIs may ask NasDash about the installation (MCP), what each may see, and what they asked. */
export function AiAccessTab() {
  const { t } = useI18n();
  const ago = useRelativeTime();
  const { data, mutate } = useSWR<Answer>(URL, async (url: string) => { const response = await fetch(url); if (!response.ok) throw new Error(String(response.status)); return await response.json() as Answer; }, { refreshInterval: 15_000 });
  const [editing, setEditing] = useState<{ access?: McpAccess } | null>(null);
  const [removing, setRemoving] = useState<McpAccess | null>(null);
  const [error, setError] = useState('');
  const [log, more] = useShowMore(data?.log ?? [], LOG_SHOWN);
  if (!data) return <div className="ndc-set-page"><div className="ndc-empty"><span className="nd-spinner" aria-hidden="true" /></div></div>;

  /** Throws the message to show. */
  const put = async (body: Record<string, unknown>): Promise<Answer> => {
    const response = await fetch(URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const answer = await response?.json().catch(() => null) as Answer & { error?: string } | null;
    if (!response?.ok || !answer) throw new Error(answer?.error ?? 'widgets.error.network');
    await mutate({ ...answer, added: undefined }, { revalidate: false });
    return answer;
  };
  const change = (body: Record<string, unknown>, now: Partial<Answer>) => {
    setError('');
    void mutate({ ...data, ...now }, { revalidate: false });
    void put(body).catch((reason: Error) => { setError(reason.message); void mutate(); });
  };
  const save = async (draft: AiAccessDraft) => {
    const access = editing?.access;
    const answer = await put(access ? { id: access.id, change: draft } : { add: draft });
    return answer.added?.key;
  };
  const sees = (access: McpAccess) => {
    const open = MCP_AREAS.filter(area => access.levels[area.id] !== 'none').length;
    return [access.usedAt ? t('mcp.used', { when: ago(access.usedAt) }) : t('mcp.neverUsed'), t('mcp.sees', { count: open, total: MCP_AREAS.length }), access.shows.length ? t('mcp.seesPrivate') : ''].filter(Boolean).join(' · ');
  };
  return (
    <div className="ndc-set-page ndc-int-page">
      <section className="ndc-set-block">
        {data.demo && <p className="ndc-dialog-hint">{t(data.demo === 'shared' ? 'mcp.demoShared' : 'mcp.demoOwn')}</p>}
        <CalmeRow label={t('mcp.enabled')} info={t('mcp.enabledHint')}><Switch label={t('mcp.enabled')} checked={data.enabled} onChange={enabled => change({ enabled }, { enabled })} /></CalmeRow>
        {!data.enabled && <p className="ndc-dialog-hint">{t('mcp.offText')}</p>}
        {error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{t(error)}</p>}
      </section>

      {data.enabled && <>
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.accessesHint')} action={data.accesses.length ? <Button size="s" onClick={() => setEditing({})}><Plus />{t('mcp.add')}</Button> : undefined}>{t('mcp.accesses')}</CalmeHeading>
          {data.accesses.length ? (
            <div className="ndc-int-rows">
              {data.accesses.map(access => (
                <div key={access.id} className={`ndc-int-row ${access.paused ? 'is-off' : ''}`}>
                  <span className="ndc-int-row-text"><span className="ndc-int-row-name">{access.name}</span><span className="ndc-int-row-details">{sees(access)}</span></span>
                  <span className="ndc-int-row-actions">
                    <IconButton label={t('mcp.edit', { name: access.name })} title={t('Modifier')} size="m" onClick={() => setEditing({ access })}><Pencil /></IconButton>
                    <IconButton label={t('mcp.remove', { name: access.name })} title={t('Supprimer')} size="m" tone="danger" onClick={() => setRemoving(access)}><Trash2 /></IconButton>
                  </span>
                  <Switch label={t('mcp.on', { name: access.name })} checked={!access.paused} onChange={on => change({ id: access.id, change: { paused: !on } }, { accesses: data.accesses.map(item => (item.id === access.id ? { ...item, paused: !on } : item)) })} />
                </div>
              ))}
            </div>
          ) : <WidgetState title={t('mcp.none')} text={t('mcp.noneText')}><Button size="s" onClick={() => setEditing({})}>{t('mcp.add')}</Button></WidgetState>}
        </section>
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.addressHint')}>{t('mcp.address')}</CalmeHeading>
          <CopyCommand command={aiAddress()} label={t('mcp.address.copy')} />
        </section>
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.logHint')}>{t('mcp.log')}</CalmeHeading>
          {log.length ? (
            <ul className="ndc-ai-log">
              {log.map((entry, index) => (
                <li key={`${entry.at}:${index}`}>
                  <StatusDot state={entry.outcome === 'ok' ? 'ok' : entry.outcome === 'refused' ? 'warn' : 'bad'} title={t(`mcp.outcome.${entry.outcome}`)} />
                  <span className="ndc-ai-log-what">{t(`mcp.tool.${entry.tool}`)}{entry.detail && <small>{entry.detail}</small>}</span>
                  <span className="ndc-ai-log-who">{[entry.name, ago(entry.at)].join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : <div className="ndc-int-empty">{t('mcp.logEmpty')}</div>}
          {more}
        </section>
      </>}

      {editing && <AiAccessDialog access={editing.access} onSave={save} onClose={() => setEditing(null)} />}
      <ConfirmModal isOpen={!!removing} onClose={() => setRemoving(null)} onConfirm={async () => { if (removing) await put({ remove: removing.id }); setRemoving(null); }} title={removing ? t('mcp.remove', { name: removing.name }) : ''} description={t('mcp.removeText')} />
    </div>
  );
}
