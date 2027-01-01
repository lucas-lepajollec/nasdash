import type { NetworkNode, NetworkTopology } from '@/lib/types';
import type { McpChange } from './areas';
import type { ToolContext } from './context';
import { ToolError } from './errors';
import { ask } from './inside';
import { text } from './pages';
import { isIcon, maySee, type Part, type Values } from './part';
import { remember } from './undo';

/**
 * The network map, drawn by an AI: the box, the machines, what runs on each
 * and how it all holds together. It says what is linked to what; where things
 * go is worked out by the map itself. What stands for a service or a machine
 * of the dashboard is tied to it, and follows its address.
 */
const KINDS = { infra: 'infra', machine: 'device', network: 'netsvc', service: 'stdsvc' } as const;
type Kind = keyof typeof KINDS;
const kindOf = (type: NetworkNode['type']) => (Object.keys(KINDS) as Kind[]).find(kind => KINDS[kind] === type)!;
const ICONS: Record<Kind, string> = { infra: 'lucide:Router', machine: 'lucide:Server', network: 'lucide:Shield', service: 'lucide:Box' };
const MOST = { nodes: 200, groups: 40, links: 400 }, ID = /^[A-Za-z0-9_-]{1,64}$/;
const empty: NetworkTopology = { nodes: [], groups: [], connections: [] };
/** A service of a hidden category is hidden here too, by its link or by its name, as on the map itself. */
function secretOf(context: ToolContext) {
  const all = (context.config.categories ?? []).filter(category => category.isSecret), ids = new Set(all.flatMap(category => category.services.map(service => service.id))), names = new Set(all.flatMap(category => [category.title, ...category.services.map(service => service.name)]).map(name => name.trim().toLowerCase()));
  return (item: { name: string; linkedServiceId?: string }) => (!!item.linkedServiceId && ids.has(item.linkedServiceId)) || names.has(item.name.trim().toLowerCase());
}
const mapOf = (context: ToolContext): NetworkTopology => context.config.settings?.networkTopology ?? empty;
const items = (value: unknown, name: string): Values[] => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new ToolError(`"${name}" is a list of objects.`);
  return value as Values[];
};
const HOW = {
  groups: '[{"id": "media", "name": "Media", "kind": "service"}]: a frame around nodes of its kind',
  nodes: '[{"id": "nas", "name": "NAS", "kind": infra (box, switch, internet) | machine | network (DNS, VPN, proxy) | service, "group"?: a group\'s id, "service"? or "machine"?: what it is on the dashboard, by name or id, "icon"?: "lucide:Server", "ip"?, "port"?}]. A node tied to a service or a machine takes its name and address: leave them out',
  links: '[{"from": "box", "to": "nas", "label"?: "2.5 Gb/s", "both"?: true}]: from and to are ids of nodes or groups. From what carries to what is carried: box → machine → service',
  remove: 'ids of nodes or groups to take away, with their links',
  replace: 'true: the whole map becomes this one. Otherwise what is given is added to it, or changed when its id is known',
};

