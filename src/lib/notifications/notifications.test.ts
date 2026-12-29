import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messages } from '@/i18n/messages';
import type { DashboardConfig } from '@/lib/types';
import type { DeviceStatus } from '@/integrations/runtime';
import type { ProxyDomainsSummary, UpsSummary } from '@/lib/widgetData/contracts';
import { CHANNEL_TYPES, publicChannel, readChannel, SECRET_KEPT, type NotificationChannel } from './channelTypes';
import { compose, requestOf, wantedBy } from './channels';
import { AGAIN_MS, closeKeys, emptyState, forgetSuspicions, KEEP_MS, RECOVER_MS, step, type Reading, type Sample } from './engine';
import { DEFAULT_SETTINGS, effectiveRule, eventTitle, isQuiet, readSettings, RULES, type NotificationEvent, type NotificationSettings } from './rules';
import { certificateReadings, containerSamples, machineSamples, powerSamples } from './watch';

const MINUTE = 60_000, DAY = 86_400_000;
const settings = (rules: NotificationSettings['rules'] = {}, more: Partial<NotificationSettings> = {}): NotificationSettings => ({ ...structuredClone(DEFAULT_SETTINGS), rules, ...more });
const offline = (...readings: Partial<Reading>[]): Sample => ({ rule: 'machine-offline', readings: (readings.length ? readings : [{}]).map(reading => ({ subject: 'nas', name: 'NAS', active: true, ...reading })) });

