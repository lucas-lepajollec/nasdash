#!/usr/bin/env node
/**
 * Builds the index the settings search uses to find a single option, not only
 * a section: every row, field and heading of each settings section (Calme
 * controls), with the texts around it (hint, choices) as search words.
 *
 *   node scripts/settings-search-index.mjs          writes the index
 *   node scripts/settings-search-index.mjs --check  fails when it is out of date
 *
 * Sections come from `SettingsModal.tsx` (`currentTab === '<id>' && <Tab />`),
 * with the local files each section imports (Appearance's Calme page…). Only
 * texts given as `t('…')` are indexed: they are translated when searching.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const modal = join(root, 'src/components/modals/SettingsModal.tsx');
const settingsDir = join(root, 'src/components/modals/settings');
const output = join(settingsDir, 'searchIndex.ts');
const CONTROLS = new Set(['CalmeRow', 'CalmeField', 'CalmeHeading']);

const resolveFile = (from, specifier) => {
  const base = specifier.startsWith('@/') ? join(root, 'src', specifier.slice(2)) : resolve(dirname(from), specifier);
  return ['.tsx', '.ts', '/index.tsx'].map(extension => base + extension).find(existsSync);
};

/** Each section id and the component that draws it, then the component's file. */
function sections() {
  const source = readFileSync(modal, 'utf8');
  const imports = new Map();
  for (const [, names, specifier] of source.matchAll(/import \{([^}]+)\} from '([^']+)'/g)) {
    for (const name of names.split(',').map(item => item.trim()).filter(Boolean)) imports.set(name, specifier);
  }
  const found = new Map();
  for (const [, id, component] of source.matchAll(/\(?currentTab(?: as string)?\)? === '([\w-]+)' && \(?\s*<(\w+)/g)) {
    const specifier = imports.get(component);
    const file = specifier && resolveFile(modal, specifier);
    if (file && !found.has(id)) found.set(id, file);
  }
  return found;
}

/** A file and the settings files it imports (one level: a section split in two files). */
function filesOf(file) {
  const files = [file];
  const source = readFileSync(file, 'utf8');
  for (const [, specifier] of source.matchAll(/from '(\.{1,2}\/[^']+)'/g)) {
    const local = resolveFile(file, specifier);
    if (local && local.startsWith(join(settingsDir, 'tabs')) && !files.includes(local)) files.push(local);
  }
  return files;
}

/** The key of a `t('…')` call, if the node is one. */
function translationKey(node) {
  if (!node || !ts.isCallExpression(node) || !ts.isIdentifier(node.expression) || node.expression.text !== 't') return undefined;
  const [first] = node.arguments;
  return first && (ts.isStringLiteral(first) || ts.isNoSubstitutionTemplateLiteral(first)) ? first.text : undefined;
}

function keysIn(node, keys = []) {
  const key = translationKey(node);
  if (key) keys.push(key);
  ts.forEachChild(node, child => { keysIn(child, keys); });
  return keys;
}

function entriesOf(file) {
  const sourceFile = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const entries = [];
  const visit = node => {
    const opening = ts.isJsxElement(node) ? node.openingElement : ts.isJsxSelfClosingElement(node) ? node : undefined;
    const tag = opening && ts.isIdentifier(opening.tagName) ? opening.tagName.text : undefined;
    if (opening && tag && CONTROLS.has(tag)) {
      let label;
      if (tag === 'CalmeHeading' && ts.isJsxElement(node)) {
        const child = node.children.find(item => ts.isJsxExpression(item) && translationKey(item.expression));
        label = child && translationKey(child.expression);
      } else {
        const attribute = opening.attributes.properties.find(item => ts.isJsxAttribute(item) && item.name.getText(sourceFile) === 'label');
        const expression = attribute?.initializer && ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : undefined;
        label = translationKey(expression);
      }
      if (label) {
        // Its hint and its choices, but not the controls nested in it (they have their own entry).
        const words = [];
        for (const property of opening.attributes.properties) words.push(...keysIn(property));
        if (ts.isJsxElement(node)) for (const child of node.children) {
          const nested = ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child) ? (ts.isJsxElement(child) ? child.openingElement : child).tagName.getText(sourceFile) : '';
          if (!CONTROLS.has(nested)) words.push(...keysIn(child));
        }
        entries.push({ label, words: [...new Set(words.filter(word => word !== label))] });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return entries;
}

const index = [];
for (const [tab, file] of [...sections()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const seen = new Set();
  for (const part of filesOf(file)) {
    for (const entry of entriesOf(part)) {
      if (seen.has(entry.label)) continue;
      seen.add(entry.label);
      index.push({ tab, ...entry });
    }
  }
}

const text = `// Generated by scripts/settings-search-index.mjs from the settings sections: do not edit.
// Run \`npm run settings:index\` after changing a settings page.

/** One option of a settings section: its label and the texts around it, as translation keys. */
export interface SettingsIndexEntry { tab: string; label: string; words: readonly string[] }

export const SETTINGS_INDEX: readonly SettingsIndexEntry[] = ${JSON.stringify(index, null, 2).replace(/"(tab|label|words)":/g, '$1:')};
`;

if (process.argv.includes('--check')) {
  if (!existsSync(output) || readFileSync(output, 'utf8') !== text) {
    console.error(`${relative(root, output)} is out of date: run npm run settings:index.`);
    process.exit(1);
  }
  console.log(`Settings search index up to date (${index.length} options).`);
} else {
  writeFileSync(output, text);
  console.log(`Wrote ${relative(root, output)} (${index.length} options).`);
}