export const MAP: Part = {
  action: 'dashboard.map', sight: 'show_dashboard', about: 'the network map of the widget "network-topology": nodes, groups, links', how: HOW,
  now(context) {
    const { nodes, groups: every, connections } = mapOf(context), secret = secretOf(context), groups = every.filter(group => !secret(group));
    const shown = nodes.filter(node => !secret(node)), ids = new Set([...shown, ...groups].map(item => item.id)), addresses = context.access.shows.includes('addresses');
    return {
      groups: groups.map(({ id, name, type }) => ({ id, name, kind: kindOf(type) })),
      nodes: shown.map(({ id, name, type, icon, ip, ports, groupId, linkedServiceId, linkedDeviceId }) => ({ id, name, kind: kindOf(type), icon, ...(addresses && ip ? { ip } : {}), ...(addresses && ports?.length ? { port: ports[0] } : {}), ...(groupId && ids.has(groupId) ? { group: groupId } : {}), ...(linkedServiceId ? { service: linkedServiceId } : {}), ...(linkedDeviceId ? { machine: linkedDeviceId } : {}) })),
      links: connections.filter(link => ids.has(link.fromId) && ids.has(link.toId)).map(({ fromId, toId, label, type }) => ({ from: fromId, to: toId, ...(label ? { label } : {}), ...(type === 'bidirectional' ? { both: true } : {}) })),
    };
  },
  plan(context, values) {
    const strange = Object.keys(values).find(name => !Object.prototype.hasOwnProperty.call(HOW, name));
    if (strange) throw new ToolError(`There is no "${strange}" here: a map has groups, nodes, links, remove and replace.`);
    const before = mapOf(context), secret = secretOf(context), whole = values.replace === true, hidden = (id: string) => [...before.nodes, ...before.groups].some(item => item.id === id && secret(item));
    // What is hidden from an AI stays where it is, whatever it draws.
    const base = whole ? { nodes: before.nodes.filter(secret), groups: before.groups.filter(secret), connections: before.connections } : before, gone = new Set(Array.isArray(values.remove) ? values.remove.map(String) : []);
    const services = maySee(context, 'list_services') ? (context.config.categories ?? []).filter(category => !category.isSecret).flatMap(category => category.services) : [], devices = maySee(context, 'list_machines') ? context.config.devices ?? [] : [], changes: McpChange[] = [];
    const named = <T extends { id: string; name: string }>(all: readonly T[], wanted: unknown, what: string): T | undefined => {
      if (wanted === undefined) return undefined;
      const found = all.find(item => item.id === wanted) ?? all.find(item => item.name.toLowerCase() === text(wanted).toLowerCase());
      if (!found) throw new ToolError(`No ${what} named "${wanted}". There is: ${all.slice(0, 60).map(item => item.name).join(', ') || 'none'}.`);
      return found;
    };
    const idOf = (raw: Values) => { const id = text(raw.id); if (!ID.test(id) || hidden(id)) throw new ToolError('An id is made of letters, digits, - and _, and is not taken.'); return id; };
    const kind = (raw: Values, usual?: NetworkNode['type']) => { if (raw.kind === undefined && usual) return usual; const type = KINDS[raw.kind as Kind]; if (!type) throw new ToolError(`"kind" is ${Object.keys(KINDS).join(', ')}.`); return type; };
    for (const id of gone) if (hidden(id) || ![...before.nodes, ...before.groups].some(item => item.id === id)) throw new ToolError(`Nothing on the map has the id "${id}".`);

    const groups = new Map(base.groups.filter(group => !gone.has(group.id)).map(group => [group.id, group]));
    for (const raw of items(values.groups, 'groups')) { const id = idOf(raw), old = groups.get(id), name = text(raw.name).slice(0, 60) || old?.name; if (!name) throw new ToolError('A group has a "name".'); groups.set(id, { mergeIncomingLinks: true, ...old, id, name, type: kind(raw, old?.type) }); }
    const nodes = new Map(base.nodes.filter(node => !gone.has(node.id)).map(node => [node.id, node.groupId && gone.has(node.groupId) ? { ...node, groupId: undefined } : node]));
    let addressed = false;
    for (const raw of items(values.nodes, 'nodes')) {
      const id = idOf(raw), old = nodes.get(id), service = named(services, raw.service, 'service'), machine = named(devices, raw.machine, 'machine');
      const type = kind(raw, old?.type ?? (machine ? 'device' : service ? 'stdsvc' : undefined)), name = text(raw.name).slice(0, 60) || old?.name || service?.name || machine?.name, icon = text(raw.icon), ip = text(raw.ip), port = raw.port;
      if (!name) throw new ToolError(`"${id}" needs a "name".`);
      if (icon && !isIcon(icon)) throw new ToolError('An icon looks like lucide:Server.');
      // A node with an address opens it: it is shown to whoever agrees, like any other.
      if ((ip && !/^[A-Za-z0-9.:-]{1,120}$/.test(ip)) || (port !== undefined && (!Number.isInteger(port) || (port as number) < 1 || (port as number) > 65_535))) throw new ToolError('"ip" is an address or a host name alone, "port" a number.');
      const group = raw.group === undefined ? old?.groupId : text(raw.group) || undefined;
      if (group && !groups.has(group)) throw new ToolError(`No group "${group}": give it in "groups".`);
      const same = !!ip && ip === old?.ip && (port === undefined || port === old?.ports?.[0]);
      if ((ip || port !== undefined) && !same) addressed = true;
      nodes.set(id, { ...old, id, name, type, icon: icon || old?.icon || (machine?.icon ?? ICONS[kindOf(type)]), groupId: group, ...(ip ? { ip } : !old && machine?.host ? { ip: machine.host } : {}), ...(port === undefined ? {} : { ports: [port as number] }), ...(service ? { linkedServiceId: service.id } : {}), ...(machine ? { linkedDeviceId: machine.id } : {}) });
      if (!old) changes.push({ sign: '+', text: [name, [ip, port].filter(Boolean).join(':')].filter(Boolean).join(' · ') });
      else if (!same && (ip || port !== undefined)) changes.push({ sign: '+', text: `${name} · ${[ip || old.ip, port].filter(Boolean).join(':')}` });
    }
    const known = (id: string) => nodes.has(id) || groups.has(id), links = base.connections.filter(link => known(link.fromId) && known(link.toId));
    for (const raw of items(values.links, 'links')) {
      const from = text(raw.from), to = text(raw.to), label = text(raw.label).slice(0, 60);
      if (!known(from) || !known(to) || from === to) throw new ToolError(`A link goes from one node or group to another: "${from}" → "${to}" does not.`);
      const at = links.findIndex(link => (link.fromId === from && link.toId === to) || (link.fromId === to && link.toId === from)), link = { id: links[at]?.id ?? `ai-${from}-${to}`.slice(0, 120), fromId: from, toId: to, ...(label ? { label } : {}), type: raw.both === true ? 'bidirectional' as const : 'directional' as const };
      if (at < 0) links.push(link); else links[at] = link;
    }
    if (nodes.size > MOST.nodes || groups.size > MOST.groups || links.length > MOST.links) throw new ToolError(`A map holds ${MOST.nodes} nodes, ${MOST.groups} groups and ${MOST.links} links at most.`);
    for (const node of before.nodes) if (!nodes.has(node.id)) changes.unshift({ sign: '-', text: node.name });
    for (const group of before.groups) if (!groups.has(group.id)) changes.unshift({ sign: '-', text: group.name });
    for (const group of groups.values()) if (!before.groups.some(item => item.id === group.id)) changes.push({ sign: '+', text: group.name });
    const more = links.length - before.connections.length;
    if (more > 0) changes.push({ sign: '+', text: `${more} ↔` });
    const next: NetworkTopology = JSON.parse(JSON.stringify({ nodes: [...nodes.values()], groups: [...groups.values()], connections: links }));
    return {
      changes, touches: [...nodes.values()].map(node => node.name), ...(addressed ? { also: ['dashboard.links' as const] } : {}),
      run: async () => {
        const { PUT } = await import('@/app/api/config/topology/route'), { settings } = (await import('@/lib/config')).readConfig();
        await ask(context.user, PUT as never, '/api/config/topology', { method: 'PUT', body: next });
        return { result: { nodes: next.nodes.length, groups: next.groups.length, links: links.length, note: 'It shows in the widget "network-topology".' }, undo: remember({ kind: 'settings', settings: { networkTopology: settings.networkTopology ?? null } }) };
      },
    };
  },
};