describe('what becomes a notification', () => {
  it('waits for a problem to last, tells it once, and tells its end', () => {
    const state = emptyState(), at = (minutes: number, sample: Sample) => step(state, [sample], settings(), minutes * MINUTE);
    expect(at(0, offline()).raised).toEqual([]);
    expect(at(2, offline()).raised).toEqual([]);
    expect(at(3, offline()).raised).toMatchObject([{ rule: 'machine-offline', level: 'critical', name: 'NAS', at: 3 * MINUTE }]);
    expect(at(10, offline()).raised).toEqual([]);
    // One good answer is not the end yet.
    expect(at(11, offline({ active: false })).ended).toEqual([]);
    expect(at(11.5, offline()).ended).toEqual([]);
    expect(at(12, offline({ active: false })).ended).toEqual([]);
    expect(step(state, [offline({ active: false })], settings(), 12 * MINUTE + RECOVER_MS).ended).toMatchObject([{ name: 'NAS', endedAt: 13 * MINUTE }]);
    expect(state.watched).toEqual({});
  });

  it('forgets a hiccup, and takes a quick relapse for the same problem', () => {
    const state = emptyState(), now = 100 * DAY;
    step(state, [offline()], settings(), now);
    step(state, [offline({ active: false })], settings(), now + MINUTE);
    expect(step(state, [offline()], settings(), now + 4 * MINUTE).raised).toEqual([]);
    expect(step(state, [offline()], settings(), now + 7 * MINUTE).raised).toHaveLength(1);
    step(state, [offline({ active: false })], settings(), now + 8 * MINUTE);
    step(state, [offline({ active: false })], settings(), now + 9 * MINUTE);
    step(state, [offline()], settings(), now + 10 * MINUTE);
    // Its end was told: its return is told too, as the same event.
    expect(step(state, [offline()], settings(), now + 13 * MINUTE).raised).toMatchObject([{ again: 1, at: now + 13 * MINUTE }]);
    expect(state.events).toHaveLength(1);
    expect(state.events[0].endedAt).toBeUndefined();
    step(state, [offline({ active: false })], settings(), now + 14 * MINUTE);
    // Believed over more slowly the second time.
    expect(step(state, [offline({ active: false })], settings(), now + 15 * MINUTE).ended).toEqual([]);
    expect(step(state, [offline({ active: false })], settings(), now + 16 * MINUTE).ended).toHaveLength(1);
    const later = now + 17 * MINUTE + AGAIN_MS;
    step(state, [offline()], settings(), later);
    expect(step(state, [offline()], settings(), later + 3 * MINUTE).raised).toHaveLength(1);
  });

  it('leaves what it could not read as it was, and closes what is gone without a word', () => {
    const state = emptyState(), quick = settings({ 'machine-disk': { percent: 90 } });
    const disk = (readings: Reading[], unread: string[] = []): Sample => ({ rule: 'machine-disk', readings, unread });
    const full: Reading = { subject: 'nas:disk', name: 'NAS', active: true, value: 93 };
    expect(step(state, [disk([full])], quick, 0).raised).toHaveLength(1);
    expect(step(state, [disk([{ ...full, value: 95 }])], quick, MINUTE)).toMatchObject({ raised: [], changed: true });
    expect(state.events[0].value).toBe(95);
    expect(step(state, [disk([], ['nas:'])], quick, 2 * MINUTE).changed).toBe(false);
    expect(step(state, [disk([])], quick, 3 * MINUTE).ended).toEqual([]);
    expect(state.events[0].endedAt).toBe(3 * MINUTE);
  });

  it('tells what happens once a single time, and not what was there before', () => {
    const state = emptyState(), failed = (...ids: string[]): Sample => ({ rule: 'proxmox-failed', once: true, readings: ids.map(id => ({ subject: id, name: id, active: true })) });
    expect(step(state, [failed('old')], settings(), 0).raised).toEqual([]);
    expect(step(state, [failed('old', 'new')], settings(), 1).raised).toMatchObject([{ name: 'new', once: true }]);
    expect(step(state, [failed('new')], settings(), 2).raised).toEqual([]);
    expect(Object.keys(state.watched)).toEqual(['proxmox-failed:new']);
    // Turned off and on again, or never told because it was there first: still not news.
    closeKeys(state, () => true, 3);
    expect(step(state, [failed('new')], settings(), 4).raised).toEqual([]);
    const primed = emptyState();
    step(primed, [failed('old')], settings(), 0);
    closeKeys(primed, () => true, 1);
    expect(step(primed, [failed('old')], settings(), 2).raised).toEqual([]);
  });

  it('follows the rules: off, silenced, turned off meanwhile', () => {
    const state = emptyState();
    step(state, [offline()], settings({ 'machine-offline': { enabled: false } }), 0);
    step(state, [offline()], settings({}, { muted: [{ key: 'machine-offline:nas', rule: 'machine-offline', name: 'NAS' }] }), 0);
    step(state, [offline()], settings({}, { enabled: false }), 0);
    expect(state).toEqual(emptyState());
    step(state, [offline()], settings({ 'machine-offline': { minutes: 1, level: 'info' } }), 0);
    expect(step(state, [offline()], settings({ 'machine-offline': { minutes: 1, level: 'info' } }), MINUTE).raised).toMatchObject([{ level: 'info' }]);
    expect(closeKeys(state, key => key.startsWith('machine-offline:'), 2 * MINUTE)).toBe(true);
    expect(state.events[0].endedAt).toBe(2 * MINUTE);
  });

  it('starts suspicions again after a restart, keeps what is open, and drops what is old', () => {
    const state = emptyState();
    step(state, [offline(), { rule: 'docker-down', readings: [{ subject: 'h', name: 'H', active: true }] }], settings({ 'docker-down': { minutes: 1 } }), 0);
    step(state, [{ rule: 'docker-down', readings: [{ subject: 'h', name: 'H', active: true }] }], settings({ 'docker-down': { minutes: 1 } }), MINUTE);
    forgetSuspicions(state);
    expect(Object.keys(state.watched)).toEqual(['docker-down:h']);
    state.events.push({ id: 'x', key: 'machine-disk:x', rule: 'machine-disk', level: 'info', name: 'x', at: 0, endedAt: 1 });
    step(state, [], settings(), KEEP_MS + 2);
    expect(state.events.map(event => event.rule)).toEqual(['docker-down']);
  });
});

