import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { Button, IconButton } from './Button';

describe('Button', () => {
  it('is a plain button unless told otherwise, so it never sends a form by accident', () => {
    expect(renderToStaticMarkup(<Button>Save</Button>)).toBe('<button type="button" class="nd-button nd-button--secondary nd-button--m">Save</button>');
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toContain('type="submit"');
  });

  it('cannot be pressed twice while it works, and keeps its label', () => {
    const html = renderToStaticMarkup(<Button variant="primary" busy>Save</Button>);
    expect(html).toContain('disabled=""');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Save');
    expect(html).toContain('nd-spinner');
  });

  it('is a real link when it leads somewhere', () => {
    const html = renderToStaticMarkup(<Button href="/login" variant="link">Sign in</Button>);
    expect(html).toMatch(/^<a href="\/login"/);
    expect(html).not.toContain('type=');
  });
});

describe('IconButton', () => {
  it('always says what it does', () => {
    const html = renderToStaticMarkup(<IconButton label="Close"><svg /></IconButton>);
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('title="Close"');
    expect(renderToStaticMarkup(<IconButton label="Delete Home" title="Delete"><svg /></IconButton>)).toContain('title="Delete"');
  });

  it('shows and tells that it stays pressed', () => {
    expect(renderToStaticMarkup(<IconButton label="Edit" pressed><svg /></IconButton>)).toContain('aria-pressed="true"');
    expect(renderToStaticMarkup(<IconButton label="Edit"><svg /></IconButton>)).not.toContain('aria-pressed');
  });
});

/**
 * Whatever is pressed is a component of this folder, except what has a part of
 * its own: navigation, a row, a card or a handle
 * (docs/DESIGN_INVENTORY.md, parts 4 to 8).
 */
describe('raw <button> elements', () => {
  const OTHER_PARTS = new RegExp([
    // Navigation, drawn with the header, the dock, the settings and the phone's sheet.
    'nd-header-tab-link|nd-dock-item|nd-dock-mobile-btn|ndc-settings-nav-item|nd-sheet-page|nd-page-dot|ndc-crumb-link',
    // One icon or picture of a window that closes when it is pressed; the current colour, which opens its window.
    'nd-icon-cell|ndc-swatch-button',
    // Rows and cards pressed as a whole, titles that fold.
    'ndc-int-tile|ndc-help-card|ndc-lib-row|nd-news-item|ndc-set-list-item|nd-sheet-action|ndc-cal-|ndc-fleet-edit|ndc-setup-step|ndc-sub-head|ndw-family-row|ndw-pve-history-line|ndw-bookmark|ndw-music-next-row|ndw-music-playlist-head|ndw-photo|ndw-slide|ndw-media-shelf-thumb|ndc-map|ndw-api-node-toggle|ndc-bookmark-fold|is-drop-inside|nd-page-empty-slot|nd-page-signature|ndc-report-drop|handleSelect',
    // Handles, a drop-down field, the seek bar.
    'nd-look-pick|nd-toast-open|grip|drag|handle|nd-sheet-grabber|GripVertical|nd-input|ndw-music-seek|BookmarksWidgetTab',
  ].join('|'));

  it('are only used for the other parts of the interface', () => {
    const root = path.join(process.cwd(), 'src');
    const files = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? files(path.join(folder, entry.name)) : /(?<!\.test)\.tsx$/.test(entry.name) ? [path.join(folder, entry.name)] : []);
    const loose: string[] = [];
    // global-error.tsx is shown when nothing else works: it stands alone.
    for (const file of files(root).filter(name => !name.includes(`${path.sep}ui${path.sep}`) && !name.endsWith('global-error.tsx'))) {
      const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const visit = (node: ts.Node) => {
        if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'button' && !OTHER_PARTS.test(node.getText())) {
          loose.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.openingElement.getText().slice(0, 90)}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    expect(loose).toEqual([]);
  });
});
