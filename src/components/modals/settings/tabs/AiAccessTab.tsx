'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { ChevronLeft, Pencil, Plus, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { AiAccessEditor, newAccess, type AiAccessDraft } from '@/components/ai/AiAccessEditor';
import { AiRequestLine } from '@/components/ai/AiRequests';
import { ConnectAgent } from '@/components/ai/ConnectAgent';
import { aiAddress, KeyDialog } from '@/components/ai/KeyDialog';
import { useAiRequests } from '@/components/ai/useAiRequests';
import { logText } from '@/components/ai/words';
import { CopyCommand } from '@/components/shared/CopyCommand';
import { Button, IconButton } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Checks';
import { Segmented } from '@/components/ui/Choices';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetState } from '@/components/ui/WidgetState';
import { useShowMore } from '@/components/widgets/content/kit';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useConfig } from '@/hooks/useConfig';
import { usePages } from '@/providers/PagesProvider';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { useHidden } from '@/hooks/useHidden';
import { MCP_ACTIONS, mayDo, profileOf, type McpAccess, type McpLogEntry, type McpSettings } from '@/lib/mcp/areas';
import ConfirmModal from '../../ConfirmModal';
import { CalmeHeading, CalmeRow } from '../shared/CalmeControls';

type Answer = McpSettings & { weights: Record<string, number>; demo?: 'own' | 'shared'; added?: { id: string; key: string }; pairing?: { code: string; until: number } };
const URL = '/api/mcp/settings', LOG_SHOWN = 12, NAMELESS = 'mcp.error.name';

