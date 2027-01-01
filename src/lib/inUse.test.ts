import { describe, expect, it } from 'vitest';
import { DEVICE_INTEGRATION_IDS, SERVICE_INTEGRATIONS, selectableDeviceIntegrations } from '@/integrations/registry';
import { INTEGRATION_SECTIONS, integrationName } from '@/integrations/sections';
import { WIDGET_CATALOG } from '@/lib/widgets/catalog';
import { OVERVIEW_ITEMS } from '@/widgets/quickstats/overview';
import { RULES } from './notifications/rules';
import { connectedTo, figuresInUse, isWidgetInUse, readsOf, rulesInUse } from './inUse';

const nothing = connectedTo({ integrations: [], devices: [], dockerHosts: [] });
const everything = new Set(['docker', 'ai', ...DEVICE_INTEGRATION_IDS, ...SERVICE_INTEGRATIONS.map(item => item.id)]);

describe('what is in sight', () => {
  it('is what works by itself, as long as nothing is connected', () => {
    for (const type of ['clock', 'weather', 'service-category', 'notes', 'terminal']) expect([type, isWidgetInUse(type, nothing)]).toEqual([type, true]);
    for (const type of ['devices', 'proxmox', 'dockercontainers', 'dns', 'media-nowplaying']) expect([type, isWidgetInUse(type, nothing)]).toEqual([type, false]);
    expect([...rulesInUse(nothing)].sort()).toEqual(['nasdash-backup', 'service-down']);
    expect(figuresInUse(nothing).has('services')).toBe(true);
    expect(figuresInUse(nothing).has('machines')).toBe(false);
  });
  it('grows with each connection, by itself', () => {
    const proxmox = connectedTo({ integrations: [{ id: 'p', type: 'proxmox', name: 'P', settings: {} }], devices: [], dockerHosts: [] });
    expect(isWidgetInUse('proxmox-guests', proxmox)).toBe(true);
    expect(isWidgetInUse('devices', proxmox)).toBe(true);
    expect(isWidgetInUse('dockercontainers', proxmox)).toBe(false);
    expect(rulesInUse(proxmox).has('proxmox-guest')).toBe(true);
    expect(rulesInUse(proxmox).has('power-low')).toBe(false);
  });
  it('offers what assistants write and ask once one may come in', () => {
    expect([isWidgetInUse('ai-note', nothing), rulesInUse(nothing).has('ai-request')]).toEqual([false, false]);
    const open = connectedTo({ integrations: [], devices: [], dockerHosts: [], aiAccess: true });
    expect([isWidgetInUse('ai-note', open), isWidgetInUse('ai-requests', open), rulesInUse(open).has('ai-request')]).toEqual([true, true, true]);
  });
  it('is everything once all is connected: nothing can be out of reach', () => {
    expect(WIDGET_CATALOG.filter(entry => !isWidgetInUse(entry.type, everything)).map(entry => entry.type)).toEqual([]);
    expect(RULES.filter(rule => !rulesInUse(everything).has(rule.id)).map(rule => rule.id)).toEqual([]);
    expect(OVERVIEW_ITEMS.filter(item => !figuresInUse(everything).has(item))).toEqual([]);
  });
  it('says for each widget that waits what to connect, and where', () => {
    const listed = INTEGRATION_SECTIONS.flatMap(section => section.types);
    // The assistants are let in on a page of their own (Settings → AI access).
    const waiting = WIDGET_CATALOG.filter(entry => !readsOf(entry.type).includes('ai'));
    expect(waiting.filter(entry => readsOf(entry.type).length && !readsOf(entry.type).some(type => integrationName(type) && listed.includes(type))).map(entry => entry.type)).toEqual([]);
    expect([...selectableDeviceIntegrations(), ...SERVICE_INTEGRATIONS].filter(item => !listed.includes(item.id)).map(item => item.id)).toEqual([]);
  });
});
