import type { Category, Service } from '@/lib/types';
import type { Act } from './acts';
import type { McpChange } from './areas';
import type { ToolContext } from './context';
import { ToolError } from './errors';
import { ask } from './inside';
import { isIcon, line } from './part';
import { text, webAddress } from './pages';
import { remember } from './undo';

/**
 * The services of the dashboard and their categories, as the settings arrange
 * them. An address is always shown to whoever agrees, and a hidden category is
 * hidden from an AI too: it is never named, touched nor counted.
 */
const LAYOUTS = ['standard', 'compact', 'bento', 'bento-logo-large', 'bento-logo-medium', 'bento-logo-small'] as const;
const open = (context: ToolContext) => (context.config.categories ?? []).filter(category => !category.isSecret);
const same = (one: string, other: string) => one.toLowerCase() === other.toLowerCase();
function categoryNamed(context: ToolContext, wanted: string): Category {
  const found = open(context).find(category => category.id === wanted) ?? open(context).find(category => same(category.title, wanted));
  if (!found) throw new ToolError(`No category named "${wanted}". Categories: ${open(context).map(category => category.title).join(', ') || 'none'}.`);
  return found;
}
function serviceNamed(context: ToolContext, wanted: string): { category: Category; service: Service } {
  const all = open(context).flatMap(category => category.services.map(service => ({ category, service }))), byId = all.filter(item => item.service.id === wanted), found = byId.length ? byId : all.filter(item => same(item.service.name, wanted));
  if (!found.length) throw new ToolError(`No service named "${wanted}": see list_services.`);
  if (found.length > 1) throw new ToolError(`Several services are named "${wanted}": give its id (list_services).`);
  return found[0];
}
/** One write for the whole arrangement, from what is there now; the categories it changes are kept as they were. */
async function rearrange(context: ToolContext, touched: readonly string[], change: (categories: Category[]) => Category[]) {
  const before = (await import('@/lib/config')).readConfig().categories, { PUT } = await import('@/app/api/config/route');
  const categories = change(structuredClone(before)).map((category, order) => ({ ...category, order }));
  await ask(context.user, PUT, '/api/config', { method: 'PUT', body: { type: 'reorder', categories } });
  return remember({ kind: 'categories', categories: before.filter(category => touched.includes(category.id)), order: before.map(category => category.id) });
}
/** Puts something at the place wanted (1 is the first), or at the end. */
function placed<T>(items: T[], item: T, position?: number): T[] { const at = position === undefined ? items.length : Math.min(items.length, Math.max(0, position - 1)); return [...items.slice(0, at), item, ...items.slice(at)]; }
const addressOf = (args: Record<string, unknown>, name: string) => {
  if (args[name] === undefined) return undefined;
  const address = webAddress(args[name]);
  if (!address) throw new ToolError(`"${name}" must begin with http:// or https://, without a password.`);
  return address;
};

