'use client';

import React, { useId, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { CheckRow, Radio } from '@/components/ui/Checks';
import { Choices, moveChoice, OptionCard } from '@/components/ui/Choices';
import { Figure } from '@/components/ui/Parts';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useHidden } from '@/hooks/useHidden';
import { useI18n } from '@/i18n/I18nProvider';
import { MCP_PROFILES, profileLevels, startLimits, type McpChange, type McpProfile, type McpRequest } from '@/lib/mcp/areas';
import { ASK_LIMITS, isAnswered, type McpAnswer, type McpQuestion } from '@/lib/mcp/asks';
import { DialogPortal } from '@/widgets/devices/ColorDialog';
import { AiAccessEditor, type AiAccessDraft } from './AiAccessEditor';
import { PROFILE_ICONS } from './profileIcons';
import { useAiRequests } from './useAiRequests';
import { requestText, tidy } from './words';

const pictureUrl = (id: string) => `/api/mcp/pictures/${encodeURIComponent(id)}`;

/** What a change comes to, line by line: what will be there, what will not. */
export function AiChanges({ changes, most = 6 }: { changes: readonly McpChange[]; most?: number }) {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const [all, setAll] = useState(false), shown = all || changes.length <= most ? changes : changes.slice(0, most - 1);
  return (
    <ul className="nd-ai-changes">
      {shown.map((change, index) => (
        <li key={index} className={change.sign === '+' ? 'is-added' : change.sign === '-' ? 'is-removed' : 'is-moved'}>
          <span aria-hidden="true">{change.sign === '-' ? '−' : change.sign}</span>
          <span className="nd-sr-only">{t(change.sign === '+' ? 'mcp.change.added' : change.sign === '-' ? 'mcp.change.removed' : 'mcp.change.moved')}</span>
          {change.sign === '~' ? t('mcp.change.movedCount', { count: Number(change.text) }) : hideIn(t(change.text))}
        </li>
      ))}
      {shown.length < changes.length && <li><Button variant="link" onClick={() => setAll(true)}>{t('mcp.change.more', { count: changes.length - shown.length })}</Button></li>}
    </ul>
  );
}

/** One question, in whichever format it was asked. */
function QuestionField({ question, answer, onChange }: { question: McpQuestion; answer: McpAnswer; onChange: (answer: McpAnswer) => void }) {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const name = useId(), [other, setOther] = useState(!!answer.own && !answer.picked?.length);
  const picked = answer.picked ?? [], { options, number } = question;
  const write = (own: string, more: Partial<McpAnswer> = {}) => onChange({ ...answer, ...more, own: own || undefined });
  const words = (label: string, autoFocus = false) => <textarea className="nd-input nd-ai-words" aria-label={label} placeholder={label} value={answer.own ?? ''} maxLength={ASK_LIMITS.own} rows={options ? 1 : 3} autoFocus={autoFocus} data-no-widget-drag onChange={event => write(event.target.value)} />;
  if (number) {
    const value = answer.number ?? number.start, set = (next: number) => onChange({ number: Math.min(number.max, Math.max(number.min, Number(next.toFixed(6)))) });
    return (
      <div className="nd-ai-number" role="group" aria-label={question.ask}>
        <IconButton variant="soft" size="m" label={t('mcp.ask.less')} disabled={value <= number.min} onClick={() => set(value - number.step)}><Minus /></IconButton>
        <Figure value={value} unit={number.unit ? ` ${number.unit}` : undefined} />
        <IconButton variant="soft" size="m" label={t('mcp.ask.more')} disabled={value >= number.max} onClick={() => set(value + number.step)}><Plus /></IconButton>
      </div>
    );
  }
  if (!options) return words(t('mcp.ask.yourAnswer'));
  const choose = (label: string) => { setOther(false); onChange(question.several ? { ...answer, picked: picked.includes(label) ? picked.filter(item => item !== label) : [...picked, label] } : { picked: [label] }); };
  const line = (label: string, hint?: string) => <span className="nd-ai-option">{hideIn(label)}{label === question.advised && <span className="ndc-tag">{t('mcp.advised')}</span>}{hint && <small>{hideIn(hint)}</small>}</span>;
  if (options.some(option => option.picture) && !question.several) {
    return <Choices label={question.ask} frame="picture" min={96} value={picked[0]} onChange={choose} options={options.map(option => ({ value: option.label, name: option.label, preview: option.picture ? <img src={pictureUrl(option.picture)} alt="" /> : undefined }))} />;
  }
  return (
    <div className="nd-ai-options" role={question.several ? 'group' : 'radiogroup'} aria-label={question.ask}>
      {options.map(option => (question.several
        ? <CheckRow key={option.label} checked={picked.includes(option.label)} onChange={() => choose(option.label)}>{line(option.label, option.hint)}</CheckRow>
        : <Radio key={option.label} name={name} checked={!other && picked[0] === option.label} onSelect={() => choose(option.label)}>{line(option.label, option.hint)}</Radio>))}
      {question.own && !question.several && <Radio name={name} checked={other} onSelect={() => { setOther(true); onChange({ own: answer.own }); }}>{t('mcp.ask.other')}</Radio>}
      {question.own && (question.several || other) && words(t(question.several ? 'mcp.ask.addWords' : 'mcp.ask.yourAnswer'), other)}
    </div>
  );
}

