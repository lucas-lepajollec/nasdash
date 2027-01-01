import { HEADER_GAP_ROWS, HEADER_WIDGET_TYPES } from '@/lib/pages/header';
import { clearOfLocked, isLocked, lockedIds, newWidgetInstance, placementProblem, pushOverlaps, snapWidth } from '@/lib/pages/operations';
import { readPagesDocument } from '@/lib/pages/store';
import { GRID_COLUMNS, type Page, type WidgetInstance, type WidgetSettings } from '@/lib/pages/types';
import { isWidgetInUse } from '@/lib/inUse';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import type { Act } from './acts';
import type { McpChange } from './areas';
import type { Arguments, ToolContext } from './context';
import { english, everyName, ToolError } from './errors';
import { ask } from './inside';
import { addressed, nameKey, pageNamed, safeSettings, savePage, say, text, wordsIn } from './pages';

/**
 * A whole page in one change, so that a person agrees to a page and not to
 * twenty widgets. An AI says which widgets go on which row and how wide; where
 * that puts them is worked out here, from what each widget really takes.
 */
type Piece = { id: string } | { type: string; title?: string; settings: WidgetSettings };
interface Cell { w?: number; pieces: Piece[] }
const MOST_ROWS = 20, MOST_WIDGETS = 40;
const object = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});

function readPiece(context: ToolContext, value: unknown, page: Page | undefined, where: string): Piece {
  const raw = typeof value === 'string' ? { type: value } : object(value), id = text(raw.id), type = text(raw.type);
  if (id) {
    const widget = page?.widgets.find(item => item.id === id);
    if (!widget) throw new ToolError(`${where}: no widget ${id} on this page. Its widgets: show_dashboard.`);
    if (isLocked(widget)) throw new ToolError(`${where}: ${id} is locked in place, leave it out.`);
    return { id };
  }
  const entry = getWidgetCatalogEntry(type);
  if (!entry || (entry.internal && type !== 'spacer')) throw new ToolError(`${where}: unknown type "${type}". See list_widget_types.`);
  if (HEADER_WIDGET_TYPES.has(type)) throw new ToolError(`${where}: the search, the menu and the buttons are on every page already.`);
  let settings: WidgetSettings;
  try { settings = safeSettings(context, type, raw.settings ?? {}); } catch (error) { throw error instanceof ToolError ? new ToolError(`${where}: ${error.message}`) : error; }
  if (type === 'service-category' && !settings.categoryId) throw new ToolError(`${where}: say which category, with settings.category.`);
  const title = text(raw.title).slice(0, 80);
  return { type, settings, ...(title ? { title } : {}) };
}
function readRows(context: ToolContext, value: unknown, page: Page | undefined): Cell[][] {
  const rows = (value as unknown[]).map((row, at) => (Array.isArray(row) ? row : [row]).map((cell, index): Cell => {
    const where = `Row ${at + 1}, cell ${index + 1}`, { w, stack } = object(cell);
    if (w !== undefined && (!Number.isInteger(w) || (w as number) < 2 || (w as number) > GRID_COLUMNS)) throw new ToolError(`${where}: "w" is a number of columns, 2 to ${GRID_COLUMNS}.`);
    if (stack !== undefined && !Array.isArray(stack)) throw new ToolError(`${where}: "stack" is a list of widgets.`);
    const pieces = (stack as unknown[] | undefined ?? [cell]).map(item => readPiece(context, item, page, where));
    return { ...(w === undefined ? {} : { w: w as number }), pieces };
  }).filter(cell => cell.pieces.length)).filter(row => row.length);
  const count = rows.flat().reduce((sum, cell) => sum + cell.pieces.length, 0);
  if (!count && page) throw new ToolError('Give at least one row with one widget.');
  if (rows.length > MOST_ROWS || count > MOST_WIDGETS) throw new ToolError(`A page built at once has ${MOST_ROWS} rows and ${MOST_WIDGETS} widgets at most.`);
  const ids = rows.flat().flatMap(cell => cell.pieces.flatMap(piece => ('id' in piece ? [piece.id] : [])));
  if (new Set(ids).size < ids.length) throw new ToolError('A widget is placed twice.');
  return rows;
}

