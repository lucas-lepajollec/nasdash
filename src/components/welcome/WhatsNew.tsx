'use client';

import React from 'react';
import { ArrowUpRight, ChevronRight, MessagesSquare, Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import { Emoji } from '@/components/shared/Emoji';
import { useI18n } from '@/i18n/I18nProvider';
import { COMING, COMMUNITY, type News } from '@/lib/news';
import { DialogPortal } from '@/widgets/devices/ColorDialog';

/** What a new version brings, in a few lines, then a word about the project. Shown once after an update (`src/app/page.tsx`). */
export function WhatsNew({ news, onOpen, onClose }: { news: News; onOpen: (settings: string) => void; onClose: () => void }) {
  const { t, locale } = useI18n();
  const title = t('news.title', { version: news.version.replace(/\.0$/, '') });
  const coming = new Intl.ListFormat(locale, { type: 'unit', style: 'short' }).format(COMING.map(id => t(`news.next.${id}`)));
  return (
    <DialogPortal onClose={onClose}>
      {ref => (
        <CalmeDialog dialogRef={ref} label={title} title={title} subtitle={t('news.subtitle')} onClose={onClose} width={520} className="nd-news"
          start={<a className="nd-news-all" href={COMMUNITY.changes} target="_blank" rel="noopener noreferrer">{t('news.all')}<ArrowUpRight aria-hidden="true" /></a>}
          footer={<Button variant="primary" data-dialog-autofocus onClick={onClose}>{t('news.done')}</Button>}>
          <ul className="nd-news-list">
            {news.items.map(({ id, icon, settings }) => {
              const words = <><Emoji emoji={`lucide:${icon}`} forcedTheme="lucide" className="nd-news-icon" /><span><strong>{t(`news.${id}.title`)}</strong><span>{t(`news.${id}.text`)}</span></span></>;
              return <li key={id}>{settings ? <button type="button" className="nd-news-item" onClick={() => onOpen(settings)}>{words}<ChevronRight className="nd-news-go" aria-hidden="true" /></button> : <div className="nd-news-item">{words}</div>}</li>;
            })}
          </ul>
          <p className="nd-news-next"><strong>{t('news.next')}</strong> {coming}.</p>
          <div className="nd-news-project">
            <p>{t('news.project')}</p>
            <span>
              <Button size="s" href={COMMUNITY.forum} target="_blank" rel="noopener noreferrer"><MessagesSquare />{t('news.forum')}</Button>
              <Button size="s" href={COMMUNITY.repository} target="_blank" rel="noopener noreferrer"><Star />{t('news.star')}</Button>
            </span>
          </div>
        </CalmeDialog>
      )}
    </DialogPortal>
  );
}

/** Shows it again (Settings → Help). */
export function requestNews() { window.dispatchEvent(new Event('nasdash:news')); }