describe('what is watched', () => {
  const machine = (id: string) => ({ id, name: id.toUpperCase(), host: '', icon: '', source: { integrationId: 'g' } });
  const context = (machines: Record<string, Partial<DeviceStatus>>, devices = ['nas', 'pc']) => ({
    config: { devices: devices.map(machine), integrations: [{ id: 'g', type: 'glances', name: 'G', settings: { ip: '192.0.2.1' } }], categories: [] } as unknown as DashboardConfig,
    machines: machines as Record<string, DeviceStatus>, now: 0, on: () => true, at: (rule: Parameters<typeof effectiveRule>[1]) => effectiveRule(settings(), rule),
  });
  it('reads the machines: one that is off hides its measures, not the others’', () => {
    const samples = machineSamples(context({ nas: { online: true, metrics: [{ key: 'disk.usage:/', kind: 'disk', name: 'Data', percent: 92.4 }, { key: 'cpu.usage', kind: 'cpu', percent: 20, temperatureC: 86 }] }, pc: { online: false, error: 'integrations.error.timeout', errorParameters: { service: 'Glances' } } }));
    const of = (rule: string) => samples.find(sample => sample.rule === rule)!;
    expect(of('machine-offline')).toMatchObject({ unread: [], readings: [{ subject: 'nas', active: false }, { subject: 'pc', name: 'PC', active: true, detail: 'integrations.error.timeout', parameters: { service: 'Glances' } }] });
    expect(of('machine-disk')).toMatchObject({ unread: ['pc:'], readings: [{ subject: 'nas:disk.usage:/', active: true, value: 92, detail: 'Data' }] });
    expect(of('machine-temperature').readings).toMatchObject([{ active: true, value: 86 }]);
    // Not read yet: neither fine nor gone.
    expect(machineSamples(context({}))[0]).toMatchObject({ readings: [], unread: ['nas', 'pc'] });
  });

  it('only watches containers it saw running', () => {
    const host = { id: 'h', name: 'Host' };
    const first = containerSamples(host, [{ Id: '1', Names: ['/web'], State: 'running', Status: 'Up 3 hours (unhealthy)' }, { Id: '2', Names: ['/job'], State: 'exited', Status: 'Exited (0)' }], false, []);
    expect(first.ran).toEqual(['web']);
    expect(first.stopped).toEqual([{ subject: 'h:web', name: 'web', active: false }]);
    expect(first.unhealthy).toMatchObject([{ active: true }]);
    expect(containerSamples(host, [{ Id: '1', Names: ['/web'], State: 'exited' }], true, first.ran).stopped).toEqual([{ subject: 'h:web', name: 'web', active: true, detail: 'Host' }]);
    expect(containerSamples(host, [], false, first.ran)).toEqual({ stopped: [], unhealthy: [], ran: [] });
  });

  it('tells a power cut, and a certificate near its end by its own life', () => {
    const [battery, low] = powerSamples({ unread: ['lost'], answers: [{ id: 'u', name: 'UPS', answer: { power: 'battery', lowBattery: false, batteryPercent: 87.6 } as UpsSummary }, { id: 'gone', name: 'Old', answer: { power: 'unknown', offline: true } as UpsSummary }] });
    expect(battery).toEqual({ rule: 'power-battery', unread: ['lost', 'gone'], readings: [{ subject: 'u', name: 'UPS', active: true, value: 88 }] });
    expect(low.readings[0].active).toBe(false);
    const route = (host: string, life: number, left: number) => ({ host, certificate: { notBefore: left - life, notAfter: left, trusted: true } });
    const answer = { routes: [route('public', 90 * DAY, 10 * DAY), route('fresh', 90 * DAY, 40 * DAY), route('local', DAY / 2, DAY / 4), route('stuck', DAY / 2, DAY / 24)] } as unknown as ProxyDomainsSummary;
    expect(certificateReadings([{ id: 'p', answer }], 14, 0).map(reading => [reading.name, reading.active, reading.value])).toEqual([['public', true, 10], ['fresh', false, 40], ['local', false, 0], ['stuck', true, 0]]);
  });
});

describe('settings', () => {
  it('keeps what it knows', () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ enabled: false, tellEnd: false, rules: { 'machine-disk': { percent: 95, minutes: 3, level: 'boom' }, 'machine-offline': { minutes: 7, enabled: false }, nope: { enabled: true } }, quiet: { enabled: true, from: '25:00', to: '06:30', timeZone: 'Mars/Base' },
      muted: [{ key: 'machine-disk:x', rule: 'machine-disk', name: 'X' }, { key: 'machine-disk:x', rule: 'service-down' }, 'x'] })).toEqual({
      enabled: false, tellEnd: false, rules: { 'machine-disk': { percent: 95 }, 'machine-offline': { enabled: false } }, quiet: { enabled: true, from: '22:00', to: '06:30', timeZone: 'UTC' }, muted: [{ key: 'machine-disk:x', rule: 'machine-disk', name: 'X' }],
    });
  });
  it('knows the quiet hours of the administrator, over midnight', () => {
    const quiet = { enabled: true, from: '22:00', to: '07:00', timeZone: 'Europe/Paris' }, at = (time: string) => isQuiet(quiet, Date.parse(`2026-12-24T${time}:00Z`));
    expect([at('20:59'), at('21:00'), at('05:59'), at('06:00')]).toEqual([false, true, true, false]);
    expect(isQuiet({ ...quiet, enabled: false }, Date.parse('2026-12-24T23:00:00Z'))).toBe(false);
  });
  it('has its words in every language', () => {
    for (const language of Object.keys(messages) as (keyof typeof messages)[]) {
      for (const rule of RULES) for (const part of ['rule', 'event', 'over']) expect(messages[language][`notifications.${part}.${rule.id}`], `${language}: ${part}.${rule.id}`).toBeTruthy();
      for (const field of CHANNEL_TYPES.flatMap(type => [...type.fields])) expect(messages[language][field.label], `${language}: ${field.label}`).toBeTruthy();
    }
  });
});

