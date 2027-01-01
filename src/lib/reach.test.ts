import { describe, expect, it } from 'vitest';
import { DEVICE_INTEGRATION_IDS, SERVICE_INTEGRATIONS } from '@/integrations/registry';
import { KIT_FAMILIES } from '@/integrations/kit';
import { RULES } from '@/lib/notifications/rules';
import { WATCHED_RULES } from '@/lib/notifications/watch';
import { messages } from '@/i18n/messages';
import { FOUND_HERE, OVERVIEW_ITEMS } from '@/widgets/quickstats/overview';
import { WIDGET_DEFINITIONS } from '@/widgets/definitions';
import { INTEGRATION_REACH, OWN_RULES, WIDGET_REACH, type Reach } from './reach';

/*
 * An integration or a widget is more than its own drawing: it may have to tell
 * the notifications something, or give the overview a figure. This test is what
 * makes it impossible to forget. When it fails, answer in `src/lib/reach.ts`
 * (docs/ADDING.md, "What it brings elsewhere"), and add the missing rule or
 * figure rather than a reason, when there is one worth having.
 */
const integrations = ['docker', 'ai', ...DEVICE_INTEGRATION_IDS, ...SERVICE_INTEGRATIONS.map(item => item.id)];
const widgets = WIDGET_DEFINITIONS.map(definition => definition.type);
const answers = (): [string, Reach][] => [...Object.entries(INTEGRATION_REACH), ...Object.entries(WIDGET_REACH).filter((entry): entry is [string, Reach] => !('reads' in entry[1]))];
const listed = (part: keyof Reach) => new Set<string>(answers().flatMap(([, reach]) => (typeof reach[part] === 'string' ? [] : [...reach[part]])));

describe('what an integration or a widget brings elsewhere', () => {
  it('is answered for every integration and every widget', () => {
    expect(integrations.filter(id => !INTEGRATION_REACH[id]), 'integrations missing from src/lib/reach.ts').toEqual([]);
    expect(widgets.filter(type => !WIDGET_REACH[type]), 'widgets missing from src/lib/reach.ts').toEqual([]);
    expect(Object.keys(INTEGRATION_REACH).filter(id => !integrations.includes(id)), 'integrations that no longer exist').toEqual([]);
    expect(Object.keys(WIDGET_REACH).filter(type => !widgets.includes(type)), 'widgets that no longer exist').toEqual([]);
  });

  it('says why, when it is nothing', () => {
    const hollow = answers().flatMap(([id, reach]) => (['notifications', 'overview'] as const).filter(part => (typeof reach[part] === 'string' ? reach[part].length < 25 || /todo/i.test(reach[part]) : !reach[part].length)).map(part => `${id}: ${part}`));
    expect(hollow, 'give a rule or a figure, or a real reason').toEqual([]);
    expect(Object.entries(WIDGET_REACH).flatMap(([type, reach]) => ('reads' in reach ? (reach.reads.length ? reach.reads.filter(id => !INTEGRATION_REACH[id]).map(id => `${type}: ${id}`) : [type]) : []))).toEqual([]);
  });

  it('names every service a widget of the kit reads', () => {
    const missing = KIT_FAMILIES.flatMap(family => [family.widget, ...(family.also ?? [])].flatMap(type => { const reach = WIDGET_REACH[type]; return reach && 'reads' in reach ? family.types.filter(id => !reach.reads.includes(id)).map(id => `${type}: ${id}`) : []; }));
    expect(missing).toEqual([]);
  });

  it('leaves no notification and no figure that nothing brings, or that nothing reads', () => {
    const told = listed('notifications'), shown = listed('overview');
    expect(RULES.map(rule => rule.id).filter(id => !told.has(id) && !OWN_RULES.includes(id)), 'rules nothing brings').toEqual([]);
    expect(OVERVIEW_ITEMS.filter(id => !shown.has(id)), 'figures nothing brings').toEqual([]);
    expect(RULES.map(rule => rule.id).filter(id => !WATCHED_RULES.includes(id)), 'rules without a source in watch.ts').toEqual([]);
    // Told once and over at once (a failed task, an update, a request), it is never an open problem.
    const once = ['proxmox-failed', 'container-update', 'request-waiting'];
    expect(RULES.map(rule => rule.id).filter(id => !FOUND_HERE.includes(id) && !once.includes(id) && !messages.en[`notifications.short.${id}`]), 'rules the overview has no short words for: notifications.short.<id>').toEqual([]);
  });
});