/** How wide each cell is: as said, the others sharing what is left. */
export function widthsOf(cells: readonly { w?: number }[], row = 1): number[] {
  const said = cells.reduce((sum, cell) => sum + (cell.w ?? 0), 0), open = cells.filter(cell => cell.w === undefined).length, left = GRID_COLUMNS - said;
  if (said > GRID_COLUMNS) throw new ToolError(`Row ${row} is ${said} columns wide: ${GRID_COLUMNS} at most.`);
  if (open && left < open * 3) throw new ToolError(`Row ${row}: ${left} columns left for ${open} ${open > 1 ? 'cells' : 'cell'}. Give narrower widths, or fewer cells.`);
  let spare = open ? left % open : 0;
  return cells.map(cell => cell.w ?? Math.floor(left / open) + (spare-- > 0 ? 1 : 0));
}

/** Its title, or the key of its name: the reader's language is known where it is shown. */
const named = (widget: WidgetInstance) => text(widget.settings.customTitle) || nameKey(widget);

interface Built { page: Page; added: WidgetInstance[]; removed: WidgetInstance[]; moved: number; advice: string[] }
function build(context: ToolContext, before: Page, rows: readonly Cell[][], alone: boolean): Built {
  const document = readPagesDocument(), advice: string[] = [], added: WidgetInstance[] = [];
  const header = before.widgets.filter(widget => HEADER_WIDGET_TYPES.has(widget.type)), named = new Set(rows.flat().flatMap(cell => cell.pieces.flatMap(piece => ('id' in piece ? [piece.id] : []))));
  const stays = (widget: WidgetInstance) => !named.has(widget.id) && (isLocked(widget) || !!widget.hidden || !alone), others = before.widgets.filter(widget => !header.includes(widget) && stays(widget));
  const removed = before.widgets.filter(widget => !header.includes(widget) && !named.has(widget.id) && !stays(widget));
  // The header is a row of its own, wherever a person keeps it at the top.
  const top = header.filter(widget => !widget.hidden && widget.y < 20).reduce((bottom, widget) => Math.max(bottom, widget.y + widget.h), 0);
  const start = top ? top + HEADER_GAP_ROWS : 0, drawn: WidgetInstance[] = [];
  // Right under what is above it in its own columns: heights are only known once drawn, and a row
  // kept straight on guessed ones would leave holes for good.
  const under = (x: number, w: number) => drawn.reduce((bottom, item) => (item.x < x + w && x < item.x + item.w ? Math.max(bottom, item.y + item.h) : bottom), start);
  rows.forEach((row, at) => {
    const widths = widthsOf(row, at + 1);
    const laid = row.map((cell, index) => { const x = widths.slice(0, index).reduce((sum, width) => sum + width, 0); return { x, y: under(x, widths[index]) }; });
    row.forEach((cell, index) => {
      const { x } = laid[index];
      let y = laid[index].y;
      for (const piece of cell.pieces) {
        const where = `Row ${at + 1}, cell ${index + 1}`, existing = 'id' in piece ? before.widgets.find(widget => widget.id === piece.id) : undefined;
        if ('id' in piece && !existing) throw new ToolError(`${where}: ${piece.id} is not on this page any more.`);
        const widget = existing ?? newWidgetInstance((piece as { type: string }).type, { ...(piece as { settings: WidgetSettings }).settings, ...((piece as { title?: string }).title ? { customTitle: (piece as { title: string }).title } : {}) });
        if (!existing) {
          if (placementProblem(document, { ...before, widgets: [...header, ...others, ...drawn] }, widget.type)) throw new ToolError(`${where}: "${widget.type}" is there already, and only one is allowed.`);
          added.push(widget);
          if (!isWidgetInUse(widget.type, context.connected)) advice.push(`${widget.type} has nothing to show here: nothing it reads is connected.`);
        }
        const sizes = getWidgetCatalogEntry(widget.type)?.grid.sizes ?? [widget.w], fitting = sizes.filter(size => size <= widths[index]);
        if (!fitting.length) throw new ToolError(`${where}: ${widget.type} needs at least ${Math.min(...sizes)} columns, this cell has ${widths[index]}.`);
        const shown = { ...widget }; delete shown.hidden;
        drawn.push({ ...shown, x, y, w: snapWidth(fitting, widths[index]) });
        y += widget.h;
      }
    });
    const empty = GRID_COLUMNS - widths.reduce((sum, width) => sum + width, 0);
    if (empty) advice.push(`Row ${at + 1} leaves ${empty} columns empty on its right.`);
  });
  // What was not named keeps its own arrangement, under the new one.
  const loose = others.filter(widget => !isLocked(widget) && !widget.hidden), first = loose.reduce((least, widget) => Math.min(least, widget.y), Infinity);
  const below = others.map(widget => (loose.includes(widget) ? { ...widget, y: widget.y - first + under(0, GRID_COLUMNS) } : widget));
  let widgets = [...header, ...drawn, ...below];
  const locked = lockedIds(widgets);
  if (locked.size && drawn.length) widgets = pushOverlaps(clearOfLocked(widgets, drawn[0].id, locked), drawn[0].id, locked);
  const moved = widgets.filter(widget => { const was = before.widgets.find(item => item.id === widget.id); return was && (was.x !== widget.x || was.y !== widget.y || was.w !== widget.w); }).length;
  return { page: { ...before, widgets }, added, removed, moved, advice };
}

