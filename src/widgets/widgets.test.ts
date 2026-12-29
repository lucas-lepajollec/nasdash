import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WIDGET_DEFINITIONS } from './definitions';

const root = path.join(process.cwd(), 'src', 'widgets');

describe('widget folders', () => {
  it('gives the settings button of the edit mode to the types that have general options, and only to them', () => {
    // Anything else is set in the widget itself or in the integrations: no page, no button (`PageView`), no row that opens.
    const general = WIDGET_DEFINITIONS.filter(definition => definition.settingsTab);
    expect(general.map(definition => definition.type).sort()).toEqual(['bookmarks', 'calendar', 'clock', 'devices', 'markets', 'network-topology', 'quotes', 'rss', 'service-category', 'weather']);
    const modal = fs.readFileSync(path.join(process.cwd(), 'src/components/modals/SettingsModal.tsx'), 'utf8');
    for (const { type, settingsTab } of general) expect(modal, type).toContain(`currentTab === '${settingsTab}' &&`);
    expect([...modal.matchAll(/currentTab === '(widget-[a-z]+)'/g)].map(match => match[1]).sort()).toEqual(general.map(definition => definition.settingsTab).sort());
  });

  it('has one folder per definition, each with a view listed in views.ts', () => {
    const views = fs.readFileSync(path.join(root, 'views.ts'), 'utf8');
    for (const { type, sizes } of WIDGET_DEFINITIONS) {
      expect(fs.existsSync(path.join(root, type, 'definition.ts')), type).toBe(true);
      expect(fs.existsSync(path.join(root, type, 'view.tsx')), type).toBe(true);
      expect(views, type).toContain(`'${type}':`);
      // Sizes: sorted whole columns, the default being one of them.
      expect([...sizes.formats].sort((a, b) => a - b), type).toEqual(sizes.formats);
      expect(sizes.formats.every(size => Number.isInteger(size) && size >= 1 && size <= 24), type).toBe(true);
      expect(sizes.formats, type).toContain(sizes.default);
    }
    const folders = fs.readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
    expect(folders.sort()).toEqual(WIDGET_DEFINITIONS.map(definition => definition.type).sort());
  });
});
