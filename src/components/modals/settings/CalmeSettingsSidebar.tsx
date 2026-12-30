'use client';

import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useI18n } from '@/i18n/I18nProvider';
import { WIDGET_CATALOG } from '@/lib/widgets/catalog';
import { SETTINGS_INDEX } from './searchIndex';
import { SearchField } from '@/components/ui/SearchField';

export interface CalmeSettingsSection {
  id: string;
  group: string;
  label: string;
  description?: string;
  /** Sub-sections (one per widget) live under this entry and only show in search results. */
  parent?: string;
  icon?: string;
}

/**
 * The settings sections of the Calme style, in their groups. Tab ids are the
 * historical ones, so links from widgets ("Configure") keep working. Widget
 * sections come from the catalogue: one per shared configuration.
 */
export function calmeSettingsSections(t: (key: string) => string): CalmeSettingsSection[] {
  const personal = t('settings.calme.groupPersonal');
  const dashboard = t('settings.calme.groupDashboard');
  const system = t('settings.calme.groupSystem');
  const widgetsLabel = t('settings.calme.widgetsNav');
  const widgetSections = WIDGET_CATALOG
    .filter((entry, index, all) => entry.settingsTab && all.findIndex(other => other.settingsTab === entry.settingsTab) === index)
    .map(entry => ({
      id: entry.settingsTab!,
      group: dashboard,
      parent: 'library',
      label: entry.settingsTab === 'widget-services' ? t('settings.services.nav') : t(entry.nameKey),
      description: t(entry.descriptionKey),
      icon: entry.icon,
    }));
  return [
    { id: 'apparence', group: personal, label: t('settings.calme.appearance'), description: t('settings.calme.descAppearance') },
    { id: 'media', group: personal, label: t('settings.calme.media'), description: t('settings.calme.descMedia') },
    { id: 'mobile', group: personal, label: t('settings.calme.mobile'), description: t('settings.calme.descMobile') },
    { id: 'tabs-general', group: personal, label: t('settings.calme.navigation'), description: t('settings.calme.descNavigation') },
    { id: 'pages', group: dashboard, label: t('settings.calme.pages'), description: t('settings.calme.descPages') },
    { id: 'library', group: dashboard, label: widgetsLabel, description: t('settings.calme.descWidgets') },
    ...widgetSections,
    { id: 'integrations', group: system, label: t('integrations.title'), description: t('integrations.navDescription') },
    { id: 'notifications', group: system, label: t('notifications.title'), description: t('notifications.desc') },
    { id: 'ai-access', group: system, label: t('mcp.title'), description: t('mcp.desc') },
    { id: 'security', group: system, label: t('settings.calme.security'), description: t('settings.calme.descSecurity') },
    { id: 'tasks', group: system, label: t('settings.calme.tasks'), description: t('settings.calme.descTasks') },
    { id: 'developer', group: system, label: t('settings.calme.developer'), description: t('settings.calme.descDeveloper') },
    { id: 'help', group: system, label: t('settings.calme.help'), description: t('settings.calme.descHelp') },
  ];
}

export function useCalmeSettingsSections(): CalmeSettingsSection[] {
  const { t } = useI18n();
  return useMemo(() => calmeSettingsSections(t), [t]);
}

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const tokens = (value: string) => normalize(value).split(/[^a-z0-9]+/).filter(Boolean);

export interface OptionMatch { tab: string; label: string; section: string; score: number }

/**
 * The options a search finds (Settings → a row, a field or a heading): the
 * ones holding the most words of the query, in their label first. Short words
 * ("du", "of") count only when nothing else is typed.
 */
