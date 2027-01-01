'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download, Trash2, Wand2 } from 'lucide-react';
import { applyAccent } from '@/lib/appearance';
import { isHex } from '@/lib/color';
import {
  applyThemeClass, applyThemeRules, colorsOfPicture, colorsOfTheme, isLightColors, isLightTheme, mendTheme, readCustomThemes, themeFromColor, themeProblems,
  type CustomTheme, type ThemeColor, type ThemeColors,
} from '@/lib/customThemes';
import { closestScene } from '@/lib/wallpapers';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { Button, IconButton } from '@/components/ui/Button';
import { FloatingPanel } from '@/components/ui/FloatingPanel';
import { Segmented } from '@/components/ui/Choices';
import CustomSelect from '@/components/shared/CustomSelect';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { THEME_GALLERY, themeName } from '@/components/modals/ThemeGalleryView';
import { CalmeInfo, CalmeSlider } from './CalmeControls';
import { downloadTheme } from './themeFile';

const MAIN: readonly ThemeColor[] = ['background', 'card', 'text', 'accent'];
const STATES: readonly ThemeColor[] = ['green', 'yellow', 'red', 'orange', 'blue', 'purple'];
type Start = 'theme' | 'color' | 'wallpaper';

/** One colour of the theme: its well (the browser's own picker) and its code. */
function ColorRow({ label, info, value, onChange }: { label: string; info?: string; value: string; onChange: (color: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <div className="ndc-theme-color">
      <input type="color" value={value} aria-label={label} onChange={event => { setTyped(null); onChange(event.target.value); }} />
      <span className="ndc-theme-color-name">{label}{info && <CalmeInfo text={info} />}</span>
      <input
        className="nd-input"
        value={typed ?? value}
        maxLength={7}
        spellCheck={false}
        aria-label={label}
        onChange={event => {
          const next = event.target.value.startsWith('#') ? event.target.value : `#${event.target.value}`;
          setTyped(event.target.value);
          if (isHex(next)) onChange(next.toLowerCase());
        }}
        onBlur={() => setTyped(null)}
      />
    </div>
  );
}

/** The pixels of a picture drawn small, or null when the browser may not read it (another site's). */
function pixelsOf(url: string): Promise<Uint8ClampedArray | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onerror = () => resolve(null);
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 96; canvas.height = 54;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) { resolve(null); return; }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      try { resolve(context.getImageData(0, 0, canvas.width, canvas.height).data); } catch { resolve(null); }
    };
    image.src = url;
  });
}

/** One choice of the panel: its name, then the control under it. */
function Field({ label, info, value, children }: { label: string; info?: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="nd-look-row">
      <div className="nd-look-row-head"><span>{label}</span>{info && <CalmeInfo text={info} />}{value && <small>{value}</small>}</div>
      {children}
    </div>
  );
}

/**
 * Makes or changes a theme, in a panel beside the page: the dashboard itself
 * is the preview, takes the colours while they are chosen and stays usable (to
 * see another page). Leaving without saving puts the saved theme back.
 */
