'use client';

import React, { createContext, useContext, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, Eye, EyeOff, Lock } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';

/** Shared widget shell of the Calme interface: the title sits above a quiet block. */

/**
 * The title chosen for one widget on a page (`settings.customTitle`) and how
 * to change it; provided by the page around each widget. `visible` is this
 * widget's own choice to show or hide its title (`settings.showTitle`): it
 * wins over the general setting; undefined follows it.
 */
export const WidgetTitleContext = createContext<{
  custom?: string;
  rename: (title: string) => void;
  visible?: boolean;
  setVisible?: (visible: boolean) => void;
  /** The title drawn inside the widget's block rather than above it (`settings.titleInside`). */
  inside?: boolean;
  setInside?: (inside: boolean) => void;
  /** Held in place (`settings.locked`): lets it go. */
  unlock?: () => void;
} | null>(null);

/**
 * Whether a widget's title shows outside edit mode: the widget's own choice
 * first, otherwise the general setting and the widget's default (`hiddenByDefault`).
 */
export function useTitleShown(hiddenByDefault = false): boolean {
  const { config } = useConfig();
  const context = useContext(WidgetTitleContext);
  return context?.visible ?? (!(config?.settings?.hideWidgetTitles ?? false) && !hiddenByDefault);
}

/** Edit mode: a locked widget says so on the line of its name, where a press lets it go. */
export function WidgetTitleLock() {
  const { t } = useI18n();
  const unlock = useContext(WidgetTitleContext)?.unlock;
  return unlock ? <IconButton label={t('pages.widget.unlock')} size="xs" className="ndc-title-eye ndc-title-lock" data-no-widget-drag onClick={event => { event.stopPropagation(); unlock(); }}><Lock /></IconButton> : null;
}

/** Edit mode: the eye next to a title shows or hides it outside edit mode, for this widget only. */
export function WidgetTitleVisibility({ shown }: { shown: boolean }) {
  const { t } = useI18n();
  const context = useContext(WidgetTitleContext);
  if (!context?.setVisible) return null;
  const label = shown ? t('pages.widget.hideTitle') : t('pages.widget.showTitle');
  return (
    <>
      <WidgetTitleLock />
      <IconButton label={label} size="xs" className="ndc-title-eye" data-no-widget-drag onClick={event => { event.stopPropagation(); context.setVisible?.(!shown); }}>
        {shown ? <Eye /> : <EyeOff />}
      </IconButton>
    </>
  );
}

/** Edit mode: the arrow next to the eye puts the title inside the widget's block, or back above it. */
export function WidgetTitlePlacement({ inside }: { inside: boolean }) {
  const { t } = useI18n();
  const context = useContext(WidgetTitleContext);
  if (!context?.setInside) return null;
  const label = inside ? t('pages.widget.titleAbove') : t('pages.widget.titleInside');
  return (
    <IconButton label={label} size="xs" className="ndc-title-eye ndc-title-place" data-no-widget-drag onClick={event => { event.stopPropagation(); context.setInside?.(!inside); }}>
      {inside ? <ArrowUpToLine /> : <ArrowDownToLine />}
    </IconButton>
  );
}

/**
 * A widget title: the custom one when set, otherwise the default. In edit
 * mode a click turns it into a field; Enter or leaving it saves, Escape
 * cancels, and an empty title brings the default back.
 */
export function WidgetTitleText({ title, editMode }: { title: string; editMode?: boolean }) {
  const { t } = useI18n();
  const context = useContext(WidgetTitleContext);
  const [draft, setDraft] = useState<string | null>(null);
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const shown = context?.custom?.trim() || title;
  if (!editMode || !context) return <span>{shown}</span>;
  const commit = () => {
    if (draft === null) return;
    const value = draft.trim();
    context.rename(value === title ? '' : value);
    setDraft(null);
  };
  if (draft !== null) {
    return (
      <input
        className="ndc-title-input"
        autoFocus
        value={draft}
        maxLength={80}
        placeholder={title}
        aria-label={t('pages.widget.rename')}
        data-no-widget-drag
        onChange={event => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); commit(); }
          if (event.key === 'Escape') { event.preventDefault(); setDraft(null); }
        }}
      />
    );
  }
  // Not a <button>: the title stays a place to grab the widget and drag it.
  // A press that moved was a drag, not a click to rename.
  const start = (event: React.PointerEvent) => { pressAt.current = { x: event.clientX, y: event.clientY }; };
  const open = (event: React.MouseEvent) => {
    const from = pressAt.current;
    if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 4) return;
    setDraft(shown);
  };
  return (
    <span
      role="button"
      tabIndex={0}
      className="ndc-title-edit"
      title={t('pages.widget.renameHint')}
      onPointerDown={start}
      onClick={open}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setDraft(shown); } }}
    >
      {shown}
    </span>
  );
}

export function CalmeWidget({ title, aside, editMode, children, flush, hideTitle, bare }: {
  title: string;
  aside?: React.ReactNode;
  editMode?: boolean;
  children: React.ReactNode;
  /** No inner padding (lists that draw their own rows). */
  flush?: boolean;
  /** The title is hidden unless this widget is set to show it (still shown in edit mode). */
  hideTitle?: boolean;
  /** The content without the surrounding block (header widgets). */
  bare?: boolean;
}) {
  const shown = useTitleShown(hideTitle);
  // Header widgets have no block to hold their title.
  const placement = useContext(WidgetTitleContext)?.inside;
  const inside = !bare && (placement ?? false);
  // Like every title, a hidden one shows in edit mode (dimmed), with its eye.
  const heading = (shown || editMode) && (
    <h3 className={`ndc-title ${inside ? 'ndc-title--inside' : ''} ${shown ? '' : 'is-hidden-title'}`}>
      <WidgetTitleText title={title} editMode={editMode} />
      {editMode && <WidgetTitleVisibility shown={shown} />}
      {editMode && !bare && <WidgetTitlePlacement inside={inside} />}
      {aside && <span className="ndc-title-aside">{aside}</span>}
    </h3>
  );
  return (
    <section className={`ndc-widget ${bare ? 'ndc-widget--bare' : ''}`}>
      {!inside && heading}
      {bare ? children : <div className={`ndc-box ${flush ? 'ndc-box--flush' : ''} ${inside ? 'nd-titled-box' : ''}`}>{inside && heading}{children}</div>}
    </section>
  );
}
