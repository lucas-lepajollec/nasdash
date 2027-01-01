'use client';

import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';
import { firstFreePlacement, insertWidget, newWidgetInstance, placementProblem, updateWidget } from '@/lib/pages/operations';
import { WIDGET_CATALOG, WIDGET_GROUP_ORDER, type WidgetCatalogEntry } from '@/lib/widgets/catalog';
import { usePages } from '@/providers/PagesProvider';
import { Emoji } from '../shared/Emoji';
import { useVisibleCategories } from '@/hooks/useVisibleCategories';
import { useWidgetName, type LibraryTarget } from './PageView';
import type { WidgetSettings } from '@/lib/pages/types';
import { OptionCard } from '@/components/ui/Choices';
import { SearchField } from '@/components/ui/SearchField';
import { WidgetState } from '@/components/ui/WidgetState';
import { WidgetIcon } from '../shared/WidgetIcon';
import { IntegrationLogo } from '@/components/integrations/IntegrationLogo';
import { useOpenSettings } from '@/components/integrations/useOpenSettings';
import { integrationName, sectionOfType } from '@/integrations/sections';
import { connectedTo, isWidgetInUse, readsOf } from '@/lib/inUse';

/**
 * The widget library: the families on the left, their widgets on the right, and
 * a search through all of them. What reads something NasDash is not connected to
 * waits apart, under Discover, by what to connect (`src/lib/inUse.ts`). Clicking widgets selects them;
 * "Add" places them all at the first free spots of the page, then shows
 * them. Showing a hidden widget or creating a category acts at once.
 */

/** Scrolls to freshly added widgets (the first one) and highlights them briefly. */
function reveal(...widgetIds: string[]) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    widgetIds.forEach((widgetId, index) => {
      const node = document.querySelector<HTMLElement>(`[data-widget-id="${widgetId}"]`);
      if (!node) return;
      if (index === 0) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      node.classList.add('nd-page-widget--new');
      setTimeout(() => node.classList.remove('nd-page-widget--new'), 1600);
    });
  }));
}

/** A widget chosen in the library, waiting for "Add". */
interface Pick { key: string; entry: WidgetCatalogEntry; settings: WidgetSettings }

