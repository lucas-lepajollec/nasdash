'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { RotateCcw } from 'lucide-react';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { usePages } from '@/providers/PagesProvider';
import { canViewWidget } from '@/lib/widgets/catalog';
import type { WidgetInstance } from '@/lib/pages/types';
import { commonLook, hasLook, NO_LOOK, patchedLook, pickedWidgets, previewLook, readLook, setLook, setPickedWidgets, subscribePicked, LOOK_KEYS, type LookPatch, type WidgetLook } from '@/lib/pages/look';
import { Button, IconButton } from '@/components/ui/Button';
import { useWidgetName } from './PageView';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { Chip, Chips, Segmented, Swatch, moveChoice } from '@/components/ui/Choices';
import { CalmeInfo, CalmeSlider } from '../modals/settings/shared/CalmeControls';

const ACCENTS = ['#5fd3e6', '#7ea8f8', '#9d8cff', '#ef7c8e', '#e9b44c', '#5fd49a'];
/** Whole looks in one press; every value they do not name goes back to Appearance. */
const PRESETS = {
  general: {},
  glass: { opacity: 0.45, blur: 16 },
  bare: { opacity: 0, blur: 0, outline: false, softEdges: 0 },
  solid: { opacity: 1, blur: 0 },
} satisfies Record<string, WidgetLook>;

/**
 * Edit mode: dresses one or several widgets apart from the others. The widgets
 * are chosen on the page itself; a slider shows its effect while it moves and
 * is one undoable step once released.
 */
export function WidgetLookPanel() {
  const { editing } = usePages();
  const ids = useSyncExternalStore(subscribePicked, pickedWidgets, () => null);
  useEffect(() => { if (!editing) setPickedWidgets(null); }, [editing]);
  useEffect(() => () => setPickedWidgets(null), []);
  return editing && ids ? <Panel ids={ids} /> : null;
}

