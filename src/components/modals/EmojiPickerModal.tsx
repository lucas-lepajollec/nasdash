'use client';

import { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Ban, ImagePlus, Search, Palette } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { EMOJI_CATEGORIES } from '@/lib/constants';
import { Emoji, EMOJI_TO_LUCIDE, normalizeEmoji } from '../shared/Emoji';
import { useConfig } from '@/hooks/useConfig';
import ThemeGalleryView from './ThemeGalleryView';
import { useDialogAccessibility } from '@/hooks/useDialogAccessibility';
import { useI18n } from '@/i18n/I18nProvider';

interface EmojiPickerModalProps {
  initialEmoji?: string;
  onSelect: (emoji: string) => void;
  onClose: () => void;
  title?: string;
  allowNone?: boolean;
  /** Offers to import a logo (an image file), chosen as the icon. */
  allowLogo?: boolean;
}

const ALL_EMOJIS = Object.keys(EMOJI_TO_LUCIDE);
const ALL_LUCIDE_ICONS = Object.values(EMOJI_TO_LUCIDE);

export default function EmojiPickerModal({ 
  initialEmoji, 
  onSelect, 
  onClose, 
  title,
  allowNone = true,
  allowLogo = false,
}: EmojiPickerModalProps) {
  const { t } = useI18n();
  const { config } = useConfig();
  const emojiTheme = config?.settings?.emojiTheme || 'native';
  const isLucideActive = emojiTheme === 'lucide';
  
  const modalTitle = title || (isLucideActive ? "Choisir une icône" : "Choisir un émoji");
  
  const [searchQuery, setSearchQuery] = useState('');
  const [emoji, setEmoji] = useState(initialEmoji || '');
  const [showGallery, setShowGallery] = useState(false);
  const dialogRef = useDialogAccessibility(onClose);
  const galleryDialogRef = useDialogAccessibility(() => setShowGallery(false), showGallery);

  // Filter Emojis semantically
  const filteredEmojis = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return ALL_EMOJIS;

    return ALL_EMOJIS.filter(e => {
      // 1. Direct char match
      if (e.includes(q)) return true;
      // 2. Semantic Lucide map name match
      const mapped = EMOJI_TO_LUCIDE[normalizeEmoji(e)];
      if (mapped && mapped.toLowerCase().includes(q)) return true;
      // 3. Category match
      for (const [cat, list] of Object.entries(EMOJI_CATEGORIES)) {
        if (cat.toLowerCase().includes(q) && list.includes(e)) return true;
      }
      return false;
    });
  }, [searchQuery]);

  // Filter Lucide icons
  const filteredLucideIcons = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return ALL_LUCIDE_ICONS;
    
    return ALL_LUCIDE_ICONS.filter(name => name.toLowerCase().includes(q));
  }, [searchQuery]);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const importLogo = async (file: File) => {
    setUploading(true);
    setUploadError('');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/upload', { method: 'POST', body: form });
      if (!response.ok) throw new Error();
      const { url } = await response.json() as { url?: string };
      if (!url) throw new Error();
      handleSelect(url);
    } catch {
      setUploadError(t('icons.importFailed'));
    } finally {
      setUploading(false);
    }
  };

  const handleSelect = (e: string) => {
    setEmoji(e);
    onSelect(e);
    onClose();
  };

  return createPortal(
    <div className="nd-modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ zIndex: 10000 }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={modalTitle} tabIndex={-1} className="nd-modal" onClick={(e) => e.stopPropagation()} style={{ width: 440, maxWidth: '95%', maxHeight: '80vh', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <h3 style={{ fontSize: 'var(--nd-fs-lead)', fontWeight: 700, margin: 0, color: 'var(--nd-text)' }}>{modalTitle}</h3>
          <button aria-label={t("Fermer")} onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--nd-text-muted)', padding: 4 }}>
            <X size={16} />
          </button>
        </div>

        {/* Unified Search Input */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, color: 'var(--nd-text-muted)' }} />
          <input
            type="text"
            aria-label={isLucideActive ? t("Rechercher une icône") : t("Rechercher un émoji")}
            data-dialog-autofocus
            placeholder={isLucideActive ? t("Rechercher une icône (ex: server, cloud, home...)") : t("Rechercher un émoji (ex: maison, dev, café...)")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              height: 36,
              paddingLeft: 32,
              paddingRight: 10,
              borderRadius: 10,
              border: '1px solid var(--nd-card-border)',
              background: 'var(--nd-subcard-bg)',
              color: 'var(--nd-text)',
              fontSize: 'var(--nd-fs-body)',
              outline: 'none',
              transition: 'border-color 0.2s'
            }}
            className="nd-input-focus"
            autoFocus
          />
        </div>

        {/* Scrollable grid area */}
        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16, paddingLeft: 4, paddingRight: 8 }}>
          {allowLogo && !searchQuery && config?.demoMode !== true && (
            <label className="nd-btn nd-icon-import" aria-busy={uploading || undefined}>
              {uploading ? <span className="nd-spinner" aria-hidden="true" /> : <ImagePlus size={14} aria-hidden="true" />}
              {t('icons.importLogo')}
              <input type="file" accept=".png,.jpg,.jpeg,.webp,.svg,.ico" hidden disabled={uploading} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void importLogo(file); }} />
            </label>
          )}
          {uploadError && <p role="alert" className="ndc-dialog-hint" style={{ color: 'var(--nd-red)', margin: 0 }}>{uploadError}</p>}
          {allowNone && !searchQuery && (
            <button 
              onClick={() => handleSelect('')}
              className="nd-btn" 
              style={{ width: '100%', padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: emoji === '' ? 'var(--nd-accent-glow)' : 'var(--nd-subcard-bg)', border: '1px solid var(--nd-card-border)', borderRadius: '8px', fontSize: 'var(--nd-fs-body)', flexShrink: 0 }}
            >
              <Ban size={14} /> {t("Aucun")}
            </button>
          )}

          {/* Emojis View */}
          {!isLucideActive && filteredEmojis.length > 0 && (
            <div>
              <div style={{ fontSize: 'var(--nd-fs-small)', fontWeight: 700, color: 'var(--nd-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                {t("🎨 Emojis disponibles (")}{filteredEmojis.length})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))', gap: 6 }}>
                {filteredEmojis.map((e) => {
                  const isSelected = emoji === e;
                  return (
                    <button
                      key={e}
                      onClick={() => handleSelect(e)}
                      style={{
                        width: 36, height: 36, borderRadius: '8px', fontSize: 'var(--nd-fs-head-m)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', border: '1px solid var(--nd-card-border)',
                        background: isSelected ? 'var(--nd-accent-glow)' : 'var(--nd-subcard-bg)',
                        outline: isSelected ? '1px solid var(--nd-accent)' : 'none',
                        transition: 'all 0.1s ease-in-out'
                      }}
                    >
                      <Emoji emoji={e} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lucide Icons View */}
          {isLucideActive && filteredLucideIcons.length > 0 && (
            <div>
              <div style={{ fontSize: 'var(--nd-fs-small)', fontWeight: 700, color: 'var(--nd-text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                {t("✨ Icônes Vectorielles (Lucide) (")}{filteredLucideIcons.length})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(36px, 1fr))', gap: 6 }}>
                {filteredLucideIcons.map((name) => {
                  const iconKey = `lucide:${name}`;
                  const isSelected = emoji === iconKey;
                  const IconComp = (LucideIcons as any)[name];

                  if (!IconComp) return null;

                  return (
                    <button
                      key={name}
                      onClick={() => handleSelect(iconKey)}
                      title={name}
                      style={{
                        width: 36, height: 36, borderRadius: '8px',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        cursor: 'pointer', border: '1px solid var(--nd-card-border)',
                        background: isSelected ? 'var(--nd-accent-glow)' : 'var(--nd-subcard-bg)',
                        outline: isSelected ? '1px solid var(--nd-accent)' : 'none',
                        color: isSelected ? 'var(--nd-accent)' : 'var(--nd-text-muted)',
                        transition: 'all 0.1s ease-in-out'
                      }}
                      onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.color = 'var(--nd-text)'; }}
                      onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.color = 'var(--nd-text-muted)'; }}
                    >
                      <IconComp size={18} strokeWidth={2} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {((!isLucideActive && filteredEmojis.length === 0) || (isLucideActive && filteredLucideIcons.length === 0)) && (
            <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--nd-text-muted)', fontSize: 'var(--nd-fs-note)' }}>
              {t("Aucun élément ne correspond à votre recherche \"")}{searchQuery}"
            </div>
          )}
        </div>

        {/* Footer Link to Icon & Emoji Gallery */}
        <div style={{
          borderTop: '1px solid rgba(255, 255, 255, 0.05)',
          paddingTop: 8,
          marginTop: -4,
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          flexShrink: 0
        }}>
          <button
            onClick={() => setShowGallery(true)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--nd-text-muted)',
              fontSize: 'var(--nd-fs-small)',
              fontWeight: 500,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              opacity: 0.7,
              transition: 'all 0.2s ease-in-out'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.color = 'var(--nd-accent)';
              e.currentTarget.style.opacity = '1';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.color = 'var(--nd-text-muted)';
              e.currentTarget.style.opacity = '0.7';
            }}
          >
            <Palette size={12} /> {t("Galerie des bibliothèques d'icônes")}
          </button>
        </div>

        {showGallery && (
          <div className="nd-modal-overlay" onClick={() => setShowGallery(false)} style={{ zIndex: 10001 }}>
            <div ref={galleryDialogRef} role="dialog" aria-modal="true" aria-label={t("Galerie des icônes")} tabIndex={-1} className="nd-modal" onClick={(e) => e.stopPropagation()} style={{ width: 850, maxWidth: '95%', height: '85vh', padding: 0, overflow: 'hidden' }}>
              <ThemeGalleryView
                currentTheme={config?.settings?.theme || 'default'}
                onSelectTheme={async () => {}}
                onClose={() => setShowGallery(false)}
                initialTab="emojis"
              />
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