export function WidgetLibraryModal({ target, onClose }: { target: LibraryTarget; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { config, setCategoryModal } = useConfig();
  const { addIntegration, openAiAccess } = useOpenSettings();
  const { pages, getPage, applyToPage } = usePages();
  const dialogRef = useDialogAccessibility(onClose);
  const page = getPage(target.pageId);
  const [query, setQuery] = useState('');
  const [section, setSection] = useState<string>(target.section ?? 'all');
  const body = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<Pick[]>([]);
  const widgetName = useWidgetName();
  const visibleCategories = useVisibleCategories();
  const pagesDocument = useMemo(() => ({ pages: pages.map(candidate => getPage(candidate.id) ?? candidate) }), [getPage, pages]);

  if (!page) return null;
  const normalized = query.trim().toLocaleLowerCase();
  const matches = (text: string) => !normalized || text.toLocaleLowerCase().includes(normalized);

  const isPicked = (key: string) => picked.some(item => item.key === key);
  const toggle = (key: string, entry: WidgetCatalogEntry, settings: WidgetSettings = {}) => {
    setPicked(current => current.some(item => item.key === key) ? current.filter(item => item.key !== key) : [...current, { key, entry, settings }]);
  };

  /** Places every picked widget, one after the other, each at the first spot still free. */
  const addPicked = () => {
    const ids: string[] = [];
    let next = page;
    for (const { entry, settings } of picked) {
      if (placementProblem(pagesDocument, next, entry.type)) continue;
      const widget = newWidgetInstance(entry.type, settings, next);
      next = insertWidget(next, widget);
      ids.push(widget.id);
    }
    if (ids.length) applyToPage(page.id, current => ids.reduce((result, id) => insertWidget(result, next.widgets.find(widget => widget.id === id)!), current));
    onClose();
    reveal(...ids);
  };

  /** Shows a hidden widget again, at the first free spot. */
  const show = (widgetId: string) => {
    applyToPage(page.id, current => {
      const visible = current.widgets.filter(widget => !widget.hidden);
      return updateWidget(current, widgetId, widget => {
        const { hidden: _hidden, ...rest } = widget;
        void _hidden;
        return { ...rest, ...firstFreePlacement(visible, widget.w, widget.h) };
      });
    });
    onClose();
    reveal(widgetId);
  };

  const unavailable = (entry: WidgetCatalogEntry) => (
    placementProblem(pagesDocument, page, entry.type) ? t('pages.library.alreadyPlaced') : null
  );
  /** A widget allowed once can be picked once: a second one of its kind waits until the first is unpicked. */
  const blocked = (key: string, entry: WidgetCatalogEntry) => !isPicked(key) && (!!unavailable(entry)
    || ((entry.maxInstances !== undefined || entry.maxPerPage !== undefined) && picked.some(item => item.entry.type === entry.type)));


  const categoryEntry = WIDGET_CATALOG.find(entry => entry.type === 'service-category')!;
  const onThisPage = new Set(page.widgets.filter(widget => widget.type === 'service-category').map(widget => widget.settings.categoryId));
  // Secret categories are only offered while secret sections are revealed.
  const categories = visibleCategories
    .filter(category => matches(t(category.title)))
    .sort((a, b) => a.order - b.order);
  const connected = connectedTo(config);
  const offered = WIDGET_CATALOG.filter(entry => entry.type !== 'service-category' && !entry.internal);
  const groups = WIDGET_GROUP_ORDER.map(group => ({
    group,
    entries: offered.filter(entry => entry.group === group && isWidgetInUse(entry.type, connected) && matches(`${t(entry.nameKey)} ${t(entry.descriptionKey)}`)),
  })).filter(({ entries }) => entries.length > 0);
  // The others, by what would bring them to life: connecting one of these is enough.
  const either = new Intl.ListFormat(locale, { type: 'disjunction' });
  // Not a service to connect: the assistants, let in on a page of their own.
  const nameOf = (type: string) => (type === 'ai' ? t('mcp.title') : integrationName(type));
  const discover = new Map<string, { types: string[]; names: string; entries: WidgetCatalogEntry[] }>();
  for (const entry of WIDGET_GROUP_ORDER.flatMap(group => offered.filter(candidate => candidate.group === group && !isWidgetInUse(candidate.type, connected)))) {
    const types = readsOf(entry.type).filter(type => nameOf(type)), key = types.join();
    const names = either.format(types.map(type => nameOf(type)!));
    if (!matches(`${t(entry.nameKey)} ${t(entry.descriptionKey)} ${names}`)) continue;
    if (!discover.has(key)) discover.set(key, { types, names, entries: [] });
    discover.get(key)!.entries.push(entry);
  }
  const waiting = [...discover.values()].reduce((sum, { entries }) => sum + entries.length, 0);
  const connect = (type: string) => { onClose(); if (type === 'ai') openAiAccess(); else addIntegration(sectionOfType(type)); };
  const hidden = page.widgets.filter(widget => widget.hidden && matches(widgetName(widget)));
  // A search looks everywhere; otherwise one family at a time, or all of them.
  const shows = (id: string) => !!normalized || section === 'all' || section === id;
  /** Several families in sight: each under its name. Alone, its name is at the top. */
  const headed = !!normalized || section === 'all';
  const showCategories = (categories.length > 0 || !normalized) && shows('categories');
  const shownGroups = groups.filter(({ group }) => shows(group));
  const discovering = waiting > 0 && (!!normalized || section === 'discover');
  const sections = [
    { id: 'all', label: t('pages.library.group.all'), count: (normalized ? waiting : 0) + categories.length + groups.reduce((sum, { entries }) => sum + entries.length, 0) },
    { id: 'categories', label: t('pages.library.categoriesTitle'), count: categories.length },
    // Those with something to add here, even when a search leaves them empty: the list stays in place while typing.
    ...WIDGET_GROUP_ORDER.filter(group => offered.some(entry => entry.group === group && isWidgetInUse(entry.type, connected)))
      .map(group => ({ id: group as string, label: t(`pages.library.group.${group}`), count: groups.find(found => found.group === group)?.entries.length ?? 0 })),
    ...(offered.some(entry => !isWidgetInUse(entry.type, connected)) ? [{ id: 'discover', label: t('pages.library.discover'), count: waiting }] : []),
  ];
  const nameOfPick = ({ entry, settings }: Pick) => {
    const category = visibleCategories.find(candidate => candidate.id === settings.categoryId);
    return t(category?.title ?? entry.nameKey);
  };

  return createPortal(
    <div className="nd-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }} style={{ zIndex: 100000 }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="nd-library-title" tabIndex={-1} className="nd-modal nd-page-library nd-animate-in">
        <nav className="nd-page-library-nav" aria-label={t('pages.library.families')}>
          <h2 id="nd-library-title">{t('pages.library.title')}</h2>
          <SearchField className="nd-page-library-search" value={query} onChange={setQuery} label={t('pages.library.search')} placeholder={t('pages.library.searchShort')} autoFocus />
          <div className="nd-page-library-families">
            {sections.map(({ id, label, count }) => {
              const active = normalized ? id === 'all' : id === section;
              return (
                <button key={id} type="button" className={`ndc-settings-nav-item ${active ? 'is-active' : ''}`} aria-current={active || undefined} disabled={count === 0 && id !== 'all'} onClick={() => { setSection(id); setQuery(''); body.current?.scrollTo({ top: 0 }); }}>
                  <span>{label}</span><small>{count}</small>
                </button>
              );
            })}
          </div>
        </nav>
        <header className="nd-page-library-header">
          <strong>{normalized ? t('pages.library.results', { count: categories.length + hidden.length + waiting + groups.reduce((sum, { entries }) => sum + entries.length, 0) }) : sections.find(({ id }) => id === section)?.label}</strong>
          <IconButton label={t('Fermer')} size="m" onClick={onClose}><X /></IconButton>
        </header>

        <div ref={body} className="nd-page-library-body">
          {hidden.length > 0 && (normalized || section === 'all') && (
            <section className="nd-page-library-section">
              <h3>{t('pages.library.hiddenTitle')}</h3>
              <div className="nd-option-cards">
                {hidden.map(widget => (
                  <OptionCard key={widget.id} icon={<WidgetIcon type={widget.type} />} title={widgetName(widget)} detail={t('pages.widget.show')} onClick={() => show(widget.id)} />
                ))}
              </div>
            </section>
          )}

          {showCategories && (
            <section className="nd-page-library-section">
              {headed && <h3>{t('pages.library.categoriesTitle')}</h3>}
              <div className="nd-option-cards">
                {categories.map(category => (
                  <OptionCard
                    key={category.id}
                    icon={<Emoji emoji={category.emoji} />}
                    title={<>{t(category.title)}{category.isSecret && <span className="ndc-tag" style={{ marginLeft: 6 }}>{t('pages.library.secret')}</span>}</>}
                    detail={onThisPage.has(category.id) ? t('pages.library.onThisPage') : t('pages.library.serviceCount', { count: category.services.length })}
                    picked={isPicked(`category:${category.id}`)}
                    disabled={blocked(`category:${category.id}`, categoryEntry)}
                    onClick={() => toggle(`category:${category.id}`, categoryEntry, { categoryId: category.id })}
                  />
                ))}
                <OptionCard
                  dashed
                  icon={<Plus />}
                  title={t('pages.library.newCategory')}
                  detail={t('pages.library.newCategoryHint')}
                  onClick={() => {
                    setCategoryModal({ open: true, placement: { pageId: page.id } });
                    onClose();
                  }}
                />
              </div>
            </section>
          )}

          {shownGroups.map(({ group, entries }) => (
            <section key={group} className="nd-page-library-section">
              {headed && <h3>{t(`pages.library.group.${group}`)}</h3>}
              <div className="nd-option-cards">
                {entries.map(entry => {
                  const detail = unavailable(entry) ?? t(entry.descriptionKey);
                  return (
                    <OptionCard
                      key={entry.type}
                      icon={<WidgetIcon type={entry.type} />}
                      title={<>{t(entry.nameKey)}{entry.experimental && <span className="nd-page-library-badge">{t('pages.library.experimental')}</span>}</>}
                      detail={<span title={detail}>{detail}</span>}
                      picked={isPicked(entry.type)}
                      disabled={blocked(entry.type, entry)}
                      onClick={() => toggle(entry.type, entry)}
                    />
                  );
                })}
              </div>
            </section>
          ))}

          {discovering && !normalized && <p className="nd-page-library-lead">{t('pages.library.discoverLead')}</p>}
          {discovering && [...discover.values()].map(({ types, names, entries }) => (
            <section key={names} className="nd-page-library-section">
              <div className="nd-page-library-connect">
                <span className="nd-page-library-logos" aria-hidden="true">{types.slice(0, 5).map(type => <IntegrationLogo key={type} id={type} size={22} />)}</span>
                <h3>{names}</h3>
                <Button size="s" aria-label={t('pages.library.connectNamed', { name: names })} onClick={() => connect(types[0])}>{t('pages.library.connect')}</Button>
              </div>
              <div className="nd-option-cards">
                {entries.map(entry => (
                  <OptionCard key={entry.type} icon={<WidgetIcon type={entry.type} />} title={t(entry.nameKey)} detail={<span title={t(entry.descriptionKey)}>{t(entry.descriptionKey)}</span>} onClick={() => connect(types[0])} />
                ))}
              </div>
            </section>
          ))}
          {section === 'all' && !normalized && waiting > 0 && (
            <WidgetState title={t('pages.library.more', { count: waiting })} text={t('pages.library.moreHint')}><Button size="s" onClick={() => { setSection('discover'); body.current?.scrollTo({ top: 0 }); }}>{t('pages.library.discover')}</Button></WidgetState>
          )}

          {!showCategories && shownGroups.length === 0 && hidden.length === 0 && !discovering && (
            <WidgetState title={t('pages.library.noResult')}><Button size="s" onClick={() => setQuery('')}>{t('Effacer la recherche')}</Button></WidgetState>
          )}
        </div>

        {/* Under Discover there is nothing to add yet. */}
        {(section !== 'discover' || !!normalized || picked.length > 0) && <footer className="nd-page-library-footer">
          <div className="nd-page-library-picks">
            {picked.length === 0 ? <span>{t('pages.library.pickHint')}</span> : picked.map(item => (
              <Button key={item.key} size="s" title={t('pages.library.unpick', { name: nameOfPick(item) })} aria-label={t('pages.library.unpick', { name: nameOfPick(item) })} onClick={() => setPicked(current => current.filter(other => other.key !== item.key))}>{nameOfPick(item)}<X /></Button>
            ))}
          </div>
          <Button variant="primary" disabled={!picked.length} onClick={addPicked}>{picked.length > 1 ? t('pages.library.addMany', { count: picked.length }) : t('pages.library.add')}</Button>
        </footer>}
      </div>
    </div>,
    document.body,
  );
}
