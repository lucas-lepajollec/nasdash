'use client';

import React from 'react';
import { ArrowUpRight, BookOpen, Bug, ClipboardList, LifeBuoy, MessagesSquare, MousePointerClick, Plug, Rocket, Shield, Sparkles, Star, Wrench } from 'lucide-react';
import { useConfig } from '@/hooks/useConfig';
import { PROBLEM_SHORTCUT, requestProblemReport } from '@/components/shared/ProblemReporter';
import { requestProductTour } from '@/components/welcome/ProductTour';
import { requestNews } from '@/components/welcome/WhatsNew';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { COMMUNITY } from '@/lib/news';
import type { UiLanguage } from '@/i18n/messages';
import { CalmeHeading } from '../shared/CalmeControls';

const DOCS = 'https://docs.nasdash.lucas-homelab.fr';
const DOCS_HOST = new URL(DOCS).host;

/** A page of the documentation, in the interface language. */
export function docsUrl(language: UiLanguage, page = ''): string {
  return `${DOCS}/${language}/docs${page ? `/${page}` : ''}`;
}

const TOPICS = [
  { id: 'start', icon: Rocket, page: 'getting-started' },
  { id: 'guide', icon: BookOpen, page: 'guide' },
  { id: 'integrations', icon: Plug, page: 'integrations' },
  { id: 'operations', icon: Wrench, page: 'operations' },
  { id: 'security', icon: Shield, page: 'operations/security' },
  { id: 'troubleshooting', icon: LifeBuoy, page: 'operations/troubleshooting' },
] as const;

/** Help: the main topics of the documentation, and where to report a problem. */
export function HelpTab() {
  const { t, language } = useI18n();
  const { config, setSettingsModal } = useConfig();
  return (
    <div className="ndc-set-page">
      <section className="ndc-set-block">
        <CalmeHeading>{t('tour.help.title')}</CalmeHeading>
        <div className="ndc-help-grid">
          <button
            type="button"
            className="ndc-help-card"
            onClick={() => { setSettingsModal({ open: false }); window.setTimeout(requestProductTour, 250); }}
          >
            <span className="ndc-help-icon"><MousePointerClick size={16} /></span>
            <span className="ndc-help-text">
              <span className="ndc-help-title">{t('tour.help.replay')}</span>
              <span className="ndc-help-desc">{t('tour.help.replayHint')}</span>
            </span>
          </button>
          <button type="button" className="ndc-help-card" onClick={() => { setSettingsModal({ open: false }); window.setTimeout(requestNews, 250); }}>
            <span className="ndc-help-icon"><Sparkles size={16} /></span>
            <span className="ndc-help-text"><span className="ndc-help-title">{t('help.news')}</span><span className="ndc-help-desc">{t('help.newsDesc')}</span></span>
          </button>
          {config?.demoMode && (
            <a className="ndc-help-card" href={inSameLanguage('/login?setup')}>
              <span className="ndc-help-icon"><Rocket size={16} /></span>
              <span className="ndc-help-text">
                <span className="ndc-help-title">{t('tour.help.firstStart')}</span>
                <span className="ndc-help-desc">{t('tour.help.firstStartHint')}</span>
              </span>
            </a>
          )}
        </div>
      </section>
      <section className="ndc-set-block">
        <CalmeHeading info={t('help.docsHint')}>{t('help.docs')}</CalmeHeading>
        <div className="ndc-help-grid">
          {TOPICS.map(topic => {
            const Icon = topic.icon;
            return (
              <a key={topic.id} className="ndc-help-card" href={docsUrl(language, topic.page)} target="_blank" rel="noopener noreferrer">
                <span className="ndc-help-icon"><Icon size={16} /></span>
                <span className="ndc-help-text">
                  <span className="ndc-help-title">{t(`help.${topic.id}`)}</span>
                  <span className="ndc-help-desc">{t(`help.${topic.id}Desc`)}</span>
                </span>
                <ArrowUpRight size={13} className="ndc-help-arrow" aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </section>
      <section className="ndc-set-block">
        <CalmeHeading>{t('help.more')}</CalmeHeading>
        <div className="ndc-help-grid">
          <button
            type="button"
            className="ndc-help-card"
            onClick={() => { setSettingsModal({ open: false }); window.setTimeout(requestProblemReport, 250); }}
          >
            <span className="ndc-help-icon"><ClipboardList size={16} /></span>
            <span className="ndc-help-text">
              <span className="ndc-help-title">{t('report.title')}</span>
              <span className="ndc-help-desc">{t('report.helpDesc', { shortcut: PROBLEM_SHORTCUT })}</span>
            </span>
          </button>
          <a className="ndc-help-card" href={COMMUNITY.bug} target="_blank" rel="noopener noreferrer">
            <span className="ndc-help-icon"><Bug size={16} /></span>
            <span className="ndc-help-text"><span className="ndc-help-title">{t('help.issue')}</span><span className="ndc-help-desc">{t('help.issueDesc')}</span></span>
            <ArrowUpRight size={13} className="ndc-help-arrow" aria-hidden="true" />
          </a>
          <a className="ndc-help-card" href={COMMUNITY.forum} target="_blank" rel="noopener noreferrer">
            <span className="ndc-help-icon"><MessagesSquare size={16} /></span>
            <span className="ndc-help-text"><span className="ndc-help-title">{t('help.forum')}</span><span className="ndc-help-desc">{t('help.forumDesc')}</span></span>
            <ArrowUpRight size={13} className="ndc-help-arrow" aria-hidden="true" />
          </a>
          <a className="ndc-help-card" href={COMMUNITY.repository} target="_blank" rel="noopener noreferrer">
            <span className="ndc-help-icon"><Star size={16} /></span>
            <span className="ndc-help-text"><span className="ndc-help-title">{t('news.star')}</span><span className="ndc-help-desc">{t('help.starDesc')}</span></span>
            <ArrowUpRight size={13} className="ndc-help-arrow" aria-hidden="true" />
          </a>
          <a className="ndc-help-card" href={docsUrl(language)} target="_blank" rel="noopener noreferrer">
            <span className="ndc-help-icon"><BookOpen size={16} /></span>
            <span className="ndc-help-text"><span className="ndc-help-title">{t('help.allDocs')}</span><span className="ndc-help-desc">{DOCS_HOST}</span></span>
            <ArrowUpRight size={13} className="ndc-help-arrow" aria-hidden="true" />
          </a>
        </div>
      </section>
    </div>
  );
}
