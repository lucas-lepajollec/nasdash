'use client';

import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Chip, Chips, moveChoice, OptionCard, Segmented, Tabs } from '@/components/ui/Choices';
import { Switch } from '@/components/ui/Checks';
import CustomSelect from '@/components/shared/CustomSelect';
import { Emoji } from '@/components/shared/Emoji';
import { CalmeHeading, CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { connectedTo } from '@/lib/inUse';
import { HOURLY, levelsOf, MCP_ACTIONS, MCP_AREAS, MCP_PRIVATE, MCP_PROFILES, MCP_SIGHTS, mayDo, profileLevels, profileOf, sees, startLimits, type McpAccess, type McpAction, type McpArea, type McpAreaId, type McpLevel, type McpRule, type McpSight } from '@/lib/mcp/areas';
import { PROFILE_ICONS } from './profileIcons';

export type AiAccessDraft = Pick<McpAccess, 'name' | 'levels' | 'shows' | 'rules' | 'limits'>;
export const newAccess = (): AiAccessDraft => ({ name: '', levels: profileLevels('look', false), shows: [], rules: {}, limits: startLimits() });
type Way = 'simple' | 'parts' | 'detail';
const DAY = 86_400_000, LASTS = [1, 7, 30, 90] as const;

/**
 * What one AI may see and do, at the depth its administrator wants: one choice
 * for everything, a level for each part, or every single thing on the page of
 * its part. The three show the same access; under each, what it comes to in
 * words, so that nobody has to guess what they accept.
 */
export function AiAccessEditor({ draft, onChange }: { draft: AiAccessDraft; onChange: (patch: Partial<AiAccessDraft>) => void }) {
  const { t } = useI18n();
  const { config } = useConfig();
  const connected = useMemo(() => connectedTo(config), [config]);
  // Set finer than one choice: opened where it can be seen.
  const [way, setWay] = useState<Way>(() => (profileOf(draft) ? 'simple' : Object.keys(draft.rules).length ? 'detail' : 'parts'));
  const here = useMemo(() => {
    const feeds = (types?: readonly string[]) => !types || types.some(type => connected.has(type));
    const areas = (MCP_AREAS as readonly McpArea[]).filter(area => feeds(area.reads));
    const known = new Set(areas.map(area => area.id));
    return { areas, sights: MCP_SIGHTS.filter(sight => known.has(sight.area) && feeds(sight.reads)), actions: (MCP_ACTIONS as readonly McpAction[]).filter(action => known.has(action.area) && feeds(action.reads)) };
  }, [connected]);
  return (
    <>
      <Tabs label={t('mcp.way')} value={way} onChange={setWay} options={(['simple', 'parts', 'detail'] as const).map(value => ({ value, label: t(`mcp.way.${value}`) }))} />
      {way === 'simple' && <Simple draft={draft} onChange={onChange} />}
      {way === 'parts' && <Parts draft={draft} onChange={onChange} here={here} />}
      {way === 'detail' && <Detail draft={draft} onChange={onChange} here={here} />}
      {way !== 'detail' && <Outcome draft={draft} here={here} />}
    </>
  );
}
interface Here { areas: readonly McpArea[]; sights: readonly McpSight[]; actions: readonly McpAction[] }
interface PartProps { draft: AiAccessDraft; onChange: (patch: Partial<AiAccessDraft>) => void }

function Simple({ draft, onChange }: PartProps) {
  const { t } = useI18n();
  const current = profileOf(draft), privately = current?.privately ?? draft.shows.length > 0;
  const choose = (profile: (typeof MCP_PROFILES)[number], shown: boolean) => onChange({ levels: profileLevels(profile, shown), shows: shown ? [...MCP_PRIVATE] : [], rules: {} });
  return (
    <section className="ndc-set-block ndc-ai-simple">
      <div className="nd-option-cards" role="radiogroup" aria-label={t('mcp.way.simple')} onKeyDown={event => moveChoice(event)}>
        {MCP_PROFILES.map(profile => (
          <OptionCard key={profile} radio icon={PROFILE_ICONS[profile]} picked={current?.profile === profile} onClick={() => choose(profile, privately)}
            title={<>{t(`mcp.profile.${profile}`)}{profile === 'look' && <span className="ndc-tag">{t('mcp.advised')}</span>}</>} detail={t(`mcp.profile.${profile}.text`)} />
        ))}
      </div>
      {!current && <p className="ndc-dialog-hint">{t('mcp.custom')}</p>}
      <CalmeRow label={t('mcp.privately')} info={t('mcp.privatelyHint')}><Switch label={t('mcp.privately')} checked={privately} onChange={on => choose(current?.profile ?? 'look', on)} /></CalmeRow>
    </section>
  );
}

/** The levels of a part, in words; a voice is given or not. */
function useLevelOptions() {
  const { t } = useI18n();
  return (id: McpAreaId) => levelsOf(id).map(value => ({ value, label: t(id === 'talk' && value === 'act' ? 'mcp.level.talk' : `mcp.level.${value}`) }));
}
const AreaIcon = ({ area }: { area: McpArea }) => <span className="ndc-access-icon" aria-hidden="true"><Emoji emoji={`lucide:${area.icon}`} forcedTheme="lucide" /></span>;

function Parts({ draft, onChange, here }: PartProps & { here: Here }) {
  const { t } = useI18n();
  const levelOptions = useLevelOptions();
  // A part set here is set whole: what was decided one by one in it is taken back.
  const setLevel = (area: McpAreaId, level: McpLevel) => onChange({ levels: { ...draft.levels, [area]: level }, rules: without(draft.rules, area) });
  return (
    <>
      <section className="ndc-set-block">
        <dl className="ndc-ai-outcome">{(['look', 'ask', 'act'] as const).map(level => <div key={level}><dt>{t(`mcp.level.${level}`)}</dt><dd>{t(`mcp.level.${level}.text`)}</dd></div>)}</dl>
      </section>
      {(['homelab', 'nasdash'] as const).map(group => (
        <section key={group} className="ndc-set-block">
          <CalmeHeading>{t(`mcp.group.${group}`)}</CalmeHeading>
          {here.areas.filter(area => area.group === group).map(area => {
            const id = area.id as McpAreaId, own = ownRules(draft.rules, id);
            return (
              <CalmeRow key={id} className="ndc-ai-area" info={t(`mcp.area.${id}.hint`)} value={own ? t('mcp.ownRules', { count: own }) : undefined} label={<><AreaIcon area={area} />{t(`mcp.area.${id}`)}</>}>
                <Segmented label={t(`mcp.area.${id}`)} value={draft.levels[id]} options={levelOptions(id)} onChange={level => setLevel(id, level)} />
              </CalmeRow>
            );
          })}
        </section>
      ))}
      <Private draft={draft} onChange={onChange} />
    </>
  );
}
const idsOf = (area: McpAreaId) => new Set<string>([...MCP_SIGHTS, ...MCP_ACTIONS].filter(item => item.area === area).map(item => item.id));
const without = (rules: Record<string, McpRule>, area: McpAreaId) => { const ids = idsOf(area); return Object.fromEntries(Object.entries(rules).filter(([id]) => !ids.has(id))); };
const ownRules = (rules: Record<string, McpRule>, area: McpAreaId) => { const ids = idsOf(area); return Object.keys(rules).filter(id => ids.has(id)).length; };

function Private({ draft, onChange }: PartProps) {
  const { t } = useI18n();
  return (
    <section className="ndc-set-block">
      <CalmeHeading info={t('mcp.privateHint')}>{t('mcp.private')}</CalmeHeading>
      {MCP_PRIVATE.map(kind => (
        <CalmeRow key={kind} label={t(`mcp.private.${kind}`)} info={t(`mcp.private.${kind}.hint`)}>
          <Switch label={t(`mcp.private.${kind}`)} checked={draft.shows.includes(kind)} onChange={on => onChange({ shows: MCP_PRIVATE.filter(item => (item === kind ? on : draft.shows.includes(item))) })} />
        </CalmeRow>
      ))}
    </section>
  );
}

/** Everything, on the page of its part: what is seen, what is done, then what bounds it all. */
function Detail({ draft, onChange, here }: PartProps & { here: Here }) {
  const { t } = useI18n();
  const levelOptions = useLevelOptions();
  const [open, setOpen] = useState<McpAreaId | 'private' | 'limits' | null>(null);
  const area = here.areas.find(item => item.id === open);
  const count = (id: string) => {
    const seen = here.sights.filter(sight => sight.area === id && sees(draft, sight)).length, ways = here.actions.filter(action => action.area === id).map(action => mayDo(draft, action));
    const asks = ways.filter(way => way === 'ask').length, acts = ways.filter(way => way === 'act').length;
    return [seen ? t('mcp.count.sees', { count: seen }) : id === 'talk' && acts ? '' : t('mcp.count.nothing'), asks ? t('mcp.count.asks', { count: asks }) : '', acts ? t('mcp.count.acts', { count: acts }) : ''].filter(Boolean).join(' · ');
  };
  const back = <Button variant="link" className="ndc-ai-back" onClick={() => setOpen(null)}><ChevronLeft />{t('mcp.allParts')}</Button>;
  if (open === 'private') return <>{back}<Private draft={draft} onChange={onChange} /></>;
  if (open === 'limits') return <>{back}<Limits draft={draft} onChange={onChange} /></>;
  if (area) {
    const id = area.id as McpAreaId, level = draft.levels[id];
    const rule = (item: string, value: McpRule) => onChange({ rules: { ...draft.rules, [item]: value } });
    const sights = here.sights.filter(sight => sight.area === id), actions = here.actions.filter(action => action.area === id);
    return (
      <>
        {back}
        <section className="ndc-set-block">
          <CalmeHeading info={t(`mcp.area.${id}.hint`)}>{t(`mcp.area.${id}`)}</CalmeHeading>
          <CalmeRow label={t('mcp.wholePart')} info={t('mcp.wholePartHint')} className="ndc-ai-area">
            <Segmented label={t('mcp.wholePart')} value={level} options={levelOptions(id)} onChange={value => onChange({ levels: { ...draft.levels, [id]: value }, rules: without(draft.rules, id) })} />
          </CalmeRow>
        </section>
        {sights.length > 0 && <section className="ndc-set-block">
          <CalmeHeading>{t('mcp.canSee')}</CalmeHeading>
          {sights.map(sight => {
            const closed = !!sight.needs && !draft.shows.includes(sight.needs);
            return (
              <CalmeRow key={sight.id} label={t(`mcp.tool.${sight.id}`)} value={closed ? t('mcp.needsPrivate', { kind: t(`mcp.private.${sight.needs}`) }) : undefined}>
                {closed ? <Button size="s" onClick={() => setOpen('private')}>{t('mcp.private')}</Button> : <Switch label={t(`mcp.tool.${sight.id}`)} checked={sees(draft, sight)} onChange={on => rule(sight.id, on ? 'look' : 'never')} />}
              </CalmeRow>
            );
          })}
        </section>}
        {actions.length > 0 && (
          <section className="ndc-set-block">
            <CalmeHeading>{t('mcp.canDo')}</CalmeHeading>
            {actions.map(action => {
              const ways = (['never', 'ask', 'act'] as const).filter(way => (way !== 'act' || !action.always) && (way !== 'ask' || action.area !== 'talk'));
              return (
                <CalmeRow key={action.id} className="ndc-ai-area" label={t(`mcp.action.${action.id}`)} value={action.always ? t('mcp.alwaysAsked') : undefined}>
                  <Segmented label={t(`mcp.action.${action.id}`)} value={mayDo(draft, action)} options={ways.map(way => ({ value: way, label: t(`mcp.do.way.${way}`) }))} onChange={way => rule(action.id, way)} />
                </CalmeRow>
              );
            })}
          </section>
        )}
      </>
    );
  }
  const line = (id: McpAreaId | 'private' | 'limits', label: React.ReactNode, note: string) => (
    <button key={id} type="button" className="ndc-lib-row ndc-ai-part" onClick={() => setOpen(id)}><span className="ndc-lib-name">{label}</span><span className="ndc-lib-pages">{note}</span><ChevronRight size={15} className="ndc-lib-chevron" aria-hidden="true" /></button>
  );
  const limits = draft.limits;
  return (
    <>
      {(['homelab', 'nasdash'] as const).map(group => (
        <section key={group} className="ndc-set-block">
          <CalmeHeading>{t(`mcp.group.${group}`)}</CalmeHeading>
          {here.areas.filter(item => item.group === group).map(item => line(item.id as McpAreaId, <><AreaIcon area={item} />{t(`mcp.area.${item.id}`)}</>, count(item.id)))}
        </section>
      ))}
      <section className="ndc-set-block">
        <CalmeHeading>{t('mcp.everywhere')}</CalmeHeading>
        {line('private', t('mcp.private'), draft.shows.length ? draft.shows.map(kind => t(`mcp.private.${kind}`)).join(' · ') : t('mcp.hidden'))}
        {line('limits', t('mcp.limits'), [t('mcp.hourly.value', { count: limits.hourly }), limits.until ? t('mcp.until.short') : '', limits.keepOff.length ? t('mcp.keepOff.count', { count: limits.keepOff.length }) : ''].filter(Boolean).join(' · '))}
      </section>
      <Never />
    </>
  );
}

function Limits({ draft, onChange }: PartProps) {
  const { t, locale } = useI18n();
  const [name, setName] = useState('');
  const { limits } = draft, set = (patch: Partial<typeof limits>) => onChange({ limits: { ...limits, ...patch } });
  const add = () => { const wanted = name.trim(); if (wanted && !limits.keepOff.some(item => item.toLowerCase() === wanted.toLowerCase())) set({ keepOff: [...limits.keepOff, wanted] }); setName(''); };
  const [now] = useState(() => Date.now());
  return (
    <section className="ndc-set-block">
      <CalmeHeading>{t('mcp.limits')}</CalmeHeading>
      <CalmeRow label={t('mcp.until')} info={t('mcp.untilHint')} value={limits.until ? t(limits.until > now ? 'mcp.until.on' : 'mcp.until.over', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(limits.until) }) : undefined}>
        <span className="ndc-ai-select"><CustomSelect ariaLabel={t('mcp.until')} value={limits.until ? 'kept' : ''} options={[{ value: '', label: t('mcp.until.never') }, ...(limits.until ? [{ value: 'kept', label: t('mcp.until.date') }] : []), ...LASTS.map(days => ({ value: String(days), label: t('mcp.until.days', { count: days }) }))]} onChange={value => { if (value !== 'kept') set({ until: value ? Date.now() + Number(value) * DAY : undefined }); }} /></span>
      </CalmeRow>
      <CalmeRow label={t('mcp.hourly')} info={t('mcp.hourlyHint')}><Segmented label={t('mcp.hourly')} value={String(limits.hourly)} options={HOURLY.map(value => ({ value: String(value), label: String(value) }))} onChange={value => set({ hourly: Number(value) })} /></CalmeRow>
      <CalmeRow stacked label={t('mcp.keepOff')} info={t('mcp.keepOffHint')}>
        <form className="ndc-ai-keep" onSubmit={event => { event.preventDefault(); add(); }}>
          <input className="nd-input" aria-label={t('mcp.keepOff')} value={name} maxLength={80} placeholder={t('mcp.keepOff.placeholder')} onChange={event => setName(event.target.value)} />
          <Button type="submit" disabled={!name.trim()}>{t('Ajouter')}</Button>
        </form>
        {limits.keepOff.length > 0 && <Chips label={t('mcp.keepOff')}>{limits.keepOff.map(item => <Chip key={item} onRemove={() => set({ keepOff: limits.keepOff.filter(other => other !== item) })} removeLabel={t('mcp.keepOff.remove', { name: item })}>{item}</Chip>)}</Chips>}
      </CalmeRow>
    </section>
  );
}