/** Which AIs may ask NasDash about the installation (MCP), what each may see, and what they asked. */
export function AiAccessTab() {
  const { t, locale } = useI18n();
  const ago = useRelativeTime();
  const { data, mutate } = useSWR<Answer>(URL, async (url: string) => { const response = await fetch(url); if (!response.ok) throw new Error(String(response.status)); return await response.json() as Answer; }, { refreshInterval: 15_000 });
  const { hideIn } = useHidden();
  const { requests, look } = useAiRequests();
  /** The page of one access: saved as it changes, or only at the end for a new one. */
  const [editing, setEditing] = useState<{ id?: string; draft: AiAccessDraft } | null>(null);
  const [made, setMade] = useState<{ name: string; key: string } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [undoing, setUndoing] = useState<McpLogEntry | null>(null);
  const [removing, setRemoving] = useState<McpAccess | null>(null);
  const [error, setError] = useState('');
  const { refresh } = useConfig();
  const { refreshPages } = usePages();
  const [opened] = useState(() => Date.now());
  const [only, setOnly] = useState<'all' | 'acted'>('all');
  const [log, more] = useShowMore((data?.log ?? []).filter(entry => only === 'all' || entry.acted), LOG_SHOWN);
  if (!data) return <div className="ndc-set-page"><div className="ndc-empty"><span className="nd-spinner" aria-hidden="true" /></div></div>;

  /** Throws the message to show. */
  const put = async (body: Record<string, unknown>): Promise<Answer> => {
    const response = await fetch(URL, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    const answer = await response?.json().catch(() => null) as Answer & { error?: string } | null;
    if (!response?.ok || !answer) throw new Error(answer?.error ?? 'widgets.error.network');
    await mutate({ ...answer, added: undefined, pairing: undefined }, { revalidate: false });
    look();
    return answer;
  };
  const change = (body: Record<string, unknown>, now: Partial<Answer>) => {
    setError('');
    void mutate({ ...data, ...now }, { revalidate: false });
    void put(body).catch((reason: Error) => { setError(reason.message); void mutate(); });
  };
  const edit = (patch: Partial<AiAccessDraft>) => {
    if (!editing) return;
    setEditing({ ...editing, draft: { ...editing.draft, ...patch } });
    if (editing.id) change({ id: editing.id, change: patch }, { accesses: data.accesses.map(item => (item.id === editing.id ? { ...item, ...patch } : item)) });
  };
  const create = async () => {
    const draft = { ...editing!.draft, name: editing!.draft.name.trim() };
    if (!draft.name) { setError(NAMELESS); return; }
    setBusy(true); setError('');
    try { const { added } = await put({ add: draft }); if (added) { setMade({ name: draft.name, key: added.key }); setEditing(null); } }
    catch (reason) { setError((reason as Error).message); }
    setBusy(false);
  };
  const summary = (access: McpAccess) => {
    const profile = profileOf(access), over = access.limits.until !== undefined && access.limits.until < opened;
    const does = MCP_ACTIONS.some(action => action.area !== 'talk' && mayDo(access, action) !== 'never');
    return [over ? t('mcp.until.done') : profile ? t(`mcp.profile.${profile.profile}`) : t(does ? 'mcp.profile.customActs' : 'mcp.profile.custom'), access.machine ?? '', access.usedAt ? t('mcp.used', { when: ago(access.usedAt) }) : t('mcp.neverUsed'), data.weights[access.id] ? t('mcp.weight', { count: data.weights[access.id].toLocaleString(locale) }) : ''].filter(Boolean).join(' · ');
  };
  const problem = error && <p className="ndc-dialog-hint" role="alert" style={{ color: 'var(--nd-red)' }}>{t(error)}</p>;
  if (editing) {
    const { id, draft } = editing;
    return (
      <div className="ndc-set-page ndc-int-page ndc-ai-page">
        <Button variant="link" className="ndc-ai-back" onClick={() => { setEditing(null); setError(''); }}><ChevronLeft />{t('mcp.accesses')}</Button>
        <CalmeField label={t('settings.themes.name')} info={t('mcp.nameHint')} htmlFor="ai-access-name"><input id="ai-access-name" className="nd-input" defaultValue={draft.name} maxLength={60} placeholder={t('mcp.namePlaceholder')}
          onChange={id ? undefined : event => edit({ name: event.target.value })} onBlur={id ? event => { const name = event.target.value.trim(); if (name && name !== draft.name) edit({ name }); } : undefined} /></CalmeField>
        <AiAccessEditor draft={draft} onChange={edit} />
        {problem}
        {!id && <div className="ndc-ai-create"><Button onClick={() => { setEditing(null); setError(''); }}>{t('Annuler')}</Button><Button variant="primary" busy={busy} onClick={() => void create()}>{t('mcp.create')}</Button></div>}
      </div>
    );
  }
  return (
    <div className="ndc-set-page ndc-int-page">
      <section className="ndc-set-block">
        <div className="ndc-ai-careful" role="note"><TriangleAlert aria-hidden="true" /><div><strong>{t('mcp.careful')}</strong><p>{t('mcp.careful.text')}</p></div></div>
        {data.demo && <p className="ndc-dialog-hint">{t(data.demo === 'shared' ? 'mcp.demoShared' : 'mcp.demoOwn')}</p>}
        <CalmeRow label={t('mcp.enabled')} info={t('mcp.enabledHint')}><Switch label={t('mcp.enabled')} checked={data.enabled} onChange={enabled => { change({ enabled }, { enabled }); window.setTimeout(() => void refresh(), 400); }} /></CalmeRow>
        {!data.enabled && <p className="ndc-dialog-hint">{t('mcp.offText')}</p>}
        {problem}
      </section>

      {data.enabled && <>
        {requests.length > 0 && <section className="ndc-set-block"><CalmeHeading>{t('mcp.requests')}</CalmeHeading><div className="ndc-int-rows">{requests.map(request => <AiRequestLine key={request.id} request={request} className="ndc-int-row" />)}</div></section>}
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.accessesHint')} action={data.accesses.length ? <Button size="s" onClick={() => setConnecting(true)}><Plus />{t('mcp.connect')}</Button> : undefined}>{t('mcp.accesses')}</CalmeHeading>
          {data.accesses.length ? (
            <div className="ndc-int-rows">
              {data.accesses.map(access => (
                <div key={access.id} className={`ndc-int-row ${access.paused ? 'is-off' : ''}`}>
                  <span className="ndc-int-row-text"><span className="ndc-int-row-name">{access.name}</span><span className="ndc-int-row-details">{summary(access)}</span></span>
                  <span className="ndc-int-row-actions">
                    <IconButton label={t('mcp.edit', { name: access.name })} title={t('Modifier')} size="m" onClick={() => setEditing({ id: access.id, draft: access })}><Pencil /></IconButton>
                    <IconButton label={t('mcp.remove', { name: access.name })} title={t('Supprimer')} size="m" tone="danger" onClick={() => setRemoving(access)}><Trash2 /></IconButton>
                  </span>
                  <Switch label={t('mcp.on', { name: access.name })} checked={!access.paused} onChange={on => change({ id: access.id, change: { paused: !on } }, { accesses: data.accesses.map(item => (item.id === access.id ? { ...item, paused: !on } : item)) })} />
                </div>
              ))}
            </div>
          ) : <WidgetState title={t('mcp.none')} text={t('mcp.noneText')}><Button size="s" variant="primary" onClick={() => setConnecting(true)}>{t('mcp.connect')}</Button></WidgetState>}
        </section>
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.addressHint')}>{t('mcp.address')}</CalmeHeading>
          <CopyCommand command={aiAddress()} label={t('mcp.address.copy')} />
        </section>
        <section className="ndc-set-block">
          <CalmeHeading info={t('mcp.logHint')} action={data.log.some(entry => entry.acted) ? <Segmented size="s" label={t('mcp.log')} value={only} options={[{ value: 'all', label: t('mcp.log.all') }, { value: 'acted', label: t('mcp.log.acted') }]} onChange={setOnly} /> : undefined}>{t('mcp.log')}</CalmeHeading>
          {log.length ? (
            <ul className="ndc-ai-log">
              {log.map((entry, index) => (
                <li key={`${entry.at}:${index}`}>
                  <StatusDot state={entry.outcome === 'ok' ? 'ok' : entry.outcome === 'failed' ? 'bad' : 'warn'} title={t(`mcp.outcome.${entry.outcome}`)} />
                  <span className={`ndc-ai-log-what ${entry.acted ? 'is-deed' : ''}`}>{hideIn(logText(entry, t))}{(entry.outcome !== 'ok' || (entry.detail && !entry.acted)) && <small>{entry.outcome === 'ok' ? hideIn(entry.detail!) : t(`mcp.outcome.${entry.outcome}`)}</small>}</span>
                  {entry.undo && <IconButton label={t('mcp.undoNamed', { what: logText(entry, t) })} title={t('mcp.undo')} onClick={() => setUndoing(entry)}><Undo2 /></IconButton>}
                  <span className="ndc-ai-log-who">{[entry.name, ago(entry.at)].join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : <div className="ndc-int-empty">{t('mcp.logEmpty')}</div>}
          {more}
        </section>
      </>}

      {connecting && <ConnectAgent onClose={() => { setConnecting(false); void mutate(); }} onByHand={() => { setConnecting(false); setEditing({ draft: newAccess() }); }} pair={async () => { const { pairing } = await put({ pair: true }); return pairing ?? { code: 'DEMO-CODE', until: 0 }; }} />}
      {made && <KeyDialog name={made.name} secret={made.key} onClose={() => setMade(null)} />}
      <ConfirmModal isOpen={!!undoing} onClose={() => setUndoing(null)} onConfirm={async () => { if (undoing?.undo) { await put({ putBack: undoing.undo }).catch((reason: Error) => { throw new Error(t(reason.message)); }); await Promise.all([refresh(), refreshPages()]); } setUndoing(null); }} title={undoing ? t('mcp.undoNamed', { what: logText(undoing, t) }) : ''} description={t('mcp.undoText')} confirmLabel={t('mcp.undo')} cancelLabel={t('mcp.undoKeep')} tone="normal" />
      <ConfirmModal isOpen={!!removing} onClose={() => setRemoving(null)} onConfirm={async () => { if (removing) await put({ remove: removing.id }); setRemoving(null); }} title={removing ? t('mcp.remove', { name: removing.name }) : ''} description={t('mcp.removeText')} />
    </div>
  );
}