/** The questions of one request, one at a time. `onDone` once it is sent, answered or passed. */
export function AiQuestion({ request, onDone }: { request: McpRequest; onDone?: () => void }) {
  const { t } = useI18n();
  const { hideIn } = useHidden();
  const ago = useRelativeTime();
  const { answer } = useAiRequests();
  const questions = request.questions ?? [], [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<McpAnswer[]>(() => questions.map(question => (question.advised ? { picked: [question.advised] } : question.number ? { number: question.number.start } : {})));
  const question = questions[at], last = at === questions.length - 1;
  if (!question) return null;
  const send = (agreed: boolean) => { onDone?.(); void answer(request.id, agreed, { answers }); };
  const count = answers.filter(isAnswered).length;
  return (
    <form className="nd-ai-question" onSubmit={event => { event.preventDefault(); if (last) send(true); else setAt(at + 1); }}>
      <div className="nd-ai-ask">
        <strong>{hideIn(tidy(question.ask))}</strong>
        <small>{[t('mcp.ask.from', { name: request.name }), questions.length > 1 ? t('mcp.ask.step', { at: at + 1, count: questions.length }) : ago(request.at)].join(' · ')}</small>
        {question.about && <p>{hideIn(tidy(question.about))}</p>}
      </div>
      <QuestionField key={at} question={question} answer={answers[at]} onChange={next => setAnswers(answers.map((item, index) => (index === at ? next : item)))} />
      <div className="nd-ai-question-foot">
        {at > 0 ? <Button size="s" onClick={() => setAt(at - 1)}>{t('mcp.ask.back')}</Button> : <Button size="s" onClick={() => send(false)}>{t('mcp.ask.pass')}</Button>}
        <Button size="s" variant="primary" type="submit" disabled={last ? count === 0 : false}>{t(last ? 'mcp.ask.send' : 'mcp.ask.next')}</Button>
      </div>
    </form>
  );
}

/** Someone with a good code: who it says it is, and what it may do from now on. */
export function AiJoin({ request, onDone }: { request: McpRequest; onDone?: () => void }) {
  const { t } = useI18n();
  const { answer } = useAiRequests();
  const [draft, setDraft] = useState<AiAccessDraft>({ name: request.name, levels: profileLevels('look', false), shows: [], rules: {}, limits: startLimits() });
  const [profile, setProfile] = useState<McpProfile>('look'), [fine, setFine] = useState(false);
  const choose = (next: McpProfile) => { setProfile(next); setDraft({ ...draft, levels: profileLevels(next, false), shows: [], rules: {} }); };
  const send = (agreed: boolean) => { onDone?.(); void answer(request.id, agreed, agreed ? { access: draft } : undefined); };
  return (
    <form className="nd-ai-question" onSubmit={event => { event.preventDefault(); send(true); }}>
      <div className="nd-ai-ask">
        <strong>{t('mcp.join.title', { name: request.name })}</strong>
        <small>{request.machine ? t('mcp.join.from', { machine: request.machine }) : t('mcp.join.unknown')}</small>
      </div>
      {fine ? <AiAccessEditor draft={draft} onChange={patch => setDraft(current => ({ ...current, ...patch }))} /> : (
        <div className="nd-option-cards nd-ai-profiles" role="radiogroup" aria-label={t('mcp.join.may')} onKeyDown={event => moveChoice(event)}>
          {MCP_PROFILES.map(item => (
            <OptionCard key={item} radio icon={PROFILE_ICONS[item]} picked={profile === item} onClick={() => choose(item)}
              title={<>{t(`mcp.profile.${item}`)}{item === 'look' && <span className="ndc-tag">{t('mcp.advised')}</span>}</>} detail={t(`mcp.profile.${item}.text`)} />
          ))}
        </div>
      )}
      <div className="nd-ai-question-foot">
        {!fine && <Button variant="link" onClick={() => setFine(true)}>{t('mcp.join.fine')}</Button>}
        <span className="nd-ai-question-gap" />
        <Button size="s" onClick={() => send(false)}>{t('mcp.request.decline')}</Button>
        <Button size="s" variant="primary" type="submit">{t('mcp.join.agree')}</Button>
      </div>
    </form>
  );
}

/** Answered in a window of its own: from a card, the bell, or a narrow widget. */
export function AiRequestDialog({ request, onClose }: { request: McpRequest; onClose: () => void }) {
  const { t } = useI18n();
  const title = request.kind === 'join' ? t('mcp.join.window') : t('mcp.ask.window'), Form = request.kind === 'join' ? AiJoin : AiQuestion;
  return (
    <DialogPortal onClose={onClose}>
      {ref => <CalmeDialog dialogRef={ref} label={requestText(request, t)} title={title} onClose={onClose} width={request.kind === 'join' ? 560 : 480} className="nd-ai-dialog" footer={null}><Form request={request} onDone={onClose} /></CalmeDialog>}
    </DialogPortal>
  );
}
