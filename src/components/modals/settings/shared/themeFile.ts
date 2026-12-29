import { CUSTOM_THEME_LIMIT, newThemeId, readCustomTheme, type CustomTheme } from '@/lib/customThemes';

/** A theme as a file: its name and colours, for another installation or someone else. */
export function themeFile(theme: CustomTheme): string {
  return `${JSON.stringify({ nasdashTheme: 1, name: theme.name, base: theme.base, colors: theme.colors }, null, 2)}\n`;
}

export function downloadTheme(theme: CustomTheme) {
  const url = URL.createObjectURL(new Blob([themeFile(theme)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `nasdash-theme-${theme.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'custom'}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The theme of a file, under an id of its own; null when the file holds none. */
export function parseThemeFile(text: string): CustomTheme | null {
  if (text.length > 20_000) return null;
  try {
    const data = JSON.parse(text) as Record<string, unknown> | null;
    return data && data.nasdashTheme === 1 ? readCustomTheme({ ...data, id: newThemeId() }) : null;
  } catch { return null; }
}

export const canAddTheme = (themes: readonly CustomTheme[]) => themes.length < CUSTOM_THEME_LIMIT;
