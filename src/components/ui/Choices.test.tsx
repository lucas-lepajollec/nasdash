import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox, CheckRow, Radio, Switch } from './Checks';
import { Chip, Choices, moveChoice, OptionCard, Segmented, Swatch, Tabs } from './Choices';

const options = [{ value: 'a', label: 'First' }, { value: 'b', label: 'Second' }];
const none = () => {};
const count = (html: string, text: string) => html.split(text).length - 1;

describe('groups where one is chosen', () => {
  it('say which one, and take a single stop of the Tab key', () => {
    const tabs = renderToStaticMarkup(<Tabs label="Lists" value="b" options={options} onChange={none} />);
    expect(tabs).toContain('role="tablist" aria-label="Lists"');
    expect(tabs).toMatch(/aria-selected="true" tabindex="0"[^>]*>Second/);
    expect(count(tabs, 'tabindex="0"')).toBe(1);

    const segments = renderToStaticMarkup(<Segmented label="Mode" value="a" options={options} onChange={none} />);
    expect(segments).toContain('role="radiogroup" aria-label="Mode"');
    expect(segments).toMatch(/aria-checked="true" tabindex="0"[^>]*>First/);
  });

  it('can be reached when nothing is chosen yet', () => {
    const html = renderToStaticMarkup(<Choices label="Wallpaper" value={undefined} options={[{ value: 'a', label: 'Forest', preview: null }, { value: 'b', label: 'Sea', preview: null }]} onChange={none} />);
    expect(count(html, 'aria-checked="true"')).toBe(0);
    expect(html).toMatch(/aria-label="Forest"[^>]*tabindex="0"/);
    expect(count(html, 'tabindex="0"')).toBe(1);
  });

  it('keep what is not a tab out of the list of tabs', () => {
    const html = renderToStaticMarkup(<Tabs label="Lists" value="a" options={options} onChange={none} end={<i>refresh</i>} />);
    expect(html).toContain('</div><i>refresh</i></div>');
  });
});

describe('moveChoice', () => {
  const entry = () => ({ focus: vi.fn(), click: vi.fn() });
  const press = (key: string, from: number, follow?: boolean) => {
    const entries = [entry(), entry(), entry()];
    const preventDefault = vi.fn();
    moveChoice({ key, target: entries[from], currentTarget: { querySelectorAll: () => entries }, preventDefault } as unknown as React.KeyboardEvent<HTMLElement>, follow);
    return { focused: entries.findIndex(item => item.focus.mock.calls.length), chosen: entries.findIndex(item => item.click.mock.calls.length), prevented: preventDefault.mock.calls.length > 0 };
  };
  it('goes round with the arrows and jumps to both ends', () => {
    expect(press('ArrowRight', 0)).toMatchObject({ focused: 1, chosen: 1 });
    expect(press('ArrowDown', 2).chosen).toBe(0);
    expect(press('ArrowLeft', 0).chosen).toBe(2);
    expect(press('Home', 2).chosen).toBe(0);
    expect(press('End', 0).chosen).toBe(2);
  });
  it('only moves when choosing would close the window, and leaves other keys alone', () => {
    expect(press('ArrowRight', 0, false)).toMatchObject({ focused: 1, chosen: -1 });
    expect(press('a', 0)).toEqual({ focused: -1, chosen: -1, prevented: false });
  });
});

describe('single choices', () => {
  it('a chip tells whether it is chosen, unless it is a shortcut', () => {
    expect(renderToStaticMarkup(<Chip pressed={false}>Docker</Chip>)).toContain('aria-pressed="false"');
    expect(renderToStaticMarkup(<Chip tone="accent">5 min</Chip>)).not.toContain('aria-pressed');
    expect(renderToStaticMarkup(<Chip onRemove={none} removeLabel="Remove 5 min">5 min</Chip>)).toContain('aria-label="Remove 5 min"');
  });
  it('a card is a toggle, or one radio of a group', () => {
    expect(renderToStaticMarkup(<OptionCard icon={null} title="Clock" detail="The time" picked />)).toContain('aria-pressed="true"');
    expect(renderToStaticMarkup(<OptionCard radio icon={null} title="Private" detail="Sign in first" picked />)).toContain('role="radio" aria-checked="true"');
  });
  it('a colour says its name', () => {
    expect(renderToStaticMarkup(<Swatch color="#fff" label="White" checked onSelect={none} />)).toContain('aria-label="White"');
  });
});

describe('yes or no', () => {
  it('a switch has a name, and cannot be pressed twice while it works', () => {
    expect(renderToStaticMarkup(<Switch label="Outlines" checked onChange={none} />)).toContain('role="switch" aria-checked="true" aria-label="Outlines"');
    expect(renderToStaticMarkup(<Switch checked={false} onChange={none}>Magnet</Switch>)).toContain('Magnet');
    expect(renderToStaticMarkup(<Switch label="Blocking" checked busy onChange={none} />)).toContain('disabled=""');
  });
  it('boxes are real ones, inside their label', () => {
    expect(renderToStaticMarkup(<CheckRow checked onChange={none}>CPU</CheckRow>)).toMatch(/^<label[^>]*><input type="checkbox"[^>]*checked=""\/>CPU<\/label>$/);
    expect(renderToStaticMarkup(<Radio name="city" checked={false} onSelect={none}>Paris</Radio>)).toMatch(/<label[^>]*><input type="radio"[^>]*name="city"/);
    expect(renderToStaticMarkup(<Checkbox checked={false} onChange={none} aria-label="All" />)).toContain('aria-label="All"');
  });
});

/** Tabs, radios, switches and boxes come from this folder: none is written by hand elsewhere. */
describe('hand-made choices', () => {
  // The dock is navigation with its own drawing; the drop-down list is a field; the containers are cards.
  const OWN = ['TabDock.tsx'];
  it('do not exist', () => {
    const root = path.join(process.cwd(), 'src');
    const files = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? files(path.join(folder, entry.name)) : /(?<!\.test)\.tsx$/.test(entry.name) ? [path.join(folder, entry.name)] : []);
    const loose = files(root)
      .filter(file => !file.includes(`${path.sep}ui${path.sep}`) && !OWN.includes(path.basename(file)))
      .filter(file => /role="(?:tab|radio|switch|checkbox)"|type="(?:checkbox|radio)"/.test(fs.readFileSync(file, 'utf8')))
      .map(file => path.relative(root, file));
    expect(loose).toEqual([]);
  });
  it('nor do search fields, numbers and state dots', () => {
    const root = path.join(process.cwd(), 'src');
    const files = (folder: string): string[] => fs.readdirSync(folder, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? files(path.join(folder, entry.name)) : /(?<!\.test)\.tsx$/.test(entry.name) ? [path.join(folder, entry.name)] : []);
    const loose = files(root)
      .filter(file => !file.includes(`${path.sep}ui${path.sep}`))
      .filter(file => /type="search"|className="nd-(?:figure|figures|dot|search-field)\b/.test(fs.readFileSync(file, 'utf8')))
      .map(file => path.relative(root, file));
    expect(loose).toEqual([]);
  });
});