const Never = () => { const { t } = useI18n(); return <p className="ndc-ai-never"><strong>{t('mcp.never')}</strong> {t('mcp.neverText')}</p>; };

/** What it all comes to, in words. */
function Outcome({ draft, here }: { draft: AiAccessDraft; here: Here }) {
  const { t } = useI18n();
  const by = (way: 'ask' | 'act') => here.actions.filter(action => mayDo(draft, action) === way).map(action => t(`mcp.action.${action.id}`));
  const parts = here.areas.filter(area => here.sights.some(sight => sight.area === area.id && sees(draft, sight))).map(area => t(`mcp.area.${area.id}`));
  const hidden = MCP_PRIVATE.filter(kind => !draft.shows.includes(kind)).map(kind => t(`mcp.private.${kind}`));
  const acts = by('act'), asks = by('ask');
  const line = (title: string, items: string[], none: string) => <div><dt>{title}</dt><dd>{items.length ? items.join(', ') : none}</dd></div>;
  return (
    <section className="ndc-set-block">
      <CalmeHeading>{t('mcp.outcome')}</CalmeHeading>
      <dl className="ndc-ai-outcome">
        {line(t('mcp.outcome.sees'), parts, t('mcp.outcome.nothing'))}
        {line(t('mcp.outcome.hides'), hidden, t('mcp.outcome.nothing'))}
        {line(t('mcp.outcome.acts'), acts, t('mcp.outcome.nothing'))}
        {line(t('mcp.outcome.asks'), asks, acts.length ? t('mcp.outcome.nothing') : t('mcp.outcome.noAction'))}
      </dl>
      <Never />
    </section>
  );
}
