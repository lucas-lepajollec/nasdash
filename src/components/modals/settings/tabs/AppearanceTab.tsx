import React, { useState, useEffect } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { AppearanceProfile } from '@/lib/types';
import ConfirmModal from '../../ConfirmModal';
import { useI18n } from '@/i18n/I18nProvider';
import { applyThemeClass, isLightTheme, knownTheme, type CustomTheme } from '@/lib/customThemes';
import { applyCardOpacity } from '@/lib/appearance';
import { CalmeAppearance } from './CalmeAppearance';

interface AppearanceTabProps {
  onOpenThemeGallery?: (tab: 'themes' | 'emojis') => void;
  /** Opens the theme editor on one of the user's themes, or a new one. */
  onEditTheme?: (theme: CustomTheme, isNew: boolean) => void;
  /** The wallpaper has its own section. */
  part?: 'appearance' | 'wallpaper';
}

export function AppearanceTab({ onOpenThemeGallery, onEditTheme, part = 'appearance' }: AppearanceTabProps = {}) {
  const { t } = useI18n();
  const { config, updateConfig } = useConfig();
  // Local States initialized from Config
  // From the first drawing on: set afterwards, the page would open on the default theme for a blink.
  const saved = config?.settings;
  const [mode, setMode] = useState<'light' | 'dark'>(() => document.body.classList.contains('light') ? 'light' : 'dark');
  const [theme, setTheme] = useState(saved?.theme || 'nasdash');
  const [backgroundImage, setBackgroundImage] = useState(saved?.backgroundImage ?? '');
  
  // Appearance Profiles
  const [appearanceProfiles, setAppearanceProfiles] = useState<AppearanceProfile[]>(config?.appearanceProfiles ?? []);

  // Delete Confirmations
  const [confirmDeleteProfile, setConfirmDeleteProfile] = useState<string | null>(null);

  // Design system states
  const [globalFont, setGlobalFont] = useState(saved?.globalFont || 'Outfit');
  const [borderRadius, setBorderRadius] = useState(saved?.borderRadius ?? 12);
  const [cardOpacity, setCardOpacity] = useState(saved?.cardOpacity ?? 0.8);

  useEffect(() => {
    if (config) {
      setTheme(config.settings?.theme || 'nasdash');
      setGlobalFont(config.settings?.globalFont || 'Outfit');
      setBorderRadius(config.settings?.borderRadius ?? 12);
      setCardOpacity(config.settings?.cardOpacity ?? 0.8);
      
      if (config.settings?.backgroundImage !== undefined) setBackgroundImage(config.settings.backgroundImage);
      if (config.appearanceProfiles) setAppearanceProfiles(config.appearanceProfiles);
    }
  }, [config]);

  const toggleMode = async () => {
    const newMode = mode === 'light' ? 'dark' : 'light';
    setMode(newMode);
    if (newMode === 'light') {
      document.body.classList.add('light');
      localStorage.setItem('nd-theme', 'light');
    } else {
      document.body.classList.remove('light');
      localStorage.setItem('nd-theme', 'dark');
    }
    await updateConfig({ mode: newMode });
  };

  const handleThemeChange = async (newTheme: string) => {
    setTheme(newTheme);
    const light = isLightTheme(newTheme, mode, config?.settings?.customThemes);
    applyThemeClass(newTheme, light);
    setMode(light ? 'light' : 'dark');
    localStorage.setItem('nd-theme', light ? 'light' : 'dark');
    await updateConfig({ theme: newTheme });
  };

  // Outfit and Geist Mono ship with NasDash: they are the interface's own font
  // (`interfaceFont`); any other one is loaded by name (`globalFont`).
  const handleFontChange = async (font: string) => {
    if (font === 'Outfit' || font === 'Geist Mono') {
      setGlobalFont('Outfit');
      await updateConfig({ globalFont: 'Outfit', interfaceFont: font === 'Outfit' ? 'sans' : 'mono' });
      return;
    }
    setGlobalFont(font);
    await updateConfig({ globalFont: font });
  };

  const handleRadiusChange = (val: number) => {
    setBorderRadius(val);
    document.body.style.setProperty('--nd-card-radius', `${val}px`);
  };

  const handleRadiusSave = async (val: number) => {
    await updateConfig({ borderRadius: val });
  };

  const handleOpacityChange = (val: number) => {
    setCardOpacity(val);
    applyCardOpacity(val);
  };

  const handleOpacitySave = async (val: number) => {
    await updateConfig({ cardOpacity: val });
  };

  const handleSaveBackground = async () => {
    await updateConfig({ backgroundImage });
  };

  const handleApplyProfile = async (profile: AppearanceProfile) => {
    // A profile can name a theme deleted since.
    const settings = { ...profile.settings, ...(profile.settings.theme ? { theme: knownTheme(profile.settings.theme, config?.settings?.customThemes) } : {}) };
    if (settings.theme !== undefined) setTheme(settings.theme);
    if (settings.backgroundImage !== undefined) setBackgroundImage(settings.backgroundImage);
    if (settings.globalFont !== undefined) setGlobalFont(settings.globalFont);
    if (settings.borderRadius !== undefined) setBorderRadius(settings.borderRadius);
    if (settings.cardOpacity !== undefined) setCardOpacity(settings.cardOpacity);

    
    await updateConfig(settings);
  };

  const pickBackground = (url: string) => {
    // A wallpaper that follows the theme is a folder: nothing to load first.
    if (url.endsWith('/')) { setBackgroundImage(url); void updateConfig({ backgroundImage: url }); return; }
    const img = new Image();
    img.src = url;
    img.onload = async () => {
      setBackgroundImage(url);
      await updateConfig({ backgroundImage: url });
    };
  };

  const handleDeleteProfile = async (id: string) => {
    const updatedProfiles = appearanceProfiles.filter(p => p.id !== id);
    setAppearanceProfiles(updatedProfiles);
    await updateConfig({ appearanceProfiles: updatedProfiles });
    setConfirmDeleteProfile(null);
  };

  const confirmDialogs = (
    <>
      <ConfirmModal
        isOpen={!!confirmDeleteProfile}
        onClose={() => setConfirmDeleteProfile(null)}
        onConfirm={() => {
          if (confirmDeleteProfile) handleDeleteProfile(confirmDeleteProfile);
        }}
        title={t("Supprimer le profil")}
        description={t("Êtes-vous sûr de vouloir supprimer ce profil d'apparence ? Cette action est irréversible.")}
      />
    </>
  );

  return (
    <>
      <CalmeAppearance
        part={part}
        theme={theme}
        mode={mode}
        onThemeChange={handleThemeChange}
        onToggleMode={toggleMode}
        onOpenThemeGallery={onOpenThemeGallery}
        onEditTheme={onEditTheme}
        globalFont={globalFont}
        onFontChange={handleFontChange}
        borderRadius={borderRadius}
        onRadiusChange={handleRadiusChange}
        onRadiusSave={handleRadiusSave}
        cardOpacity={cardOpacity}
        onOpacityChange={handleOpacityChange}
        onOpacitySave={handleOpacitySave}
        backgroundImage={backgroundImage}
        setBackgroundImage={setBackgroundImage}
        onSaveBackground={handleSaveBackground}
        onClearBackground={async () => { setBackgroundImage(''); await updateConfig({ backgroundImage: '' }); }}
        onPickBackground={pickBackground}
        profiles={appearanceProfiles}
        onSaveProfile={async name => {
          if (!name.trim()) return;
          const updated = [...appearanceProfiles, { id: Date.now().toString(), name, settings: { theme, backgroundImage, globalFont, borderRadius, cardOpacity } }];
          setAppearanceProfiles(updated);
          await updateConfig({ appearanceProfiles: updated });
        }}
        onApplyProfile={handleApplyProfile}
        onRequestProfileDelete={setConfirmDeleteProfile}
      />
      {confirmDialogs}
    </>
  );
}