export const DESIGN_PAGE: Act = {
  name: 'design_page', title: 'Build or rearrange a page', actions: ['dashboard.compose'],
  description: 'Builds a whole page in one change, or rearranges one: the person agrees once. Read design_guide "pages" first. Positions are worked out from the rows.',
  properties: {
    page: { type: 'string', description: 'A page by name or id; a new one is created when the name is new, empty if "rows" is [].' },
    icon: { type: 'string', description: 'For a new page, such as lucide:Clapperboard.' },
    rows: { type: 'array', items: { type: 'array', items: { type: 'object' } }, description: 'From top to bottom. Each row is a list of cells whose widths add up to 24: {"type": "clock", "w": 6, "title"?, "settings"?}, {"id": "w-…", "w": 8} for a widget already on the page, or {"w": 8, "stack": [widget, widget]} for several one above the other. Without "w", cells share the row.' },
    replace: { type: 'boolean', description: 'true: widgets of the page that are not in "rows" are removed. Otherwise they stay, below.' },
  }, required: ['page', 'rows'],
  async plan(context: ToolContext, args: Arguments) {
    const wanted = text(args.page).slice(0, 60), icon = text(args.icon), name = wanted.toLowerCase();
    if (icon && !/^lucide:[A-Za-z0-9]{1,40}$/.test(icon)) throw new ToolError('An icon looks like lucide:Server.');
    const found = readPagesDocument().pages.find(item => item.id === wanted || everyName(item.name).some(own => own.toLowerCase() === name)), page = found && pageNamed(found.id);
    const rows = readRows(context, args.rows, page), alone = args.replace === true;
    // Tried before anyone is asked: a person never agrees to a page that cannot be built.
    const draft = build(context, page ?? { id: 'new', name: wanted, icon: '', revision: 0, widgets: [] }, rows, alone);
    // What goes away first: it is what one must not miss.
    const changesOf = (draft: Built): McpChange[] => [
      ...draft.removed.map(widget => ({ sign: '-' as const, text: named(widget) })),
      ...draft.added.flatMap(widget => [{ sign: '+' as const, text: widget.type === 'service-category' ? context.config.categories?.find(category => category.id === widget.settings.categoryId)?.title ?? nameKey(widget) : nameKey(widget) }, ...wordsIn({ ...widget.settings, customTitle: null }, text(widget.settings.customTitle))]),
      ...(page && draft.moved ? [{ sign: '~' as const, text: String(draft.moved) }] : []),
    ];
    const changes = changesOf(draft), shape = (list: readonly McpChange[]) => JSON.stringify(list);
    return {
      action: 'dashboard.compose', also: [...(draft.removed.length ? ['dashboard.remove' as const] : []), ...addressed(draft.added.map(widget => widget.settings)).also ?? []], about: page ? say(context, page.name) : wanted, changes, touches: page ? [...everyName(page.name), ...draft.removed.flatMap(widget => [text(widget.settings.customTitle), ...everyName(nameKey(widget))])] : [wanted],
      run: async () => {
        let before = page ? pageNamed(page.id) : undefined;
        const fresh = !before;
        if (!before) {
          const { POST } = await import('@/app/api/pages/route');
          before = (await ask<{ page: Page }>(context.user, POST, '/api/pages', { method: 'POST', body: { action: 'create', name: wanted, icon: icon || 'lucide:LayoutGrid' } })).page;
        }
        const built = build(context, before, rows, alone);
        // Someone changed the page meanwhile: what was shown is not what it would come to any more.
        if (!fresh && shape(changesOf(built)) !== shape(changes)) throw new ToolError('The page changed meanwhile: nothing was done. Look at it again, then ask again.');
        const { page: saved, undo } = await savePage(context, before, { ...built.page, ...(icon ? { icon } : {}) }, fresh);
        return {
          result: { page: english(saved.name), id: saved.id, widgets: saved.widgets.filter(widget => !widget.hidden && !HEADER_WIDGET_TYPES.has(widget.type)).map(({ id, type, x, y, w, h }) => ({ id, type, x, y, w, h })), ...(built.advice.length ? { look_at: [...new Set(built.advice)] } : {}) },
          undo,
        };
      },
    };
  },
};
