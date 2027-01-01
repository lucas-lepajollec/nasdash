import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const source = path.join(process.cwd(), 'src');
const directory = path.join(source, 'app');
const read = (file: string) => fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const stylesheets = fs.readdirSync(directory).filter(name => name.endsWith('.css') && name !== 'tokens.css');
const files = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() ? files(path.join(folder, entry.name)) : entry.name.endsWith('.tsx') ? [path.join(folder, entry.name)] : []);

/** Every declaration of a stylesheet, with the selector it belongs to. */
const declarations = (name: string) => [...read(path.join(directory, name)).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
  body.split(';').map(line => /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*(?:!important)?\s*$/.exec(line)).filter(match => match !== null).map(([, property, value]) => ({ selector: selector.trim().replace(/\s+/g, ' '), property, value })));

describe('text (docs/DESIGN_SYSTEM.md)', () => {
  const roles = new Set([...read(path.join(directory, 'tokens.css')).matchAll(/--nd-type-([\w-]+):/g)].map(match => match[1]));
  // Icons and emoji drawn as text; the typefaces of the Quotes widget.
  const drawn = /icon|emoji|glyph/;
  const quotes = /ndw-quote-|ndw-quote--|ndw-style-sample/;
  const allowed: Record<string, (value: string, selector: string) => boolean> = {
    // clamp(): a figure that follows its widget. 16px on phones keeps iOS from zooming into a field.
    'font-size': (value, selector) => value === 'var(--nd-fs-unit)' || value.startsWith('clamp(') || value === '16px' || (drawn.test(selector) && value.startsWith('var(--nd-fs-')),
    'font-weight': value => value === '400' || value === '500',
    // 1: a single line beside or inside something drawn.
    'line-height': value => value === '1',
    'letter-spacing': (value, selector) => value === '0' || value === 'inherit' || value.startsWith('var(--nd-track-') || selector.startsWith('body['),
    'font-family': value => value === 'inherit' || value.startsWith('var(--nd-font-'),
    font: value => value === 'inherit' || roles.has(/^var\(--nd-type-([\w-]+)\)$/.exec(value)?.[1] ?? ''),
  };

  it.each(stylesheets)('%s takes its text from the shared roles', name => {
    const loose = declarations(name).filter(({ selector, property, value }) => !quotes.test(selector) && allowed[property]?.(value, selector) === false);
    expect(loose.map(({ selector, property, value }) => `${selector} { ${property}: ${value} }`)).toEqual([]);
  });

  it('components take their text from the shared roles', () => {
    // The page shown when everything else failed has no stylesheet; the terminal draws on a canvas.
    const own = new Set(['global-error.tsx', 'TerminalPane.tsx']);
    const loose = files(source).filter(file => !own.has(path.basename(file))).flatMap(file => fs.readFileSync(file, 'utf8').split('\n')
      .filter(line => /fontSize: *['"\d][^v]|fontWeight:|lineHeight:|letterSpacing:(?! *'var\(--nd-track)/.test(line) || [...line.matchAll(/var\(--nd-type-([\w-]+)\)/g)].some(match => !roles.has(match[1])))
      .map(line => `${path.relative(source, file)}: ${line.trim()}`));
    expect(loose).toEqual([]);
  });

  it('keeps the digits of figures the same width', () => {
    const loose = stylesheets.flatMap(name => [...read(path.join(directory, name)).matchAll(/([^{}]+)\{([^{}]*)\}/g)])
      .filter(([, , body]) => /font: var\(--nd-type-(?:display|figure|value)/.test(body) && !/font: var[\s\S]*font-variant-numeric: tabular-nums/.test(body))
      .map(([, selector]) => selector.trim());
    expect(loose).toEqual([]);
  });

  it('sets upper case together with its letter spacing', () => {
    const upper = new Set(['var(--nd-type-section)', 'var(--nd-type-label)']);
    const loose = stylesheets.flatMap(name => [...read(path.join(directory, name)).matchAll(/([^{}]+)\{([^{}]*)\}/g)])
      .filter(([, , body]) => upper.has(/(?:^|[;\s])font:\s*([^;!]+?)\s*(?:!|;|$)/.exec(body)?.[1] ?? '') && !(body.includes('text-transform: uppercase') && body.includes('--nd-track-label')))
      .map(([, selector]) => selector.trim());
    expect(loose).toEqual([]);
  });
});

describe('themes', () => {
  const channel = (value: number) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = (rgb: number[]) => 0.2126 * channel(rgb[0] / 255) + 0.7152 * channel(rgb[1] / 255) + 0.0722 * channel(rgb[2] / 255);
  const contrast = (a: number[], b: number[]) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = (value: string) => [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  const themes = [...read(path.join(directory, 'themes.css')).matchAll(/\.theme-([\w-]+)\s*\{([^}]*--nd-text-dimmed[^}]*)\}/g)];

  it.each(themes.map(match => [match[1], match[2]] as const))('%s: words stay readable on a main and on a delete button', (_name, block) => {
    // tokens.css: white under this lightness (OKLCH), near black above it.
    const limit = Number(/--nd-on-accent: oklch\(from var\(--nd-accent\) clamp\(0\.18, \(([\d.]+) - l\)/.exec(read(path.join(directory, 'tokens.css')))?.[1]);
    for (const name of ['accent', 'red']) {
      const value = new RegExp(`--nd-${name}:\\s*(#[\\da-f]{6})`, 'i').exec(block)?.[1];
      if (!value) continue;
      const [r, g, b] = hex(value).map(part => channel(part / 255));
      const lightness = 0.2104542553 * Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) + 0.793617785 * Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b) - 0.0040720468 * Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
      expect(contrast(hex(value), lightness < limit ? [255, 255, 255] : [18, 18, 18])).toBeGreaterThanOrEqual(3.9);
    }
  });

  it.each(themes.map(match => [match[1], match[2]] as const))('%s: secondary text stays readable on its cards', (_name, block) => {
    const value = (name: string) => new RegExp(`--nd-${name}:\\s*([^;]+);`).exec(block)?.[1].trim() ?? '';
    const card = value('card-bg-rgb').split(',').map(Number);
    // Two themes have a soft main text themselves: theirs cannot reach 4.5.
    expect(contrast(hex(value('text-dimmed')), card)).toBeGreaterThanOrEqual(3.6);
    expect(contrast(hex(value('text-muted')), card)).toBeGreaterThanOrEqual(4.2);
  });

  const light = themes.filter(([, , block]) => luminance(hex(/--nd-bg:\s*(#[\da-f]{6})/i.exec(block)![1])) > 0.4);
  it.each(light.map(match => [match[1], match[2]] as const))('%s: paper lighter than what is behind it, and colours one can read on it', (_name, block) => {
    const value = (name: string) => new RegExp(`--nd-${name}:\\s*([^;]+);`).exec(block)?.[1].trim() ?? '', card = value('card-bg-rgb').split(',').map(Number), text = hex(value('text')), ground = hex(value('bg'));
    expect(luminance(card)).toBeGreaterThan(luminance(ground));
    for (const name of ['accent', 'green', 'yellow', 'orange', 'red', 'purple', 'blue']) expect([name, contrast(hex(value(name)), card) >= 3.9]).toEqual([name, true]);
    // What the page really uses (design-calme.css): the text blended into the ground.
    const rule = /\.light\[class\*="theme-"\] \{([^}]*)\}/.exec(read(path.join(directory, 'design-calme.css')))![1];
    const blend = (name: string) => { const share = Number(new RegExp(`--nd-text-${name}:[^;]*?(\\d+)%`).exec(rule)![1]) / 100; return text.map((part, index) => part * share + ground[index] * (1 - share)); };
    expect(contrast(blend('muted'), card)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(blend('dimmed'), card)).toBeGreaterThanOrEqual(3.6);
  });
});
