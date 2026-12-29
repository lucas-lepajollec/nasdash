/** Soft edges from Appearance: surfaces fade over `px` instead of ending on a line. */
export function applySoftEdges(px: number) {
  if (px > 0) {
    document.body.style.setProperty('--nd-soft-edge', `${px}px`);
    document.body.setAttribute('data-soft-edges', 'on');
  } else {
    document.body.style.removeProperty('--nd-soft-edge');
    document.body.removeAttribute('data-soft-edges');
  }
}

/** Veil over the wallpaper from Appearance (0–0.8). */
export function applyWallpaperDim(amount: number) {
  if (amount > 0) document.body.style.setProperty('--nd-wallpaper-dim', String(amount));
  else document.body.style.removeProperty('--nd-wallpaper-dim');
}

/** The accent chosen in Appearance, over the theme's own; nothing brings the theme's back. */
export function applyAccent(accent?: string) {
  const { style } = document.body;
  if (accent && /^#[0-9a-f]{6}$/i.test(accent)) {
    style.setProperty('--nd-accent', accent);
    style.setProperty('--nd-accent-glow', `color-mix(in srgb, ${accent} 14%, transparent)`);
    style.setProperty('--nd-accent-dim', `color-mix(in srgb, ${accent} 50%, transparent)`);
  } else ['--nd-accent', '--nd-accent-glow', '--nd-accent-dim'].forEach(name => style.removeProperty(name));
}

/** The opacity of the surfaces (0–1), whatever the theme's card colour becomes; nothing brings the theme's back. */
export function applyCardOpacity(opacity?: number) {
  const { style } = document.body;
  if (opacity === undefined) { style.removeProperty('--nd-card-bg-opacity'); style.removeProperty('--nd-card-bg'); return; }
  style.setProperty('--nd-card-bg-opacity', String(opacity));
  style.setProperty('--nd-card-bg', `rgba(var(--nd-card-bg-rgb), ${opacity})`);
}
