'use client';

import { useCallback, useDeferredValue, useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { holdInnerScrolls } from '@/lib/scrollHold';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { ShellControlsContext, type ShellControls } from '@/components/layout/ShellControls';
import DemoExperience from '@/components/demo/DemoExperience';
import TabDock from '@/components/layout/TabDock';
import { MOBILE_QUERY, PageDots, usePageSwipe } from '@/components/layout/MobilePager';
import { useTabs } from '@/hooks/useTabs';
import { useConfig } from '@/hooks/useConfig';
import SettingsModal from '@/components/modals/SettingsModal';
import CalendarEventModal from '@/components/modals/CalendarEventModal';
import ViewEventModal from '@/components/modals/ViewEventModal';
import PerfMonitor from '@/components/shared/PerfMonitor';
import { ProblemReporter } from '@/components/shared/ProblemReporter';
import { recordPageShown } from '@/lib/problemReport';
import ServiceFormModal from '@/components/modals/ServiceFormModal';
import CategoryFormModal from '@/components/modals/CategoryFormModal';
import DeviceFormModal from '@/components/modals/DeviceFormModal';
import DockerActionFormModal from '@/components/modals/DockerActionFormModal';
import { HiddenContext, useHiddenChoice } from '@/hooks/useHidden';
import { useI18n } from '@/i18n/I18nProvider';
import { PageView, type LibraryTarget } from '@/components/pages/PageView';
import { NotificationToasts } from '@/components/notifications/NotificationToasts';
import { PageEditorBar } from '@/components/pages/PageEditorBar';
import { WidgetLibraryModal } from '@/components/pages/WidgetLibraryModal';
import { usePages } from '@/providers/PagesProvider';
import { PageFooter } from '@/components/layout/PageFooter';
import { insertWidget, newWidgetInstance, removeWidget } from '@/lib/pages/operations';
import { ProductTour, type TourPlace } from '@/components/welcome/ProductTour';
import { WhatsNew } from '@/components/welcome/WhatsNew';
import { NEWS, newsSince } from '@/lib/news';

export default function Shell() {
  const { t } = useI18n();
  const { activeTab, switchTab, tabs, ready } = useTabs();
  const {
    config, loading, configError, refresh,
    settingsModal, setSettingsModal, updateConfig,
    serviceModal, setServiceModal, addService, updateService, deleteService, uploadLogo,
    categoryModal, setCategoryModal, addCategory, updateCategory, deleteCategory,
    deviceModal, setDeviceModal, addDevice, updateDevice, deleteDevice,
    dockerActionModal, setDockerActionModal, addDockerAction, updateDockerAction, deleteDockerAction,
    showSecretSections, setShowSecretSections,
    user
  } = useConfig();

  const { pages, editing, startEditing, finishEditing, cancelEditing, getPage, applyToPage, applyToPages, loadError: pagesError } = usePages();
  const editMode = user?.role === 'admin' && editing;
  const toggleSecretSections = useCallback(() => setShowSecretSections(prev => !prev), [setShowSecretSections]);

  // A new installation's administrator goes through the first-run guide first (it can be skipped there).
  const setupPending = config?.settings?.setupPending === true && user?.role === 'admin' && !user.isAnonymous;
  useEffect(() => holdInnerScrolls(), []);
  useEffect(() => {
    if (setupPending) window.location.replace('/setup');
  }, [setupPending]);
  // The dashboard tour: once after the first-run guide (`/?tour`), again from Settings → Help.
  const [touring, setTouring] = useState(false);
  const isAdmin = user?.role === 'admin' && !user.isAnonymous;
  const pagesReady = pages.length > 0;
  useEffect(() => {
    if (!isAdmin || !pagesReady || setupPending) return;
    const url = new URL(window.location.href);
    let timer = 0;
    if (url.searchParams.has('tour')) {
      url.searchParams.delete('tour');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      // Once the widgets are drawn.
      timer = window.setTimeout(() => setTouring(true), 700);
    }
    const start = () => setTouring(true);
    window.addEventListener('nasdash:tour', start);
    return () => { window.clearTimeout(timer); window.removeEventListener('nasdash:tour', start); };
  }, [isAdmin, pagesReady, setupPending]);
  // After an update: what it brings, once the page is there, and never over something else.
  const unread = isAdmin && pagesReady && !setupPending && !config?.demoMode ? newsSince(config?.settings?.newsSeen) : undefined;
  const [askedNews, setAskedNews] = useState(false), [newsRead, setNewsRead] = useState(false);
  useEffect(() => {
    const show = () => setAskedNews(true);
    window.addEventListener('nasdash:news', show);
    return () => window.removeEventListener('nasdash:news', show);
  }, []);
  const news = askedNews ? NEWS[0] : unread && !newsRead && !touring && !editing && !settingsModal.open ? unread : undefined;
  const closeNews = () => {
    setAskedNews(false); setNewsRead(true);
    if (unread) void updateConfig({ type: 'settings', newsSeen: unread.version });
  };
  const [libraryTarget, setLibraryTarget] = useState<LibraryTarget | null>(null);
  // A page just created from the settings opens on the widget library.
  useEffect(() => {
    const open = (event: Event) => {
      const pageId = (event as CustomEvent<{ pageId?: string }>).detail?.pageId;
      if (pageId) setLibraryTarget({ pageId });
    };
    window.addEventListener('nasdash:add-widget', open);
    return () => window.removeEventListener('nasdash:add-widget', open);
  }, []);
  // The tour opens the real screens. It leaves edit mode only if it entered it: changes under way stay.
  const tourEdits = useRef(false);
  const showTourPlace = ({ edit, library, settings }: TourPlace) => {
    if (edit && !editing) { tourEdits.current = true; startEditing(); }
    if (!edit && tourEdits.current) { tourEdits.current = false; cancelEditing(); }
    setLibraryTarget(library ? { pageId: activeTab, section: library } : null);
    setSettingsModal(settings ? { open: true, targetTab: settings } : { open: false });
  };
  // Pages are mounted on first visit, then kept mounted to preserve their state.
  const [visitedPages, setVisitedPages] = useState<string[]>([]);
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [hidden, toggleHidden] = useHiddenChoice(), showSensitive = !hidden;
  if (activeTab && !visitedPages.includes(activeTab)) {
    // Derived during render: the first visit mounts the page once.
    setVisitedPages([...visitedPages, activeTab]);
  }

  useEffect(() => {
    if (!loading && ready && user && user.role !== 'admin' && user.allowedTabs && user.allowedTabs.length > 0) {
      if (!user.allowedTabs.includes(activeTab)) {
        const firstAllowed = user.allowedTabs.find(id => tabs.some(tab => tab.id === id));
        if (firstAllowed) {
          switchTab(firstAllowed);
        }
      }
    }
  }, [user, activeTab, switchTab, loading, ready]);

  const dockPosition = config?.settings?.dockPosition || 'left';
  const hiddenIds = config?.settings?.hiddenTabs || [];
  
  const sortedTabs = (() => {
    const savedOrder = config?.settings?.tabOrder || [];
    const savedSet = new Set(savedOrder);
    const newTabs = tabs.map(t => t.id).filter(id => !savedSet.has(id));
    const tabOrder = savedOrder.length > 0 ? [...savedOrder, ...newTabs] : tabs.map(t => t.id);

    const customIcons = config?.settings?.tabIcons || {};
    const sorted = [...tabs].sort((a, b) => {
      const idxA = tabOrder.indexOf(a.id);
      const idxB = tabOrder.indexOf(b.id);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
    
    let mapped = sorted.map(t => ({ ...t, icon: customIcons[t.id] !== undefined ? customIcons[t.id] : t.icon }));

    // Filter based on user allowedTabs
    if (user && user.role !== 'admin' && user.allowedTabs && user.allowedTabs.length > 0) {
      mapped = mapped.filter(t => user.allowedTabs!.includes(t.id));
    }
    
    return mapped;
  })();

  // Phone navigation: the visible pages, in dock order, reached by swiping or from the menu.
  const pagerTabs = sortedTabs.filter(tab => !hiddenIds.includes(tab.id));
  const [tabView, setTabView] = useState<HTMLDivElement | null>(null);
  const activeIndex = pagerTabs.findIndex(tab => tab.id === activeTab);
  const turnTo = usePageSwipe(tabView, {
    enabled: !editMode && pagerTabs.length > 1,
    activeTab,
    next: direction => activeIndex < 0 ? undefined : pagerTabs[activeIndex + direction]?.id,
    onTurn: switchTab,
  });
  // Phones: the pages on either side are mounted and laid out ahead of time,
  // out of sight, so a swipe brings in one that is ready. A page that becomes a
  // neighbour is mounted in the background: it never holds up the swipe itself.
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(MOBILE_QUERY);
    const update = () => setPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  // Computers: a page shown for the first time places its widgets out of
  // sight while the previous page stays, instead of an empty page for a moment.
  const [readyPages, setReadyPages] = useState<string[]>([]);
  const [shownTab, setShownTab] = useState(activeTab);
  const preparing = !phone && !!shownTab && shownTab !== activeTab && !readyPages.includes(activeTab);
  if (!preparing && shownTab !== activeTab) setShownTab(activeTab);
  const markReady = (id: string) => setReadyPages(current => current.includes(id) ? current : [...current, id]);
  useEffect(() => {
    if (!preparing) return;
    // Never longer than this: a page whose widgets keep loading shows anyway.
    const timer = window.setTimeout(() => markReady(activeTab), 800);
    return () => window.clearTimeout(timer);
  }, [activeTab, preparing]);
  useEffect(() => { recordPageShown(activeIndex); }, [activeIndex]);
  const besideIndex = useDeferredValue(activeIndex);
  const neighbours = phone && besideIndex >= 0 ? [pagerTabs[besideIndex - 1]?.id, pagerTabs[besideIndex + 1]?.id] : [];
  const sideOf = (id: string) => !phone || activeIndex < 0 ? undefined : pagerTabs[activeIndex + 1]?.id === id ? 1 : pagerTabs[activeIndex - 1]?.id === id ? -1 : undefined;

  if (configError && !config && !loading) return <main style={{ padding: 32 }}><p role="alert">{t(configError)}</p><Button onClick={() => void refresh()}>{t('Réessayer')}</Button></main>;

  if (loading || !ready || !config) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 36, height: 36, borderRadius: '50%',
              border: '3px solid var(--nd-card-border)',
              borderTopColor: 'var(--nd-accent)',
              animation: 'spin 0.8s linear infinite',
            }}
          />
          <span style={{ font: 'var(--nd-type-note-strong)', color: 'var(--nd-text-muted)' }}>
            {t("Chargement…")}
          </span>
        </div>
      </div>
    );
  }

  const title = config?.settings?.title || process.env.NEXT_PUBLIC_DASHBOARD_TITLE || 'NASDASH';

  const isDockHidden = config?.settings?.hideDock ?? false;

  // What the header widgets and the phone header act on: one search, one menu, the same buttons everywhere.
  const shellControls: ShellControls = {
    searchQuery,
    setSearchQuery,
    showSensitive,
    toggleSensitive: toggleHidden,
    editMode,
    toggleEdit: () => { if (editing) void finishEditing(); else startEditing(); },
    openSettings: (trigger) => {
      settingsTriggerRef.current = trigger ?? null;
      setSettingsModal({ open: true });
    },
    tabs: sortedTabs,
    activeTab,
    switchTab,
  };

  return (
    <HiddenContext.Provider value={hidden}>
    <ShellControlsContext.Provider value={shellControls}>
    <div className={`nd-shell ${isDockHidden ? 'nd-shell--dock-hidden' : `nd-shell--dock-${dockPosition}`}`}>
      {/* Dock — Tab switcher */}
      {!isDockHidden && (
        <TabDock
          tabs={sortedTabs}
          activeTab={activeTab}
          onSwitch={switchTab}
          position={dockPosition}
          editMode={editMode}
          hiddenIds={hiddenIds}
          onTogglePosition={async () => {
            const newPos = dockPosition === 'left' ? 'right' : 'left';
            await updateConfig({ type: 'settings', dockPosition: newPos });
            refresh();
          }}
        />
      )}

      {/* Main content area */}
      <div className="nd-shell-content">
        <h1 style={{ position: 'absolute', width: 1, height: 1, padding: 0, margin: -1, overflow: 'hidden', clip: 'rect(0, 0, 0, 0)', whiteSpace: 'nowrap', border: 0 }}>
          {title}
        </h1>
        <MobileHeader pageTabs={pagerTabs} />

        {pagesError && (
          <div className="nd-page-load-error" role="alert">{t('pages.loadError', { error: pagesError })}</div>
        )}

        {/* Every page, official or custom, is rendered by the same engine.
            Visited pages stay mounted (hidden) to preserve their state. */}
        <div className="nd-tab-view" ref={setTabView}>
          {tabs.filter(tab => tab.id === activeTab || visitedPages.includes(tab.id) || neighbours.includes(tab.id)).map(tab => (
            <div
              key={tab.id}
              data-active={activeTab === tab.id}
              data-side={sideOf(tab.id)}
              inert={sideOf(tab.id) !== undefined}
              className={`flex-1 ${sideOf(tab.id) ? 'nd-page-side' : ''}`}
              style={preparing && tab.id === activeTab
                ? { position: 'absolute', top: 0, left: 0, right: 0, visibility: 'hidden', pointerEvents: 'none' }
                : { display: (preparing ? shownTab : activeTab) === tab.id || sideOf(tab.id) ? 'block' : 'none' }}
            >
              <PageView
                pageId={tab.id}
                isVisible={activeTab === tab.id}
                isBeside={sideOf(tab.id) !== undefined}
                onRevealed={() => markReady(tab.id)}
                searchQuery={searchQuery}
                showSensitive={showSensitive}
                showSecretSections={showSecretSections}
                onToggleSecretSections={toggleSecretSections}
                onOpenLibrary={setLibraryTarget}
              />
            </div>
          ))}
        </div>
        {!editMode && <PageDots tabs={pagerTabs} activeTab={activeTab} onSwitch={turnTo} />}
        <PageFooter showSecretSections={showSecretSections} onToggleSecretSections={toggleSecretSections} />
      </div>

      {news && <WhatsNew news={news} onClose={closeNews} onOpen={tab => { closeNews(); setSettingsModal({ open: true, targetTab: tab }); }} />}
      {touring && <ProductTour onGo={showTourPlace} onClose={() => setTouring(false)} />}

      {settingsModal.open && user?.role === 'admin' && (
        <SettingsModal showSensitive={showSensitive} onClose={() => {
          setSettingsModal({ open: false });
        }} restoreFocus={() => {
          if (settingsTriggerRef.current?.isConnected) return settingsTriggerRef.current;
          return Array.from(document.querySelectorAll<HTMLButtonElement>('[data-settings-trigger="true"]'))
            .find(button => button.getClientRects().length > 0) ?? null;
        }} />
      )}

      {serviceModal.open && user?.role === 'admin' && (
        <ServiceFormModal
          service={serviceModal.service}
          categoryId={serviceModal.categoryId}
          onClose={() => setServiceModal({ open: false })}
          onSave={async (data: any) => {
            if (serviceModal.service) await updateService(serviceModal.service.id, data);
            else if (data.categoryId) await addService(data.categoryId, data);
            setServiceModal({ open: false });
          }}
          onDelete={serviceModal.service ? async (id: string) => { await deleteService(id); setServiceModal({ open: false }); } : undefined}
          onUploadLogo={uploadLogo}
          showSensitive={showSensitive}
        />
      )}

      {categoryModal.open && user?.role === 'admin' && (
        <CategoryFormModal
          category={categoryModal.category}
          onClose={() => setCategoryModal({ open: false })}
          onSave={async (data: any) => {
            if (categoryModal.category) await updateCategory(categoryModal.category.id, data);
            else {
              const created = await addCategory(data.title, data.emoji, data.isSecret, data.layout);
              const placement = categoryModal.placement;
              // A new category appears where it was requested, as a page widget.
              if (created && placement && editing) {
                applyToPage(placement.pageId, page => insertWidget(page, newWidgetInstance('service-category', { categoryId: created.id }, page)));
              }
            }
            setCategoryModal({ open: false });
          }}
          onDelete={categoryModal.category ? async (id: string) => {
            await deleteCategory(id);
            // Views of a deleted category disappear from the pages being edited.
            if (editing) {
              const affected = pages.filter(page => (getPage(page.id) ?? page).widgets.some(widget => widget.type === 'service-category' && widget.settings.categoryId === id));
              if (affected.length) {
                applyToPages(affected.map(page => page.id), drafts => drafts.map(draft => draft.widgets
                  .filter(widget => widget.type === 'service-category' && widget.settings.categoryId === id)
                  .reduce((current, widget) => removeWidget(current, widget.id), draft)));
              }
            }
            setCategoryModal({ open: false });
          } : undefined}
          showSecretSections={showSecretSections}
          showSensitive={showSensitive}
        />
      )}

      {deviceModal.open && user?.role === 'admin' && (
        <DeviceFormModal
          device={deviceModal.device}
          onClose={() => setDeviceModal({ open: false })}
          onSave={async (data: any) => {
            if (data.id) await updateDevice(data.id, data);
            else await addDevice(data);
            setDeviceModal({ open: false });
          }}
          onDelete={deviceModal.device ? async (id: string) => { await deleteDevice(id); setDeviceModal({ open: false }); } : undefined}
          showSensitive={showSensitive}
        />
      )}

      {dockerActionModal.open && user?.role === 'admin' && (
        <DockerActionFormModal
          action={dockerActionModal.action}
          onClose={() => setDockerActionModal({ open: false })}
          onSave={async (data: any) => {
            if (dockerActionModal.action) await updateDockerAction(dockerActionModal.action.id, data);
            else await addDockerAction(data);
          }}
          onDelete={dockerActionModal.action ? async (id: string) => { await deleteDockerAction(id); } : undefined}
        />
      )}

      <CalendarEventModal />
      <ViewEventModal />

      {/* Performance Monitor — petit bouton en bas à droite */}
      <PerfMonitor />
      {user?.role === 'admin' && <ProblemReporter />}

      {libraryTarget && user?.role === 'admin' && editing && (
        <WidgetLibraryModal key={libraryTarget.section} target={libraryTarget} onClose={() => setLibraryTarget(null)} />
      )}
      {user?.role === 'admin' && <PageEditorBar onAddWidget={() => setLibraryTarget({ pageId: activeTab })} />}
      {isAdmin && <NotificationToasts />}
      {config?.demoMode === true && <DemoExperience />}
    </div>
    </ShellControlsContext.Provider>
    </HiddenContext.Provider>
  );
}
