'use client';

import React, { useState } from 'react';
import { applySoftEdges, applyWallpaperDim } from '@/lib/appearance';
import { ArrowRight, Pencil, Plus, Upload, X } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import type { AppearanceProfile } from '@/lib/types';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { UI_LANGUAGES } from '@/i18n/messages';
import CustomSelect from '../../../shared/CustomSelect';
import { Emoji } from '../../../shared/Emoji';
import { THEME_GALLERY, themeCard, themeName } from '../../ThemeGalleryView';
import { FilePick } from '@/components/ui/FilePick';
import { colorsOfTheme, isLightTheme, newThemeId, readCustomThemes, wallpaperTheme, type CustomTheme } from '@/lib/customThemes';
import { canAddTheme, parseThemeFile } from '../shared/themeFile';
import { CalmeHeading, CalmeRow, CalmeSlider } from '../shared/CalmeControls';
import { WallpaperGallery } from '../shared/WallpaperGallery';
import { BUNDLED_WALLPAPERS, resolveWallpaper, THEMED_WALLPAPERS } from '@/lib/wallpapers';
import { Switch } from '@/components/ui/Checks';
import { Choices, Segmented, Swatch, moveChoice } from '@/components/ui/Choices';
import { ThemePreview, WallpaperPreview } from '@/components/modals/ThemePreview';

/** Themes shown as thumbnails; the others are one click away in the gallery. */
const FEATURED_THEMES = ['nasdash', 'nord', 'everforest-dark', 'rose-pine-dawn'];
const ACCENTS = ['#5fd3e6', '#7ea8f8', '#9d8cff', '#ef7c8e', '#e9b44c', '#5fd49a'];
const CALME_RADIUS = 6;

export interface CalmeAppearanceProps {
  part: 'appearance' | 'wallpaper';
  theme: string;
  mode: 'light' | 'dark';
  onThemeChange: (theme: string) => void;
  onToggleMode: () => void;
  onOpenThemeGallery?: (tab: 'themes' | 'emojis') => void;
  onEditTheme?: (theme: CustomTheme, isNew: boolean) => void;
  globalFont: string;
  onFontChange: (font: string) => void;
  borderRadius: number;
  onRadiusChange: (value: number) => void;
  onRadiusSave: (value: number) => void;
  cardOpacity: number;
  onOpacityChange: (value: number) => void;
  onOpacitySave: (value: number) => void;
  backgroundImage: string;
  setBackgroundImage: (value: string) => void;
  onSaveBackground: () => void;
  onClearBackground: () => void;
  onPickBackground: (url: string) => void;
  profiles: AppearanceProfile[];
  onSaveProfile: (name: string) => void;
  onApplyProfile: (profile: AppearanceProfile) => void;
  onRequestProfileDelete: (id: string) => void;
}

/**
 * Appearance and Wallpaper in the Calme style, as in the D-Settings mock-up:
 * a few airy blocks (theme, accent, display, profiles), one line per
 * setting, explanations in ⓘ tooltips. Same handlers as the Classic tab.
 */
export function CalmeAppearance(props: CalmeAppearanceProps) {
  return props.part === 'wallpaper' ? <Wallpaper {...props} /> : <Appearance {...props} />;
}