export const SERVICES: readonly Act[] = [
  {
    name: 'add_service', title: 'Add a service', actions: ['dashboard.service'], description: 'Adds a service (a name, its address) to a category of the dashboard, creating the category when it does not exist.',
    properties: { category: { type: 'string', description: 'The category, by title.' }, name: { type: 'string', description: 'The service\'s name.' }, address: { type: 'string', maxLength: 2000, description: 'Its address on the network, http:// or https://.' }, proxy: { type: 'string', maxLength: 2000, description: 'Its name behind a reverse proxy, such as https://media.home.arpa.' }, logo: { type: 'string', maxLength: 2000, description: 'The address of its logo.' } }, required: ['category', 'name', 'address'],
    async plan(context, args) {
      const wanted = text(args.category).slice(0, 60), name = text(args.name).slice(0, 60), address = addressOf(args, 'address')!, proxyUrl = addressOf(args, 'proxy'), logo = addressOf(args, 'logo');
      if (!wanted || !name) throw new ToolError('Give a category and a name.');
      return { action: 'dashboard.service', about: `${wanted} · ${name}`, changes: [address, proxyUrl, logo].flatMap((text): McpChange[] => (text ? [{ sign: '+', text: text.slice(0, 200) }] : [])), touches: [wanted, name], run: async () => {
        const { POST } = await import('@/app/api/config/route'), found = open(context).find(category => same(category.title, wanted));
        const category = found ?? await ask<{ id: string; title: string }>(context.user, POST, '/api/config', { method: 'POST', body: { type: 'category', title: wanted, emoji: 'lucide:Folder' } });
        const service = await ask<{ id: string }>(context.user, POST, '/api/config', { method: 'POST', body: { type: 'service', categoryId: category.id, name, localUrl: address, ...(proxyUrl ? { proxyUrl } : {}), ...(logo ? { logo } : {}) } });
        return { result: { service: service.id, category: category.title, categoryId: category.id, ...(found ? {} : { note: 'New category: show it on a page with add_widget, type service-category.' }) }, undo: remember({ kind: 'service-added', id: service.id }) };
      } };
    },
  },
  {
    name: 'change_service', title: 'Change a service', actions: ['dashboard.editService'], description: 'Renames a service, moves it, or changes its address or its logo. What is not given stays.',
    properties: { service: { type: 'string', description: 'Its name or id.' }, name: { type: 'string', description: 'Its new name.' }, category: { type: 'string', description: 'The category it goes to, by title.' }, position: { type: 'integer', description: 'Its place in the category, 1 for the first.', minimum: 1, maximum: 999 }, address: { type: 'string', maxLength: 2000, description: 'Its address on the network.' }, proxy: { type: 'string', maxLength: 2000, description: 'Its name behind a reverse proxy.' }, logo: { type: 'string', maxLength: 2000, description: 'The address of its logo.' } }, required: ['service'],
    async plan(context, args) {
      const { category, service } = serviceNamed(context, text(args.service)), to = args.category === undefined ? category : categoryNamed(context, text(args.category)), name = text(args.name).slice(0, 60), position = args.position as number | undefined;
      const addresses = { localUrl: addressOf(args, 'address'), proxyUrl: addressOf(args, 'proxy'), logo: addressOf(args, 'logo') }, given = Object.fromEntries(Object.entries({ ...addresses, name: name || undefined }).filter(([, value]) => value !== undefined));
      if (!Object.keys(given).length && to === category && position === undefined) throw new ToolError('Say what to change: name, category, position, address, proxy or logo.');
      const changes: McpChange[] = [...(name ? [{ sign: '+' as const, text: `${service.name} → ${name}` }] : []), ...(to === category ? [] : [{ sign: '+' as const, text: `${category.title} → ${to.title}` }]), ...Object.values(addresses).flatMap((value): McpChange[] => (value ? [{ sign: '+', text: value.slice(0, 200) }] : [])), ...(position === undefined ? [] : [line(context, 'mcp.change.position', position)])];
      return { action: 'dashboard.editService', about: `${category.title} · ${service.name}`, changes, touches: [category.title, to.title, service.name], run: async () => ({ result: 'Done.', undo: await rearrange(context, [category.id, to.id], categories => {
        const from = categories.find(item => item.id === category.id), into = categories.find(item => item.id === to.id), at = from?.services.findIndex(item => item.id === service.id) ?? -1;
        if (!from || !into || at < 0) throw new ToolError('This service changed meanwhile: nothing was done. Look again with list_services.');
        const [current] = from.services.splice(at, 1);
        into.services = placed(into.services, { ...current, ...given }, position ?? (to === category ? at + 1 : undefined));
        return categories;
      }) }) };
    },
  },
  {
    name: 'change_category', title: 'Change a category', actions: ['dashboard.editService'], description: 'Renames a category of services, changes its icon, how it is laid out, its place among the others or the order of its services.',
    properties: { category: { type: 'string', description: 'Its title or id.' }, title: { type: 'string', description: 'Its new title.' }, icon: { type: 'string', description: 'Such as lucide:Clapperboard.' }, layout: { type: 'string', description: 'How its services are drawn.', enum: LAYOUTS }, position: { type: 'integer', description: 'Its place, 1 for the first.', minimum: 1, maximum: 200 }, order: { type: 'array', items: { type: 'string' }, description: 'The services named here come first, in this order.' } }, required: ['category'],
    async plan(context, args) {
      const category = categoryNamed(context, text(args.category)), title = text(args.title).slice(0, 60), icon = text(args.icon), position = args.position as number | undefined;
      if (icon && !isIcon(icon)) throw new ToolError('An icon looks like lucide:Server.');
      const order = (args.order as unknown[] | undefined)?.map(name => { const found = category.services.find(service => service.id === name || same(service.name, text(name))); if (!found) throw new ToolError(`No service named "${name}" in ${category.title}.`); return found.id; });
      if (!title && !icon && !args.layout && position === undefined && !order?.length) throw new ToolError('Say what to change: title, icon, layout, position or order.');
      const changes: McpChange[] = [...(title ? [{ sign: '+' as const, text: `${category.title} → ${title}` }] : []), ...(args.layout ? [line(context, 'mcp.change.layout', String(args.layout))] : []), ...(position === undefined ? [] : [line(context, 'mcp.change.position', position)]), ...(order?.length ? [line(context, 'mcp.change.order', order.map(id => category.services.find(service => service.id === id)!.name).join(', '))] : [])];
      return { action: 'dashboard.editService', about: category.title, changes, touches: [category.title], run: async () => ({ result: 'Done.', undo: await rearrange(context, [category.id], categories => {
        const at = categories.findIndex(item => item.id === category.id);
        if (at < 0) throw new ToolError('This category is not there any more.');
        const [current] = categories.splice(at, 1), rank = (id: string) => { const index = order?.indexOf(id) ?? -1; return index < 0 ? order?.length ?? 0 : index; };
        const next: Category = { ...current, ...(title ? { title } : {}), ...(icon ? { emoji: icon } : {}), ...(args.layout ? { layout: args.layout as Category['layout'] } : {}), services: [...current.services].sort((a, b) => rank(a.id) - rank(b.id)) };
        return placed(categories, next, position ?? at + 1);
      }) }) };
    },
  },
  {
    name: 'remove_service', title: 'Remove a service or a category', actions: ['dashboard.removeService'], description: 'Takes a service off the dashboard, or a whole category with its services. What runs on the server is not touched. Always asked to a person.',
    properties: { service: { type: 'string', description: 'The service, by name or id.' }, category: { type: 'string', description: 'Or the category, by title.' } },
    async plan(context, args) {
      if ((args.service === undefined) === (args.category === undefined)) throw new ToolError('Give a service, or a category.');
      const found = args.service === undefined ? undefined : serviceNamed(context, text(args.service)), category = found?.category ?? categoryNamed(context, text(args.category)), gone = found ? [found.service] : category.services;
      return { action: 'dashboard.removeService', about: found ? `${category.title} · ${found.service.name}` : category.title, changes: gone.map(service => ({ sign: '-', text: service.name })), touches: [category.title, ...gone.map(service => service.name)], run: async () => ({
        result: 'Removed.',
        undo: await rearrange(context, [category.id], categories => (found ? categories.map(item => (item.id === category.id ? { ...item, services: item.services.filter(service => service.id !== found.service.id) } : item)) : categories.filter(item => item.id !== category.id))),
      }) };
    },
  },
];