describe('sending', () => {
  const event = (name: string, level: NotificationEvent['level'] = 'critical'): NotificationEvent => ({ id: name, key: `service-down:${name}`, rule: 'service-down', level, name, detail: 'http://x.example.com', at: 0 });
  const channel = (type: NotificationChannel['type'], given: Record<string, string>, secrets: Record<string, string>): NotificationChannel => { const read = readChannel({ id: 'chan-1', type, settings: given, secrets }, undefined); if ('error' in read) throw new Error(read.error); return read.channel; };

  it('writes to each service the way it expects', () => {
    const [message] = compose([event('Media')], false, 'en', 0);
    expect(message.title).toBe(eventTitle(event('Media'), (key, values) => messages.en[key].replace('{name}', String(values?.name))));
    expect(requestOf(channel('ntfy', { url: 'https://ntfy.sh/' }, { topic: 'lab', token: 'tk_x' }), message)).toEqual({ url: 'https://ntfy.sh/', headers: { Authorization: 'Bearer tk_x' }, json: { topic: 'lab', title: message.title, message: 'http://x.example.com', priority: 5, tags: ['rotating_light'] } });
    expect(requestOf(channel('gotify', { url: 'https://gotify.example.com' }, { token: 'abc' }), message)).toMatchObject({ url: 'https://gotify.example.com/message', headers: { 'X-Gotify-Key': 'abc' }, json: { priority: 8 } });
    expect(requestOf(channel('discord', {}, { webhook: 'https://discord.com/api/webhooks/123/ab-c_d' }), message)).toMatchObject({ json: { allowed_mentions: { parse: [] }, embeds: [{ title: message.title }] } });
    expect(requestOf(channel('telegram', { chat: '42' }, { token: `123:${'a'.repeat(30)}` }), message)).toMatchObject({ url: `https://api.telegram.org/bot123:${'a'.repeat(30)}/sendMessage`, json: { chat_id: '42' } });
    expect(requestOf(channel('webhook', {}, { webhook: 'https://n8n.example.com/hook?x=1' }), message)).toMatchObject({ url: 'https://n8n.example.com/hook?x=1', json: { app: 'NasDash', level: 'critical', events: [{ name: 'Media' }] } });
  });

  it('puts NasDash’s own messages in words, with what they name', () => {
    const [message] = compose([{ ...event('NAS'), rule: 'machine-offline', detail: 'integrations.error.unavailable', parameters: { service: 'Glances' } }], false, 'fr', 0);
    expect(message.body).toBe(messages.fr['integrations.error.unavailable'].replace('{service}', 'Glances'));
  });

  it('tells an outage in one message, and chooses who hears it', () => {
    const many = ['A', 'B', 'C', 'D'].map(name => event(name));
    const [one, ...rest] = compose(many, false, 'fr', 0);
    expect(rest).toEqual([]);
    expect(one.body.split('\n')).toHaveLength(4);
    expect(compose(many.slice(0, 2), true, 'en', 5 * MINUTE)[0]).toMatchObject({ over: true, body: expect.stringContaining('5 min') });
    const target = channel('gotify', { url: 'https://gotify.example.com' }, { token: 'abc' }), mixed = [event('A'), event('B', 'warning'), event('C', 'info')];
    expect(wantedBy(target, mixed, settings(), 0).map(item => item.name)).toEqual(['A', 'B']);
    expect(wantedBy(target, mixed, settings({}, { quiet: { enabled: true, from: '00:00', to: '23:59', timeZone: 'UTC' } }), 0).map(item => item.name)).toEqual(['A']);
    expect(wantedBy({ ...target, enabled: false }, mixed, settings(), 0)).toEqual([]);
  });

  it('never gives a secret back, nor sends it to another address', () => {
    const saved = channel('ntfy', { url: 'https://ntfy.sh' }, { topic: 'lab', token: 'tk_x' });
    expect(publicChannel(saved).secrets).toEqual({ topic: SECRET_KEPT, token: SECRET_KEPT });
    expect(readChannel({ ...publicChannel(saved), name: 'Phone', from: 'info' }, saved)).toEqual({ channel: { ...saved, name: 'Phone', from: 'info' } });
    expect(readChannel({ ...publicChannel(saved), settings: { url: 'https://evil.example.com' } }, saved)).toEqual({ error: 'integrations.secretRequired' });
    expect(readChannel({ id: 'chan-1', type: 'discord', secrets: { webhook: 'https://example.com/api/webhooks/1/a' } }, undefined)).toEqual({ error: 'notifications.channel.notDiscord' });
    expect(readChannel({ id: 'chan-1', type: 'webhook', secrets: { webhook: 'file:///etc/passwd' } }, undefined)).toEqual({ error: 'integrations.error.invalidUrl' });
    expect(readChannel({ id: 'chan-1', type: 'gotify', settings: { url: 'https://g.example.com' } }, undefined)).toEqual({ error: 'notifications.channel.missing' });
    expect(readChannel({ id: '../x', type: 'ntfy' }, undefined)).toHaveProperty('error');
  });
});

