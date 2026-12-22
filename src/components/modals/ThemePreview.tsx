import type { THEME_GALLERY } from './ThemeGalleryView';

/** A theme drawn small: its header and three cards. The frame around it comes from <Choices>. */
export function ThemePreview({ theme }: { theme: (typeof THEME_GALLERY)[number] }) {
  return (
    <span className="ndc-theme-mini" style={{ background: theme.bg }}>
      <span className="ndc-theme-bar">
        <span style={{ width: 14, background: theme.accent }} />
        <span style={{ width: 18, background: theme.text, opacity: 0.35 }} />
        <span style={{ width: 12, background: theme.text, opacity: 0.35 }} />
      </span>
      <span className="ndc-theme-cards">
        {[0, 1, 2].map(i => <span key={i} style={{ background: theme.cardBg, border: `1px solid ${theme.subcardBg}` }} />)}
      </span>
    </span>
  );
}

/** A wallpaper in its frame. */
export function WallpaperPreview({ url }: { url: string }) {
  return <span className="ndc-wallpaper" style={{ backgroundImage: `url("${url}")` }} />;
}