export function findOptions(query: string, sections: readonly CalmeSettingsSection[], t: (key: string) => string, limit = 12): OptionMatch[] {
  const all = normalize(query).split(/\s+/).filter(Boolean);
  const words = all.filter(word => word.length > 2).length ? all.filter(word => word.length > 2) : all;
  if (!words.length) return [];
  const sectionLabel = new Map(sections.map(section => [section.id, section.label]));
  const found: OptionMatch[] = [];
  for (const entry of SETTINGS_INDEX) {
    const section = sectionLabel.get(entry.tab);
    if (!section) continue;
    const label = t(entry.label);
    // Words are matched at their start: "ping" finds "Pings", not "mapping".
    const title = tokens(label);
    const text = tokens([label, ...entry.words.map(word => t(word)), section].join(' '));
    const inText = words.filter(word => text.some(token => token.startsWith(word))).length;
    if (!inText) continue;
    const inTitle = words.filter(word => title.some(token => token.startsWith(word))).length;
    found.push({ tab: entry.tab, label, section, score: inText * 2 + inTitle });
  }
  const best = Math.max(0, ...found.map(item => item.score));
  // Every word found somewhere beats a partial match: partial ones show only when nothing has them all.
  const complete = found.filter(item => item.score >= words.length * 2);
  return (complete.length ? complete : found.filter(item => item.score === best || item.score >= words.length))
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/** Opens on an option: once its section is shown, scrolls to it and marks it a moment. */
function revealOption(label: string) {
  const wanted = normalize(label.trim());
  let frames = 0;
  const look = () => {
    const root = document.querySelector('.nd-settings-content');
    const element = root && Array.from(root.querySelectorAll<HTMLElement>('.ndc-set-row-label, .ndc-field-label, .ndc-set-heading > h3'))
      .find(item => normalize(item.textContent ?? '').trim().startsWith(wanted));
    if (!element) { if (++frames < 60) requestAnimationFrame(look); return; }
    const target = element.closest<HTMLElement>('.ndc-set-row, .ndc-field-block, .ndc-set-heading') ?? element;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    target.classList.remove('ndc-found');
    void target.offsetWidth;
    target.classList.add('ndc-found');
    window.setTimeout(() => target.classList.remove('ndc-found'), 2200);
  };
  requestAnimationFrame(look);
}

export function CalmeSettingsSidebar({ sections, currentTab, setActiveTab, onClose }: {
  sections: CalmeSettingsSection[];
  currentTab: string;
  setActiveTab: (tab: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const needle = normalize(query.trim());
  const shown = needle
    ? sections.filter(section => normalize(`${section.label} ${section.description ?? ''} ${section.group}`).includes(needle))
    : sections.filter(section => !section.parent);
  const options = needle ? findOptions(query, sections, t) : [];
  const openOption = (option: OptionMatch) => { setActiveTab(option.tab); revealOption(option.label); };
  const activeId = sections.find(section => section.id === currentTab)?.parent ?? currentTab;
  const groups = shown.reduce<Array<{ name: string; items: CalmeSettingsSection[] }>>((all, section) => {
    const group = all.find(item => item.name === section.group);
    if (group) group.items.push(section);
    else all.push({ name: section.group, items: [section] });
    return all;
  }, []);

  return (
    <nav className="nd-settings-sidebar ndc-settings-nav" aria-label={t('Paramètres NasDash')}>
      <div className="ndc-settings-nav-top">
        <SearchField
          value={query}
          onChange={setQuery}
          onKeyDown={event => {
            if (event.key !== 'Enter') return;
            if (shown[0]) setActiveTab(shown[0].id);
            else if (options[0]) openOption(options[0]);
          }}
          label={t('settings.calme.search')}
        />
        <IconButton label={t('settings.calme.close')} size="m" className="nd-settings-sidebar-close-btn" onClick={onClose}><X /></IconButton>
      </div>
      <div className="ndc-settings-nav-groups">
        {groups.map(group => (
          <div key={group.name} className="ndc-settings-nav-group">
            <div className="ndc-settings-nav-label">{group.name}</div>
            {group.items.map(section => (
              <button
                key={section.id}
                type="button"
                className={`ndc-settings-nav-item ${activeId === section.id || currentTab === section.id ? 'is-active' : ''} ${section.parent ? 'ndc-settings-nav-item--sub' : ''}`}
                aria-current={currentTab === section.id ? 'page' : undefined}
                onClick={() => setActiveTab(section.id)}
              >
                {section.label}
              </button>
            ))}
          </div>
        ))}
        {options.length > 0 && (
          <div className="ndc-settings-nav-group">
            <div className="ndc-settings-nav-label">{t('settings.calme.searchOptions')}</div>
            {options.map(option => (
              <button key={`${option.tab}:${option.label}`} type="button" className="ndc-settings-nav-item ndc-settings-nav-option" onClick={() => openOption(option)}>
                <span className="ndc-settings-nav-option-label">{option.label}</span>
                <span className="ndc-settings-nav-option-section">{option.section}</span>
              </button>
            ))}
          </div>
        )}
        {groups.length === 0 && options.length === 0 && <div className="ndc-settings-nav-empty">{t('settings.calme.noResult')}</div>}
      </div>
    </nav>
  );
}
