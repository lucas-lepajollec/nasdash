'use client';

import React from 'react';
import { tidy } from '@/components/ai/words';
import type { AiNoteAnswer } from '@/app/api/widgets/ai-note/route';
import { CalmeField } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Choices';
import { StatusDot } from '@/components/ui/Parts';
import { WidgetLoading, WidgetState } from '@/components/ui/WidgetState';
import { pick, useWidgetData, WidgetSettingsButton } from '@/components/widgets/content/kit';
import { useRelativeTime } from '@/components/widgets/content/relativeTime';
import { useConfig } from '@/hooks/useConfig';
import { useHidden } from '@/hooks/useHidden';
import { useI18n } from '@/i18n/I18nProvider';
import type { WidgetSettings } from '@/lib/pages/types';
import { CalmeWidget } from '../calme';

const SIZES = ['normal', 'large'] as const;

/** What an assistant wrote last (`write_note`): its sentences, then what stands out. Words only, never a link nor a mark. */
export default function CalmeAiNote({ widgetId, settings, editMode, isVisible, onUpdateSettings }: { widgetId: string; settings: WidgetSettings; editMode: boolean; isVisible: boolean; onUpdateSettings: (settings: WidgetSettings) => void }) {
  const { t } = useI18n();
  const { user, config } = useConfig();
  const { hideIn } = useHidden();
  const { openAiAccess } = useOpenSettings();
  const ago = useRelativeTime();
  const { data } = useWidgetData<AiNoteAnswer>('/api/widgets/ai-note', widgetId, { assistant: settings.assistant ?? null }, { refreshMs: 30_000, isVisible });
  const admin = user?.role === 'admin', title = t('widget.ai-note.name'), size = pick(settings.size, SIZES, 'normal'), note = data?.note, say = (text: string) => hideIn(tidy(data?.example ? t(text) : text));
  return (
    <CalmeWidget title={title} editMode={editMode}>
      {editMode && (
        <WidgetSettingsButton title={t('widgets.settingsOf', { name: title })} settings={settings} onSave={onUpdateSettings}>
          {(draft, change) => (
            <>
              <CalmeField label={t('widgets.aiNote.assistant')}><CustomSelect ariaLabel={t('widgets.aiNote.assistant')} value={typeof draft.assistant === 'string' ? draft.assistant : ''} options={[{ value: '', label: t('widgets.aiNote.latest') }, ...(data?.assistants ?? []).map(item => ({ value: item.id, label: item.name }))]} onChange={value => change({ assistant: value || null })} /></CalmeField>
              <CalmeField label={t('widgets.aiNote.size')}><Segmented label={t('widgets.aiNote.size')} value={pick(draft.size, SIZES, 'normal')} options={SIZES.map(value => ({ value, label: t(`widgets.aiNote.size.${value}`) }))} onChange={value => change({ size: value === 'normal' ? null : value })} /></CalmeField>
            </>
          )}
        </WidgetSettingsButton>
      )}
      {!data ? <WidgetLoading rows={[40, 20, 20]} /> : note ? (
        <div className={`ndw-ai-note is-${size}`}>
          <p>{say(note.text)}</p>
          {note.points.length > 0 && (
            <ul>{note.points.map((point, index) => <li key={index}><StatusDot state={point.state} /><span><strong>{say(point.text)}</strong>{point.detail && <small>{say(point.detail)}</small>}</span></li>)}</ul>
          )}
          <footer>{[note.name, ago(note.at)].join(' · ')}</footer>
        </div>
      ) : <WidgetState title={t('widgets.aiNote.empty')} text={admin ? t(config?.aiAccess ? 'widgets.aiNote.emptyText' : 'widgets.aiNote.off') : undefined}>{admin && !data.assistants?.length && <Button size="s" onClick={openAiAccess}>{t('mcp.connect')}</Button>}</WidgetState>}
    </CalmeWidget>
  );
}
