import React, { useState } from 'react';
import { useI18n } from '@/i18n/I18nProvider';
import { WIDGET_CATALOG, WIDGET_GROUP_ORDER, type WidgetCatalogEntry } from '@/lib/widgets/catalog';
import { connectedTo, isWidgetInUse } from '@/lib/inUse';
import { useConfig } from '@/hooks/useConfig';
import { usePages } from '@/providers/PagesProvider';
import { ChevronRight } from 'lucide-react';
import { CalmeHeading, CalmeInfo } from '../shared/CalmeControls';
import { matches, SettingsSearch } from '../shared/SettingsSearch';
import { WidgetIcon } from '@/components/shared/WidgetIcon';

interface LibraryTabProps {
  setActiveTab: (tabId: string) => void;
}

/**
 * Overview of every widget type and where it is used. Widgets are added,
 * hidden and removed directly on pages in edit mode, and set up there too. A
 * type has a page here only for what is general: true of every widget of the
 * type, and neither in the widget's own settings nor in the integrations.
 */
export function LibraryTab({ setActiveTab }: LibraryTabProps) {
  const { t } = useI18n();
  const { pages } = usePages();
  const { config } = useConfig();
  const [query, setQuery] = useState('');

  const label = (entry: WidgetCatalogEntry) => (entry.settingsTab === 'widget-services' ? t('settings.services.nav') : t(entry.nameKey));
  const usage = (type: string) => pages.filter(page => page.widgets.some(widget => widget.type === type && !widget.hidden));

  // A widget is found by its name, what it does, its group or a page it is on.
  // Those nothing connected here can feed are left out, unless they are looked for or have options of their own.
  const connected = connectedTo(config);
  const listed = (entry: WidgetCatalogEntry) => query.trim() !== '' || !!entry.settingsTab || usage(entry.type).length > 0 || isWidgetInUse(entry.type, connected);
  const found = WIDGET_GROUP_ORDER.flatMap(group => WIDGET_CATALOG.filter(entry => entry.group === group && !entry.internal && listed(entry)
    && matches(query, label(entry), t(entry.descriptionKey), entry.type, t(`pages.library.group.${group}`), ...usage(entry.type).map(page => t(page.name)))));
  // First those with options of their own here; the others are set up in the widget itself or by their connection.
  const general = found.filter(entry => entry.settingsTab), others = found.filter(entry => !entry.settingsTab);
  const row = (entry: WidgetCatalogEntry) => {
    const pagesUsing = usage(entry.type);
    const content = (
      <>
        <span className="ndc-lib-icon"><WidgetIcon type={entry.type} /></span>
        <span className="ndc-lib-name">{label(entry)}<CalmeInfo text={t(entry.descriptionKey)} /></span>
        <span className="ndc-lib-pages">
          {pagesUsing.length
            ? pagesUsing.map(page => <span key={page.id} className="ndc-tag ndc-tag--page">{t(page.name)}</span>)
            : <span className="ndc-lib-unused">{t('settings.calme.notUsed')}</span>}
        </span>
        {entry.settingsTab && <ChevronRight size={15} className="ndc-lib-chevron" aria-hidden="true" />}
      </>
    );
    return entry.settingsTab
      ? <button key={entry.type} type="button" className="ndc-lib-row" onClick={() => setActiveTab(entry.settingsTab!)}>{content}</button>
      : <div key={entry.type} className="ndc-lib-row">{content}</div>;
  };
  return (
    <div className="ndc-set-page">
      <SettingsSearch value={query} onChange={setQuery} label={t('settings.search.widgets')} placeholder={t('settings.search.widgetsPlaceholder')} />
      {!found.length && <p className="ndc-page-search-empty">{t('settings.search.none', { query: query.trim() })}</p>}
      {general.length > 0 && <section className="ndc-set-block"><CalmeHeading info={t('settings.library.generalHint')}>{t('settings.library.general')}</CalmeHeading>{general.map(row)}</section>}
      {others.length > 0 && <section className="ndc-set-block"><CalmeHeading info={t('settings.library.othersHint')}>{t('settings.library.others')}</CalmeHeading>{others.map(row)}</section>}
    </div>
  );
}