function Panel({ ids }: { ids: readonly string[] }) {
  const { t } = useI18n();
  const { user, config } = useConfig();
  const { activePageId, getPage, applyToPage } = usePages();
  const page = getPage(activePageId);
  const all = useMemo(() => (page?.widgets ?? []).filter(widget => !widget.hidden && canViewWidget(user, widget.type)), [page?.widgets, user]);
  const widgets = useMemo(() => all.filter(widget => ids.includes(widget.id)), [all, ids]);
  const own = useMemo(() => all.filter(widget => hasLook(readLook(widget.settings))), [all]);
  const nameOf = useWidgetName();
  const none = !widgets.length;
  const settings = config?.settings;
  const accent = /^#[0-9a-f]{6}$/i.test(settings?.accentColor ?? '') ? settings!.accentColor! : 'var(--nd-accent)';

  // Another page is shown: its widgets are chosen afresh.
  const shownPage = useRef(activePageId);
  useEffect(() => { if (shownPage.current !== activePageId) { shownPage.current = activePageId; setPickedWidgets([]); } }, [activePageId]);
  const commit = (patch: LookPatch) => applyToPage(activePageId, current => setLook(current, ids, patch));
  const back = (list: readonly WidgetInstance[]) => applyToPage(activePageId, current => setLook(current, list.map(widget => widget.id), NO_LOOK));
  const preview = (patch: LookPatch) => {
    for (const widget of widgets) {
      const element = document.querySelector<HTMLElement>(`.nd-page-widget[data-widget-id="${CSS.escape(widget.id)}"]`);
      if (element) previewLook(element, patchedLook(readLook(widget.settings), patch));
    }
  };

  const head = (key: keyof WidgetLook, label: string, value: string, own: boolean, info?: string) => (
    <div className="nd-look-row-head">
      <span>{label}</span>{info && <CalmeInfo text={info} />}
      <small>{value}</small>
      {own && <IconButton label={t('pages.look.follow')} size="xs" onClick={() => commit({ [key]: null })}><RotateCcw /></IconButton>}
    </div>
  );
  const slider = (key: 'opacity' | 'blur' | 'radius' | 'softEdges', label: string, general: number, max: number, step: number, format: (value: number) => string, info?: string) => {
    const { value, mixed } = commonLook(widgets, key);
    const own = mixed || value !== undefined;
    return <LookSlider key={key} {...{ label, max, step, format, own }} value={value ?? general}
      head={shown => head(key, label, mixed && shown === null ? t('pages.look.mixed') : own || shown !== null ? format(shown ?? value ?? general) : t('pages.look.general', { value: format(general) }), own, info)}
      onPreview={next => preview({ [key]: next })} onCommit={next => commit({ [key]: next })} />;
  };
  const outline = commonLook(widgets, 'outline');
  const color = commonLook(widgets, 'accent');
  const dressed = widgets.some(widget => hasLook(readLook(widget.settings)));
  const type = widgets[0]?.type;
  const matches = (preset: WidgetLook) => !none && widgets.every(widget => { const look = readLook(widget.settings); return LOOK_KEYS.every(key => look[key] === preset[key]); });
  const off = (value: number) => (value === 0 ? t('settings.calme.off') : `${value} px`);

  return (
    <FloatingPanel title={t('pages.look.title')} note={none ? t('pages.look.pick') : t(widgets.length === 1 ? 'pages.look.one' : 'pages.look.count', { count: widgets.length })} onClose={() => setPickedWidgets(null)}
      footer={dressed ? <Button block onClick={() => commit(NO_LOOK)}><RotateCcw />{t('pages.look.reset')}</Button>
        : none && own.length > 1 && <Button block onClick={() => back(own)}><RotateCcw />{t('pages.look.resetAll')}</Button>}>
      <Chips label={t('pages.look.select')}>
        <Chip onClick={() => setPickedWidgets(all.map(widget => widget.id))}>{t('pages.look.all')}</Chip>
        <Chip disabled={none} onClick={() => setPickedWidgets(all.filter(widget => widgets.some(other => other.type === widget.type)).map(widget => widget.id))}>{t('pages.look.sameType')}</Chip>
        <Chip disabled={none} onClick={() => setPickedWidgets([])}>{t('pages.look.nobody')}</Chip>
      </Chips>
      {none && (own.length === 0 ? <p className="ndc-dialog-hint">{t('pages.look.allFollow')}</p> : (
        <div className="nd-look-row">
          <div className="nd-look-row-head"><span>{t('pages.look.ownTitle')}</span></div>
          <ul className="nd-look-own">
            {own.map(widget => {
              const label = shownTitle(widget.id) || nameOf(widget);
              return (
                <li key={widget.id}>
                  <Button variant="quiet" size="s" title={t('pages.look.pickNamed', { name: label })} onClick={() => setPickedWidgets([widget.id])}><span>{label}</span></Button>
                  <IconButton label={t('pages.look.resetNamed', { name: label })} title={t('pages.look.reset')} onClick={() => back([widget])}><RotateCcw /></IconButton>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {!none && <div className="nd-look-rows" key={`${type}`}>
        <Segmented
          label={t('pages.look.presets')}
          size="s"
          value={(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).find(name => matches(PRESETS[name])) ?? ''}
          options={(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map(name => ({ value: name as string, label: t(`pages.look.preset.${name}`) }))}
          onChange={name => commit({ ...NO_LOOK, ...PRESETS[name as keyof typeof PRESETS] })}
        />
        {slider('opacity', t('settings.calme.opacity'), settings?.cardOpacity === undefined || settings.cardOpacity === 0.8 ? 1 : settings.cardOpacity, 1, 0.05, value => `${Math.round(value * 100)} %`)}
        {slider('blur', t('settings.calme.blur'), settings?.surfaceBlur ?? 0, 24, 1, off, t('pages.look.blurHint'))}
        {slider('radius', t('settings.calme.radius'), settings?.borderRadius === undefined || settings.borderRadius === 12 ? 6 : settings.borderRadius, 32, 1, value => `${value} px`)}
        {slider('softEdges', t('settings.calme.softEdges'), settings?.softEdges ?? 0, 20, 1, off)}
        <div className="nd-look-row">
          {head('outline', t('settings.calme.outlines'), outline.mixed ? t('pages.look.mixed') : outline.value === undefined ? t('pages.look.general', { value: settings?.hideOutlines ? t('pages.look.without') : t('pages.look.with') }) : '', outline.mixed || outline.value !== undefined)}
          <Segmented
            label={t('settings.calme.outlines')}
            value={outline.mixed || outline.value === undefined ? '' : outline.value ? 'on' : 'off'}
            options={[{ value: 'on', label: t('pages.look.with') }, { value: 'off', label: t('pages.look.without') }]}
            onChange={value => commit({ outline: value === 'on' })}
          />
        </div>
        <div className="nd-look-row">
          {head('accent', t('settings.calme.accent'), color.mixed ? t('pages.look.mixed') : color.value ? color.value.toUpperCase() : t('pages.look.asDashboard'), color.mixed || color.value !== undefined)}
          <div className="nd-swatches" role="radiogroup" aria-label={t('settings.calme.accent')} onKeyDown={event => moveChoice(event)}>
            <Swatch color={`conic-gradient(from 45deg, ${accent} 0 50%, color-mix(in srgb, currentColor 18%, transparent) 0)`} label={t('pages.look.asDashboard')} checked={!color.mixed && !color.value} reachable={!ACCENTS.includes(color.value ?? '')} onSelect={() => commit({ accent: null })} />
            {ACCENTS.map(item => <Swatch key={item} color={item} label={item} checked={!color.mixed && color.value === item} onSelect={() => commit({ accent: item })} />)}
            <FreeColor value={color.value ?? '#5fd3e6'} label={t('devices.look.custom')} onPreview={next => preview({ accent: next })} onCommit={next => commit({ accent: next })} />
          </div>
        </div>
      </div>}
    </FloatingPanel>
  );
}

/** A widget as the page names it: some have a title of their own, other than their name in the library. */
const shownTitle = (id: string) => document.querySelector(`.nd-page-widget[data-widget-id="${CSS.escape(id)}"] :is(.ndc-title-edit, .ndc-title-input)`)?.textContent?.trim();

/** Shows its effect while it moves, and keeps it once released. */
function LookSlider({ label, value, max, step, format, own, head, onPreview, onCommit }: {
  label: string; value: number; max: number; step: number; format: (value: number) => string; own: boolean;
  head: (shown: number | null) => React.ReactNode; onPreview: (value: number) => void; onCommit: (value: number) => void;
}) {
  const [moving, setMoving] = useState<number | null>(null);
  return (
    <div className={`nd-look-row ${own || moving !== null ? '' : 'is-general'}`}>
      {head(moving)}
      <CalmeSlider label={label} value={moving ?? value} min={0} max={max} step={step} format={format}
        onChange={next => { setMoving(next); onPreview(next); }}
        onCommit={next => { if (moving === null) return; setMoving(null); onCommit(next); }} />
    </div>
  );
}

/** Any colour, with the browser's own picker: seen while choosing, kept when it closes. */
function FreeColor({ value, label, onPreview, onCommit }: { value: string; label: string; onPreview: (color: string) => void; onCommit: (color: string) => void }) {
  const field = useRef<HTMLInputElement>(null);
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; });
  // The browser's `change`, sent once when the picker closes (React's is sent at every move).
  useEffect(() => {
    const input = field.current;
    const done = () => { if (input) commit.current(input.value); };
    input?.addEventListener('change', done);
    return () => input?.removeEventListener('change', done);
  }, []);
  return <input ref={field} type="color" className="nd-look-free" defaultValue={value} title={label} aria-label={label} onInput={event => onPreview(event.currentTarget.value)} />;
}