export function ThemeEditor({ theme, isNew, wallpaper, onClose }: {
  theme: CustomTheme;
  isNew?: boolean;
  /** The picture shown behind the dashboard, to take colours from. */
  wallpaper: string;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { config, updateConfig, setThemeDraft } = useConfig();
  const settings = config?.settings;
  const saved = useMemo(() => readCustomThemes(settings?.customThemes), [settings?.customThemes]);
  const [name, setName] = useState(theme.name);
  const [base, setBase] = useState(theme.base);
  const [colors, setColors] = useState<ThemeColors>(theme.colors);
  const [start, setStart] = useState<Start>('theme');
  const [seed, setSeed] = useState(theme.colors.accent);
  const [ground, setGround] = useState<string | undefined>();
  const [tint, setTint] = useState(0.5);
  const [more, setMore] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const light = isLightColors(colors);
  const problems = themeProblems(colors);
  const draft: CustomTheme = { id: theme.id, name: name.trim() || t('settings.themes.unnamed'), base, colors };

  // The colours are drawn here, at every move; the page takes the wallpaper that goes with them.
  useEffect(() => {
    applyThemeRules([...saved.filter(item => item.id !== theme.id), { ...theme, base, colors }]);
    applyThemeClass(theme.id, isLightColors(colors));
    applyAccent();
  }, [base, colors, saved, theme]);
  const scene = closestScene(colors);
  useEffect(() => { setThemeDraft({ scene }); }, [scene, setThemeDraft]);
  // Closed, whatever the way: back to what is saved (which is this theme once saved).
  useEffect(() => () => setThemeDraft(null), [setThemeDraft]);

  const generate = (next: { seed?: string; ground?: string; light?: boolean; tint?: number }) => {
    const color = next.seed ?? seed, under = 'ground' in next ? next.ground : ground, share = next.tint ?? tint;
    setSeed(color); setGround(under); setTint(share);
    setColors(themeFromColor(color, next.light ?? light, share, under));
  };
  const fromWallpaper = async (asked?: boolean) => {
    const pixels = wallpaper ? await pixelsOf(wallpaper) : null;
    setUnreadable(!pixels);
    if (!pixels) return;
    const picked = colorsOfPicture(pixels);
    generate({ seed: picked.accent, ground: picked.ground, light: asked ?? picked.light });
  };
  const save = async () => {
    setSaving(true);
    const rest = saved.filter(item => item.id !== theme.id);
    const at = saved.findIndex(item => item.id === theme.id);
    const customThemes = at < 0 ? [...rest, draft] : saved.map(item => (item.id === theme.id ? draft : item));
    const mode = light ? 'light' : 'dark';
    // The accent chosen for every theme would hide this one's.
    const done = await updateConfig({ customThemes, theme: theme.id, mode, accentColor: '', ...(settings?.mobileTheme && window.innerWidth <= 768 ? { mobileTheme: theme.id } : {}) });
    setSaving(false);
    if (!done) return;
    onClose();
  };
  const remove = async () => {
    const customThemes = saved.filter(item => item.id !== theme.id);
    const next = settings?.theme === theme.id ? theme.base : settings?.theme;
    const mode = isLightTheme(next, settings?.mode, customThemes) ? 'light' : 'dark';
    const done = await updateConfig({ customThemes, theme: next, mode, ...(settings?.mobileTheme === theme.id ? { mobileTheme: '' } : {}) });
    if (!done) return;
    onClose();
  };
  const set = (key: ThemeColor) => (color: string) => setColors(current => ({ ...current, [key]: color }));
  const lightOrDark = (onChange: (light: boolean) => void) => (
    <Field label={t('settings.calme.mode')}>
      <Segmented
        label={t('settings.calme.mode')}
        value={light ? 'light' : 'dark'}
        options={[{ value: 'dark', label: t('settings.calme.dark') }, { value: 'light', label: t('settings.calme.light') }]}
        onChange={value => onChange(value === 'light')}
      />
    </Field>
  );
  const tintRow = (
    <Field label={t('settings.themes.tint')} info={t('settings.themes.tintHint')} value={`${Math.round(tint * 100)} %`}>
      <CalmeSlider label={t('settings.themes.tint')} value={tint} min={0} max={1} step={0.05} onChange={value => generate({ tint: value })} onCommit={() => {}} format={value => `${Math.round(value * 100)} %`} />
    </Field>
  );

  return (
    <FloatingPanel className="ndc-theme-editor" title={isNew ? t('settings.themes.new') : theme.name} note={t('settings.themes.live')} onClose={onClose}
      footer={(
        <div className="ndc-theme-editor-foot">
          {!isNew && <IconButton label={t('Supprimer')} tone="danger" size="m" onClick={() => setDeleting(true)}><Trash2 /></IconButton>}
          <IconButton label={t('settings.themes.export')} size="m" onClick={() => downloadTheme(draft)}><Download /></IconButton>
          <span />
          <Button onClick={onClose}>{t('Annuler')}</Button>
          <Button variant="primary" busy={saving} onClick={() => void save()}>{t('Enregistrer')}</Button>
        </div>
      )}>
      <div className="nd-look-rows">
        <Field label={t('settings.themes.name')}>
          <input className="nd-input" aria-label={t('settings.themes.name')} value={name} maxLength={60} placeholder={t('settings.themes.unnamed')} onChange={event => setName(event.target.value)} />
        </Field>

        <Field label={t('settings.themes.start')} info={t('settings.themes.startHint')}>
          <Segmented
            label={t('settings.themes.start')}
            value={start}
            options={(['theme', 'color', 'wallpaper'] as const).map(value => ({ value, label: t(`settings.themes.start.${value}`) }))}
            onChange={value => { setStart(value); setUnreadable(false); if (value === 'color') { setGround(undefined); generate({ seed: colors.accent, ground: undefined }); } if (value === 'wallpaper') void fromWallpaper(); }}
          />
          {start === 'theme' && (
            <CustomSelect
              ariaLabel={t('settings.themes.startFrom')}
              value={base}
              onChange={value => { setBase(value); setColors(colorsOfTheme(value, value === 'nasdash' ? light : isLightTheme(value, 'dark', undefined))); }}
              options={THEME_GALLERY.map(item => ({ value: item.key, label: themeName(t(item.name)) }))}
            />
          )}
          {start === 'color' && <ColorRow label={t('settings.themes.mainColor')} value={seed} onChange={color => generate({ seed: color })} />}
          {start === 'wallpaper' && unreadable && <p className="ndc-dialog-hint">{t(wallpaper ? 'settings.themes.wallpaperUnreadable' : 'settings.themes.noWallpaper')}</p>}
        </Field>
        {start === 'color' && <>{lightOrDark(next => generate({ light: next }))}{tintRow}</>}
        {start === 'wallpaper' && !unreadable && <>{lightOrDark(next => void fromWallpaper(next))}{tintRow}</>}

        <Field label={t('settings.themes.colors')}>
          <div>{MAIN.map(key => <ColorRow key={key} label={t(`settings.themes.color.${key}`)} value={colors[key]} onChange={set(key)} />)}</div>
          {problems.length > 0 && (
            <div className="ndc-theme-problem" role="status">
              <span>{t(problems.includes('text') ? 'settings.themes.textUnreadable' : 'settings.themes.accentUnreadable')}</span>
              <Button size="s" onClick={() => setColors(mendTheme(colors))}><Wand2 />{t('settings.themes.mend')}</Button>
            </div>
          )}
          <Button variant="link" className="ndc-theme-more" aria-expanded={more} onClick={() => setMore(!more)}><ChevronDown className={more ? 'is-open' : ''} />{t('settings.themes.states')}</Button>
          {more && <div>{STATES.map(key => <ColorRow key={key} label={t(`settings.themes.color.${key}`)} value={colors[key]} onChange={set(key)} />)}</div>}
        </Field>
      </div>
      <ConfirmModal isOpen={deleting} onClose={() => setDeleting(false)} onConfirm={remove} title={t('settings.themes.deleteTitle', { name: draft.name })} description={t('settings.themes.deleteText')} />
    </FloatingPanel>
  );
}