function Appearance(props: CalmeAppearanceProps) {
  const { t, language, setLanguage } = useI18n();
  const { config, updateConfig } = useConfig();
  const settings = config?.settings;
  const [newProfile, setNewProfile] = useState<string | null>(null);

  const customThemes = readCustomThemes(settings?.customThemes);
  const featured = FEATURED_THEMES.includes(props.theme) || customThemes.some(theme => theme.id === props.theme) ? FEATURED_THEMES : [props.theme, ...FEATURED_THEMES.slice(0, -1)];
  const themes = featured.map(key => THEME_GALLERY.find(theme => theme.key === key)).filter((theme): theme is NonNullable<typeof theme> => !!theme);
  const themeAccent = customThemes.find(theme => theme.id === props.theme)?.colors.accent ?? THEME_GALLERY.find(theme => theme.key === props.theme)?.accent ?? '#5fd3e6';
  const accent = settings?.accentColor || '';
  // Under Calme, the historical defaults (12 px corners, 80 % opacity) mean "not customised".
  const radius = props.borderRadius === 12 ? CALME_RADIUS : props.borderRadius;
  const opacity = props.cardOpacity === 0.8 ? 1 : props.cardOpacity;
  const emojiTheme = settings?.emojiTheme || 'native';
  const emojiLabel = ({ twemoji: 'Twemoji', blobmoji: 'Blobmoji', openmoji: 'OpenMoji', lucide: 'Lucide' } as Record<string, string>)[emojiTheme] ?? 'Native';
  const selectLanguage = async (next: typeof language) => {
    const previous = language;
    setLanguage(next);
    if (!await updateConfig({ uiLanguage: next })) setLanguage(previous);
  };

  return (
    <div className="ndc-appearance">
      <section className="ndc-set-block">
        <CalmeHeading action={props.onOpenThemeGallery && (
          <Button variant="link" onClick={() => props.onOpenThemeGallery?.('themes')}>{t('settings.calme.allThemes', { count: THEME_GALLERY.length })}<ArrowRight /></Button>
        )}>{t('settings.calme.theme')}</CalmeHeading>
        <Choices
          label={t('settings.calme.theme')}
          frame="picture"
          value={props.theme}
          onChange={props.onThemeChange}
          options={themes.map(theme => ({ value: theme.key, name: themeName(t(theme.name)), preview: <ThemePreview theme={theme} /> }))}
        />
        {props.theme === 'nasdash' && (
          <div className="ndc-inline-row">
            <span>{t('settings.calme.mode')}</span>
            <Segmented
              label={t('settings.calme.mode')}
              value={props.mode}
              options={[{ value: 'dark', label: t('settings.calme.dark') }, { value: 'light', label: t('settings.calme.light') }]}
              onChange={value => { if (value !== props.mode) props.onToggleMode(); }}
            />
          </div>
        )}
      </section>

      <MyThemes {...props} themes={customThemes} />

      <section className="ndc-set-block">
        <CalmeHeading info={t('settings.calme.accentInfo')}>{t('settings.calme.accent')}</CalmeHeading>
        <div className="nd-swatches" role="radiogroup" aria-label={t('settings.calme.accent')} onKeyDown={event => moveChoice(event)}>
          <Swatch color={`conic-gradient(from 45deg, ${themeAccent} 0 50%, color-mix(in srgb, currentColor 18%, transparent) 0)`} label={t('settings.calme.accentTheme')} checked={!accent} reachable={!ACCENTS.includes(accent.toLowerCase())} onSelect={() => updateConfig({ accentColor: '' })} />
          {ACCENTS.map(color => <Swatch key={color} color={color} label={color} checked={accent.toLowerCase() === color} onSelect={() => updateConfig({ accentColor: color })} />)}
          <span className="ndc-swatch-value">{accent ? accent.toUpperCase() : t('settings.calme.accentTheme')}</span>
        </div>
        <CalmeRow label={t('settings.calme.accentPresence')} info={t('settings.calme.accentPresenceHint')} className="ndc-accent-presence">
          <Segmented
            label={t('settings.calme.accentPresence')}
            value={settings?.accentPresence ?? 'balanced'}
            options={(['discreet', 'balanced', 'strong'] as const).map(value => ({ value, label: t(`settings.calme.accentPresence.${value}`) }))}
            onChange={value => updateConfig({ accentPresence: value })}
          />
        </CalmeRow>
      </section>

      <section className="ndc-set-block">
        <CalmeHeading>{t('settings.calme.display')}</CalmeHeading>
        <CalmeRow label={t('settings.languageTitle')}>
          <div style={{ width: 200 }}>
            <CustomSelect ariaLabel={t('settings.languageTitle')} value={language} onChange={value => void selectLanguage(value as typeof language)} options={UI_LANGUAGES.map(option => ({ value: option.id, label: option.label }))} />
          </div>
        </CalmeRow>
        <CalmeRow label={t('settings.calme.font')}>
          <div style={{ width: 200 }}>
            <CustomSelect
              ariaLabel={t('settings.calme.font')}
              value={props.globalFont && props.globalFont !== 'Outfit' ? props.globalFont : settings?.interfaceFont === 'sans' ? 'Outfit' : 'Geist Mono'}
              onChange={props.onFontChange}
              options={[
                ...['Outfit', 'Geist Mono', 'Inter', 'Poppins', 'Rubik', 'Ubuntu', 'Lexend', 'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'Montserrat', 'Roboto'].map(font => ({ value: font, label: font })),
              ]}
            />
          </div>
        </CalmeRow>
        <CalmeRow label={t('settings.calme.radius')} info={t('settings.calme.radiusHint')}>
          <CalmeSlider label={t('settings.calme.radius')} value={radius} min={0} max={24} step={1} onChange={props.onRadiusChange} onCommit={props.onRadiusSave} format={value => `${value} px`} />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.opacity')} info={t('settings.calme.opacityHint')}>
          <CalmeSlider label={t('settings.calme.opacity')} value={opacity} min={0} max={1} step={0.05} onChange={props.onOpacityChange} onCommit={props.onOpacitySave} format={value => `${Math.round(value * 100)} %`} />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.blur')} info={t('settings.calme.blurHint')}>
          <BlurSlider />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.veil')} info={t('settings.calme.veilHint')}>
          <WallpaperDimSlider />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.softEdges')} info={t('settings.calme.softEdgesHint')}>
          <SoftEdgesSlider />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.outlines')} info={t('settings.calme.outlinesHint')}>
          <Switch label={t('settings.calme.outlines')} checked={!settings?.hideOutlines} onChange={value => updateConfig({ hideOutlines: !value })} />
        </CalmeRow>
        <CalmeRow label={t('settings.calme.emojiStyle')}>
          {props.onOpenThemeGallery && (
            <Button onClick={() => props.onOpenThemeGallery?.('emojis')}>
              <Emoji emoji="🏠" /><Emoji emoji="🐳" /><Emoji emoji="🖥️" />{emojiLabel}
            </Button>
          )}
        </CalmeRow>
      </section>

      <section className="ndc-set-block">
        <CalmeHeading
          info={t('settings.calme.profilesHint')}
          action={newProfile === null && (
            <Button variant="link" onClick={() => setNewProfile('')}><Plus />{t('settings.calme.saveCurrent')}</Button>
          )}
        >{t('settings.calme.profiles')}</CalmeHeading>
        {newProfile !== null && (
          <div className="ndc-field" style={{ marginBottom: 6 }}>
            <input
              autoFocus
              type="text"
              className="nd-input"
              placeholder={t('settings.calme.profileName')}
              aria-label={t('settings.calme.profileName')}
              value={newProfile}
              onChange={event => setNewProfile(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter' && newProfile.trim()) { props.onSaveProfile(newProfile); setNewProfile(null); }
                if (event.key === 'Escape') setNewProfile(null);
              }}
            />
            <Button variant="primary" disabled={!newProfile.trim()} onClick={() => { props.onSaveProfile(newProfile); setNewProfile(null); }}>{t('Sauvegarder')}</Button>
            <IconButton label={t('Annuler')} size="m" onClick={() => setNewProfile(null)}><X /></IconButton>
          </div>
        )}
        {props.profiles.length === 0 && newProfile === null && <div className="ndc-set-empty">{t('settings.calme.noProfile')}</div>}
        {props.profiles.map(profile => (
          <CalmeRow key={profile.id} label={profile.name} value={customThemes.find(theme => theme.id === profile.settings.theme)?.name ?? themeName(t(THEME_GALLERY.find(theme => theme.key === profile.settings.theme)?.name ?? 'NasDash'))}>
            <Button onClick={() => props.onApplyProfile(profile)}>{t('Appliquer')}</Button>
            <IconButton label={t('Supprimer le profil')} size="m" tone="danger" onClick={() => props.onRequestProfileDelete(profile.id)}><X /></IconButton>
          </CalmeRow>
        ))}
      </section>
    </div>
  );
}

/** The themes made by the user, and the ways to add one. */
function MyThemes({ themes, theme, mode, onThemeChange, onEditTheme }: CalmeAppearanceProps & { themes: CustomTheme[] }) {
  const { t } = useI18n();
  const { updateConfig } = useConfig();
  const [error, setError] = useState('');
  if (!onEditTheme) return null;
  const create = () => {
    // From what is on screen: a new theme starts as the current one.
    const own = themes.find(item => item.id === theme);
    const base = own?.base ?? theme;
    onEditTheme({ id: newThemeId(), name: '', base, colors: own?.colors ?? colorsOfTheme(theme, isLightTheme(theme, mode, themes)) }, true);
  };
  const importFile = async ([file]: File[]) => {
    const added = parseThemeFile(await file.text().catch(() => ''));
    setError(added ? '' : t('settings.themes.importFailed'));
    if (added) await updateConfig({ customThemes: [...themes, added] });
  };
  return (
    <section className="ndc-set-block">
      <CalmeHeading info={t('settings.themes.mineHint')} action={(
        <span className="ndc-heading-actions">
          <FilePick accept=".json,application/json" label={t('settings.themes.import')} onFiles={files => void importFile(files)}>
            {open => <Button variant="link" disabled={!canAddTheme(themes)} onClick={open}><Upload />{t('settings.themes.import')}</Button>}
          </FilePick>
          <Button variant="link" disabled={!canAddTheme(themes)} onClick={create}><Plus />{t('settings.themes.create')}</Button>
        </span>
      )}>{t('settings.themes.mine')}</CalmeHeading>
      {error && <p className="ndc-set-empty" role="alert">{error}</p>}
      {themes.length === 0 ? !error && <div className="ndc-set-empty">{t('settings.themes.none')}</div> : (
        <Choices
          label={t('settings.themes.mine')}
          frame="picture"
          value={theme}
          onChange={onThemeChange}
          options={themes.map(item => ({
            value: item.id,
            name: item.name,
            preview: <ThemePreview theme={themeCard(item)} />,
            aside: <IconButton label={t('settings.themes.editNamed', { name: item.name })} onClick={() => onEditTheme(item, false)}><Pencil /></IconButton>,
          }))}
        />
      )}
    </section>
  );
}

/** Background blur: moves live, saved on release. */
function BlurSlider() {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const [value, setValue] = useState<number | null>(null);
  const shown = value ?? config?.settings?.surfaceBlur ?? 0;
  const preview = (next: number) => {
    setValue(next);
    if (next > 0) {
      document.body.style.setProperty('--nd-surface-blur', `${next}px`);
      document.body.setAttribute('data-blur', 'on');
    } else {
      document.body.removeAttribute('data-blur');
    }
  };
  return (
    <CalmeSlider
      label={t('settings.calme.blur')}
      value={shown}
      min={0}
      max={24}
      step={1}
      onChange={preview}
      onCommit={async next => { await updateConfig({ surfaceBlur: next }); setValue(null); }}
      format={next => (next === 0 ? t('settings.calme.off') : `${next} px`)}
    />
  );
}

/** Veil over the wallpaper: moves live, saved on release. */
function WallpaperDimSlider() {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const [value, setValue] = useState<number | null>(null);
  const shown = value ?? config?.settings?.wallpaperDim ?? 0;
  return (
    <CalmeSlider
      label={t('settings.calme.veil')}
      value={shown}
      min={0}
      max={0.6}
      step={0.05}
      onChange={next => { setValue(next); applyWallpaperDim(next); }}
      onCommit={async next => { await updateConfig({ wallpaperDim: next }); setValue(null); }}
      format={next => (next === 0 ? t('settings.calme.off') : `${Math.round(next * 100)} %`)}
    />
  );
}

/** Soft edges: moves live, saved on release. */
function SoftEdgesSlider() {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const [value, setValue] = useState<number | null>(null);
  const shown = value ?? config?.settings?.softEdges ?? 0;
  return (
    <CalmeSlider
      label={t('settings.calme.softEdges')}
      value={shown}
      min={0}
      max={20}
      step={1}
      onChange={next => { setValue(next); applySoftEdges(next); }}
      onCommit={async next => { await updateConfig({ softEdges: next }); setValue(null); }}
      format={next => (next === 0 ? t('settings.calme.off') : `${next} px`)}
    />
  );
}

function Wallpaper(props: CalmeAppearanceProps) {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  const demoMode = config?.demoMode === true;
  const { settings } = config ?? {}, themes = readCustomThemes(settings?.customThemes), chosen = settings?.wallpaperTheme ?? '';
  const nameOf = (id: string) => { const found = THEME_GALLERY.find(theme => theme.key === id); return found ? themeName(t(found.name)) : id; };
  // The tiles show what the page would: the pictures of the theme worn, of the closest to it, or of the one chosen.
  const scene = wallpaperTheme(settings?.theme, themes, settings?.mode, chosen), closest = themes.some(theme => theme.id === settings?.theme) ? nameOf(wallpaperTheme(settings?.theme, themes, settings?.mode)) : '';
  return (
    <div className="ndc-set-page">
      <section className="ndc-set-block">
        <CalmeHeading info={demoMode ? t("L&apos;import de fichiers est désactivé dans la démo publique. Vous pouvez tester une URL d&apos;image fictive ; elle ne sera conservée que dans cette session.") : t('settings.calme.wallpaperHint')}>
          {t('settings.calme.wallpaperImage')}
        </CalmeHeading>
        <div className="ndc-field">
          {/* The clear button sits inside the field, at its end, like a search box's. */}
          <span className="ndc-clearable">
            <input
              type="text"
              className="nd-input"
              placeholder="https://…"
              value={props.backgroundImage}
              onChange={event => props.setBackgroundImage(event.target.value)}
              onKeyDown={event => { if (event.key === 'Enter') props.onSaveBackground(); }}
              aria-label={t('settings.calme.wallpaperImage')}
            />
            {props.backgroundImage && <IconButton label={t('Effacer')} className="nd-field-end" onClick={props.onClearBackground}><X /></IconButton>}
          </span>
          <Button onClick={props.onSaveBackground}>{t('Enregistrer')}</Button>
        </div>
      </section>

      <section className="ndc-set-block">
        <CalmeHeading info={t('settings.calme.bundledWallpapersHint')} action={
          <span className="ndc-wallpaper-colors"><CustomSelect ariaLabel={t('settings.calme.wallpaperColors')} value={chosen} onChange={wallpaperTheme => void updateConfig({ wallpaperTheme })}
            options={[{ value: '', label: closest ? t('settings.calme.wallpaperClosest', { theme: closest }) : t('settings.calme.wallpaperAuto') }, ...THEMED_WALLPAPERS.map(id => ({ value: id, label: nameOf(id) })).sort((a, b) => a.label.localeCompare(b.label))]} /></span>
        }>{t('settings.calme.bundledWallpapers')}</CalmeHeading>
        {/* The photos shipped with NasDash, reused as they are (the existing gallery tiles). */}
        <Choices
          label={t('settings.calme.bundledWallpapers')}
          frame="picture"
          min={96}
          className="ndc-wallpapers"
          value={props.backgroundImage}
          onChange={props.onPickBackground}
          options={BUNDLED_WALLPAPERS.map(item => ({ value: item.src, label: t(`wallpaper.${item.id}`), preview: <WallpaperPreview url={resolveWallpaper(item.src, scene)} /> }))}
        />
      </section>

      <WallpaperGallery title={t('settings.calme.gallery')} empty={t('settings.calme.noWallpaper')} value={props.backgroundImage} onPick={props.onPickBackground} />
    </div>
  );
}
