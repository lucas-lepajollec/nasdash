import fs from 'node:fs';
import path from 'node:path';
import * as LucideIcons from 'lucide-react';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WIDGET_DEFINITIONS } from '@/widgets/definitions';
import { WidgetState } from './WidgetState';

describe('WidgetState', () => {
  it('says what is empty, and announces what is wrong', () => {
    expect(renderToStaticMarkup(<WidgetState title="Nothing yet" text="Add one" />)).toBe('<div class="nd-state"><span class="nd-state-title">Nothing yet</span><span class="nd-state-text">Add one</span></div>');
    expect(renderToStaticMarkup(<WidgetState error title="Unreachable" />)).toContain('role="status"');
  });

  it('is the only way a widget says it is empty', () => {
    const files = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? files(path.join(folder, entry.name)) : entry.name.endsWith('.tsx') ? [path.join(folder, entry.name)] : []);
    const root = path.join(process.cwd(), 'src');
    const loose = [...files(path.join(root, 'widgets')), ...files(path.join(root, 'components', 'widgets'))].filter(file => /ndc-empty|ndc-welcome/.test(fs.readFileSync(file, 'utf8')));
    expect(loose.map(file => path.relative(root, file))).toEqual([]);
  });
});

describe('widget icons', () => {
  it.each(WIDGET_DEFINITIONS.map(({ type, icon }) => [type, icon]))('%s has a symbol that exists', (_type, icon) => {
    expect(icon).toMatch(/^lucide:/);
    expect(LucideIcons).toHaveProperty(icon.slice('lucide:'.length));
  });
});
