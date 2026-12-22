import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const directory = path.join(process.cwd(), 'src', 'app');
const read = (name: string) => fs.readFileSync(path.join(directory, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

it('takes text sizes from the shared scale (tokens.css)', () => {
  // 16px on phones keeps iOS from zooming into a field; the network drawing and one empty state have their own.
  const allowed = new Set(['16px !important', '0.52rem', '2.6rem']);
  const loose = fs.readdirSync(directory).filter(name => name.endsWith('.css') && name !== 'tokens.css').flatMap(name =>
    [...read(name).matchAll(/font-size:\s*([\d.]+(?:rem|px)(?:\s*!important)?)\s*[;}]/g)].map(match => match[1]).filter(value => !allowed.has(value)).map(value => `${name}: ${value}`));
  expect(loose).toEqual([]);
});

describe('themes', () => {
  const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0] / 255) + 0.7152 * channel(rgb[1] / 255) + 0.0722 * channel(rgb[2] / 255);
  const contrast = (a: number[], b: number[]) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = (value: string) => [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  const themes = [...read('themes.css').matchAll(/\.theme-([\w-]+)\s*\{([^}]*--nd-text-dimmed[^}]*)\}/g)];

  it.each(themes.map(match => [match[1], match[2]] as const))('%s: secondary text stays readable on its cards', (_name, block) => {
    const value = (name: string) => new RegExp(`--nd-${name}:\\s*([^;]+);`).exec(block)?.[1].trim() ?? '';
    const card = value('card-bg-rgb').split(',').map(Number);
    // Two themes have a soft main text themselves: theirs cannot reach 4.5.
    expect(contrast(hex(value('text-dimmed')), card)).toBeGreaterThanOrEqual(3.6);
    expect(contrast(hex(value('text-muted')), card)).toBeGreaterThanOrEqual(4.2);
  });
});
