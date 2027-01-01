'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AiJoin, AiQuestion } from '@/components/ai/AiAnswer';
import { AiRequestLine } from '@/components/ai/AiRequests';
import { useAiRequests, useShowsRequests } from '@/components/ai/useAiRequests';
import { StatusDot } from '@/components/ui/Parts';
import { useI18n } from '@/i18n/I18nProvider';
import { CalmeWidget } from '../calme';

/** What the assistants wait for. The first question is answered in place where there is room, in its window otherwise. */
export default function CalmeAiRequests({ editMode, isVisible }: { editMode: boolean; isVisible: boolean }) {
  const { t } = useI18n();
  const { requests } = useAiRequests();
  // On screen, and not further down the page: the cards over it give way then.
  const box = useRef<HTMLDivElement>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const observer = new IntersectionObserver(entries => setSeen(entries.at(-1)!.isIntersecting), { threshold: 0.2 });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  useShowsRequests(isVisible && seen);
  const first = requests.find(request => request.kind !== 'deed');
  return (
    <CalmeWidget title={t('widget.ai-requests.name')} editMode={editMode} aside={requests.length ? String(requests.length) : undefined}>
      <div ref={box}>{requests.length ? (
        <div className="ndw-ai-requests">
          {requests.map(request => {
            const line = <AiRequestLine key={request.id} request={request} className="ndw-ai-request" />;
            if (request !== first) return line;
            const Form = request.kind === 'join' ? AiJoin : AiQuestion;
            return <React.Fragment key={request.id}><div className="ndw-ai-form" data-no-widget-drag><Form request={request} /></div><div className="ndw-ai-instead">{line}</div></React.Fragment>;
          })}
        </div>
      ) : <p className="ndw-ai-nothing"><StatusDot state="ok" />{t('widgets.aiRequests.none')}</p>}</div>
    </CalmeWidget>
  );
}