describe('what is kept', () => {
  let directory: string;
  beforeEach(() => { directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nd-notif-')); vi.stubEnv('NASDASH_DATA_DIR', directory); vi.stubEnv('NASDASH_DEMO_MODE', ''); vi.stubEnv('NASDASH_JWT_SECRET', 'fictional-secret-for-tests-only-0123456789'); vi.resetModules(); delete (globalThis as { __nasdashNotifications?: unknown }).__nasdashNotifications; });
  afterEach(() => { vi.unstubAllEnvs(); fs.rmSync(directory, { recursive: true, force: true }); delete (globalThis as { __nasdashNotifications?: unknown }).__nasdashNotifications; });

  it('encrypts the secrets on disk and reads them back', async () => {
    const store = await import('./store');
    const saved: NotificationChannel = { id: 'chan-1', type: 'gotify', name: 'G', enabled: true, from: 'warning', settings: { url: 'https://g.example.com' }, secrets: { token: 'very-secret' } };
    store.writeChoices({ settings: settings({ 'machine-disk': { percent: 95 } }), channels: [saved] });
    expect(fs.readFileSync(path.join(directory, 'notifications.json'), 'utf8')).not.toContain('very-secret');
    store.resetNotificationCache();
    expect(store.readChoices()).toEqual({ settings: settings({ 'machine-disk': { percent: 95 } }), channels: [saved] });
  });

  it('counts what each user has not seen, open problems first, and sets a broken file aside', async () => {
    const store = await import('./store'), log = store.readLog();
    log.events.push({ id: '1', key: 'service-down:a', rule: 'service-down', level: 'warning', name: 'a', at: 10 }, { id: '2', key: 'service-down:b', rule: 'service-down', level: 'critical', name: 'b', at: 5 }, { id: '3', key: 'machine-disk:c', rule: 'machine-disk', level: 'critical', name: 'c', at: 20, endedAt: 30 });
    store.markSeen('admin', 12);
    expect(store.eventsFor('admin')).toMatchObject({ unread: 1, open: 2, events: [{ id: '2' }, { id: '1' }, { id: '3' }] });
    expect(store.eventsFor('other').unread).toBe(3);
    store.clearEnded();
    store.resetNotificationCache();
    expect(store.eventsFor('admin').events).toHaveLength(2);
    fs.writeFileSync(path.join(directory, 'notifications-log.json'), '{broken');
    store.resetNotificationCache();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(store.eventsFor('admin').events).toEqual([]);
    expect(fs.readdirSync(directory).some(name => name.startsWith('notifications-log.json.unreadable-'))).toBe(true);
  });
});
