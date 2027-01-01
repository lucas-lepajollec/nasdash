'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import * as LucideIcons from 'lucide-react';
import { FilePick } from '@/components/ui/FilePick';
import { Button } from '@/components/ui/Button';
import { SearchField } from '@/components/ui/SearchField';
import { WidgetState } from '@/components/ui/WidgetState';
import { CalmeDialog } from '@/components/shared/CalmeDialog';
import CustomSelect from '@/components/shared/CustomSelect';
import { Emoji, normalizeEmoji } from '@/components/shared/Emoji';
import { useConfig } from '@/hooks/useConfig';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';
import { ICON_GROUPS, MORE_EMOJIS } from '@/lib/icons/catalog';
import { prepareSearchText, searchTerms, textMatches } from '@/lib/search/match';
import { EMOJI_STYLES, themeName } from './ThemeGalleryView';

interface EmojiPickerModalProps {
  initialEmoji?: string;
  onSelect: (emoji: string) => void;
  onClose: () => void;
  title?: string;
  allowNone?: boolean;
  /** Offers to import a logo (an image file), chosen as the icon. */
  allowLogo?: boolean;
}
/** What is saved, its name, and the words it is found by. */
interface Cell { value: string; name: string; words: string }

/** Styles that draw icons rather than emojis: the same catalogue, saved as `lucide:Name`. */
const DRAWN = new Set(['lucide', 'tabler', 'bootstrap', 'mdi']), MOST_OTHERS = 90;
const spaced = (name: string) => name.replace(/([a-z])([A-Z0-9])/g, '$1 $2');
/** Every other icon of Lucide, each once (many have several names), found by searching. */
const others = (() => {
  let list: string[] | undefined;
  return () => {
    if (list) return list;
    const known = new Set(ICON_GROUPS.flatMap(group => group.icons.map(([name]) => name))), seen = new Set<unknown>([...known].map(name => (LucideIcons as Record<string, unknown>)[name]));
    return list = Object.entries(LucideIcons as Record<string, unknown>).filter(([name, icon]) => {
      if (!/^[A-Z]/.test(name) || /^Lucide|Icon$/.test(name) || typeof icon !== 'object' || seen.has(icon)) return false;
      seen.add(icon);
      return true;
    }).map(([name]) => name);
  };
})();

/** Chooses an icon: one search, families in order, and the style of the icons beside it. */
export default function EmojiPickerModal({ initialEmoji = '', onSelect, onClose, title, allowNone = true, allowLogo = false }: EmojiPickerModalProps) {
  const { t, language } = useI18n();
  const { config, updateConfig } = useConfig();
  const style = config?.settings?.emojiTheme || 'native', drawn = DRAWN.has(style);
  const dialogRef = useDialogAccessibility(onClose), heading = title || t('icons.title');
  const [query, setQuery] = useState(''), [words, setWords] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false), [uploadError, setUploadError] = useState('');
  const choose = (value: string) => { onSelect(value); onClose(); };

  // What each emoji is called in the interface's language (Unicode CLDR), read when the window opens.
  useEffect(() => {
    let open = true;
    void import(`@/lib/icons/words.${language}.json`).then((module: { default: Record<string, string> }) => { if (open) setWords(module.default); }, () => {});
    return () => { open = false; };
  }, [language]);

  const groups = useMemo(() => ICON_GROUPS.map(({ id, icons }) => {
    const named = (emoji: string) => words[emoji] ?? '', first = (text: string) => text.split('|')[0];
    const cells = icons.map(([icon, emoji, more = '']): Cell => (drawn
      ? { value: `lucide:${icon}`, name: (!more && first(named(emoji))) || spaced(icon), words: `${spaced(icon)} ${more} ${named(emoji)}` }
      : { value: emoji, name: first(named(emoji)) || emoji, words: `${spaced(icon)} ${more} ${named(emoji)} ${emoji}` }));
    const extra = drawn ? [] : MORE_EMOJIS.filter(item => item.id === id).flatMap(item => item.emojis).map((emoji): Cell => ({ value: emoji, name: first(named(emoji)) || emoji, words: `${named(emoji)} ${emoji}` }));
    return { id, title: t(`icons.group.${id}`), cells: [...cells, ...extra] };
  }), [drawn, t, words]);

  const shown = useMemo(() => {
    const terms = searchTerms(query);
    if (!terms.length) return groups;
    const found = groups.map(group => ({ ...group, cells: textMatches(terms, prepareSearchText(group.title)) ? group.cells : group.cells.filter(cell => textMatches(terms, prepareSearchText(cell.words))) }));
    const more = drawn ? others().filter(name => textMatches(terms, prepareSearchText(spaced(name)))).slice(0, MOST_OTHERS).map((name): Cell => ({ value: `lucide:${name}`, name: spaced(name), words: '' })) : [];
    return [...found, ...(more.length ? [{ id: 'others', title: t('icons.group.others'), cells: more }] : [])].filter(group => group.cells.length);
  }, [drawn, groups, query, t]);

  const importLogo = async (file: File) => {
    setUploading(true);
    setUploadError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/upload', { method: 'POST', body: form });
      const { url } = response.ok ? await response.json() as { url?: string } : {};
      if (!url) throw new Error();
      choose(url);
    } catch { setUploadError(t('icons.importFailed')); }
    finally { setUploading(false); }
  };
  const current = normalizeEmoji(initialEmoji);

  return createPortal(
    <div className="nd-modal-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }} style={{ zIndex: 100001 }}>
      <CalmeDialog dialogRef={dialogRef} label={heading} title={heading} onClose={onClose} width={600} className="nd-icon-window"
        start={allowNone ? <Button variant="link" aria-pressed={!initialEmoji} onClick={() => choose('')}>{t('icons.none')}</Button> : undefined}
        footer={allowLogo && config?.demoMode !== true
          ? <FilePick accept=".png,.jpg,.jpeg,.webp,.svg,.ico" onFiles={([file]) => void importLogo(file)}>{open => <Button busy={uploading} onClick={open}>{t('icons.importLogo')}</Button>}</FilePick>
          : <Button onClick={onClose}>{t('Annuler')}</Button>}>
        <div className="nd-icon-bar">
          <SearchField value={query} onChange={setQuery} label={t('icons.search')} placeholder={t('icons.searchHint')} data-dialog-autofocus autoFocus />
          <span className="nd-icon-style"><CustomSelect ariaLabel={t('icons.style')} value={style} onChange={next => void updateConfig({ emojiTheme: next })} options={EMOJI_STYLES.map(item => ({ value: item.key, label: themeName(t(item.name)) }))} /></span>
        </div>
        {uploadError && <p role="alert" className="ndc-dialog-hint" style={{ color: 'var(--nd-red)' }}>{uploadError}</p>}
        <div className="nd-icon-list" tabIndex={-1}>
          {shown.map(group => (
            <section key={group.id} aria-label={group.title}>
              <div role="heading" aria-level={3} className="nd-type-section">{group.title}</div>
              <div className="nd-icon-cells">
                {group.cells.map(cell => <button key={cell.value} type="button" className="nd-icon-cell" aria-pressed={normalizeEmoji(cell.value) === current} aria-label={cell.name} title={cell.name} onClick={() => choose(cell.value)}><Emoji emoji={cell.value} /></button>)}
              </div>
            </section>
          ))}
          {!shown.length && <WidgetState title={t('icons.noResult', { query: query.trim() })}><Button size="s" onClick={() => setQuery('')}>{t('Effacer la recherche')}</Button></WidgetState>}
        </div>
      </CalmeDialog>
    </div>,
    document.body,
  );
}
