import { randomUUID } from 'node:crypto';
import { effectiveRule, type NotificationEvent, type NotificationSettings, type RuleId } from './rules';

/** What a source says of one thing right now. */
export interface Reading {
  /** The thing, unique within its rule (a device id…). */
  subject: string;
  name: string;
  active: boolean;
  detail?: string;
  /** What `detail` needs when it is one of NasDash's messages. */
  parameters?: Record<string, string | number>;
  value?: number;
}
/** Every thing a rule watches, read at once: a thing missing from it is gone, unless its source could not be read. */
export interface Sample {
  rule: RuleId;
  readings: Reading[];
  /** Beginnings of the subjects that could not be read (a machine that is off, an engine out of reach): neither fine nor gone. */
  unread?: string[];
  /** The readings happened once (a failed task): each is told one time. */
  once?: boolean;
}

interface Watched {
  /** Since when it has been wrong without a break. */
  since: number;
  /** The event it became, once it lasted long enough. */
  event?: string;
  /** Since when it has been fine again. */
  fineSince?: number;
  /** It happened once: known for as long as its source lists it. */
  once?: true;
}
export interface NotificationState {
  watched: Record<string, Watched>;
  /** Rules of things that happen once, read a first time: what was already there then is not news. */
  primed: RuleId[];
  events: NotificationEvent[];
  /** Per Docker host, the containers seen running: only those can stop. */
  ran: Record<string, string[]>;
}
export const emptyState = (): NotificationState => ({ watched: {}, primed: [], events: [], ran: {} });

/** Fine for this long before it is over: a source that answers one time in two is one problem. */
export const RECOVER_MS = 60_000;
/** Back this soon after it ended, it is the same event again. */
export const AGAIN_MS = 30 * 60_000;
export const KEEP_EVENTS = 300;
export const KEEP_MS = 30 * 86_400_000;

export interface StepResult { raised: NotificationEvent[]; ended: NotificationEvent[]; changed: boolean }

/**
 * One look at the samples: what starts, what ends. Changes `state` in place.
 * Nothing here reads the clock or the network, so every case is a test.
 */
export function step(state: NotificationState, samples: readonly Sample[], settings: NotificationSettings, now: number): StepResult {
  const raised: NotificationEvent[] = [], ended: NotificationEvent[] = [];
  const muted = new Set(settings.muted.map(item => item.key));
  let changed = false;
  const eventOf = (id: string | undefined) => (id ? state.events.find(event => event.id === id) : undefined);
  const end = (key: string, tell: boolean) => {
    const event = eventOf(state.watched[key]?.event);
    delete state.watched[key];
    changed = true;
    if (!event || event.once || event.endedAt) return;
    event.endedAt = now;
    if (tell) ended.push(event);
  };

  for (const sample of samples) {
    const rule = effectiveRule(settings, sample.rule), prefix = `${sample.rule}:`;
    const seen = new Set<string>(), first = sample.once && !state.primed.includes(sample.rule);
    if (first) { state.primed.push(sample.rule); changed = true; }
    for (const reading of sample.readings) {
      const key = `${prefix}${reading.subject}`, known = state.watched[key];
      seen.add(key);
      if (!rule.enabled || muted.has(key)) { if (known && !sample.once) end(key, false); continue; }
      if (sample.once) {
        if (known) continue;
        const event: NotificationEvent = { id: randomUUID(), key, rule: sample.rule, level: rule.level, name: reading.name, at: now, once: true, ...(reading.detail ? { detail: reading.detail } : {}), ...(reading.parameters ? { parameters: reading.parameters } : {}), ...(reading.value !== undefined ? { value: reading.value } : {}) };
        state.watched[key] = { since: now, event: event.id, once: true };
        changed = true;
        if (!first) { state.events.unshift(event); raised.push(event); }
        continue;
      }
      if (!reading.active) {
        if (!known) continue;
        if (!known.event) { delete state.watched[key]; changed = true; continue; }
        known.fineSince ??= now;
        // One that keeps coming back is believed over more slowly each time.
        if (now - known.fineSince >= Math.min(AGAIN_MS, RECOVER_MS * 2 ** (eventOf(known.event)?.again ?? 0))) end(key, true);
        continue;
      }
      const watched = known ?? (state.watched[key] = { since: now });
      if (!known) changed = true;
      delete watched.fineSince;
      const current = eventOf(watched.event);
      if (current) {
        // Worse or better than when it began: the figure follows, quietly.
        if (reading.value !== undefined && current.value !== reading.value) { current.value = reading.value; changed = true; }
        continue;
      }
      if (now - watched.since < rule.minutes * 60_000) continue;
      const last = state.events.find(event => event.key === key);
      changed = true;
      if (last?.endedAt && now - last.endedAt < AGAIN_MS) {
        // Told again: its end was, and nobody should believe it is still fine.
        delete last.endedAt;
        delete last.parameters;
        Object.assign(last, { at: now, since: watched.since, again: (last.again ?? 0) + 1, detail: reading.detail, value: reading.value }, reading.parameters ? { parameters: reading.parameters } : {});
        watched.event = last.id;
        raised.push(last);
        continue;
      }
      const event: NotificationEvent = { id: randomUUID(), key, rule: sample.rule, level: rule.level, name: reading.name, at: now, ...(watched.since < now ? { since: watched.since } : {}), ...(reading.detail ? { detail: reading.detail } : {}), ...(reading.parameters ? { parameters: reading.parameters } : {}), ...(reading.value !== undefined ? { value: reading.value } : {}) };
      watched.event = event.id;
      state.events.unshift(event);
      raised.push(event);
    }
    // Removed from the dashboard, or no longer reported: over, without a word.
    for (const key of Object.keys(state.watched)) if (key.startsWith(prefix) && !seen.has(key) && !sample.unread?.some(start => key.startsWith(prefix + start))) end(key, false);
  }

  const kept = state.events.filter((event, index) => index < KEEP_EVENTS && (now - (event.endedAt ?? event.at) < KEEP_MS || (!event.once && !event.endedAt)));
  if (kept.length !== state.events.length) { state.events = kept; changed = true; }
  return { raised, ended, changed };
}

/** NasDash was stopped meanwhile: what was only suspected starts again from now. */
export function forgetSuspicions(state: NotificationState) {
  for (const [key, watched] of Object.entries(state.watched)) if (!watched.event) delete state.watched[key];
}

/** A rule was turned off, or a thing silenced: its open events are over. */
export function closeKeys(state: NotificationState, closed: (key: string) => boolean, now: number): boolean {
  let changed = false;
  for (const [key, watched] of Object.entries(state.watched)) {
    if (!closed(key)) continue;
    if (watched.once) continue;
    const event = state.events.find(candidate => candidate.id === watched.event);
    if (event && !event.endedAt) event.endedAt = now;
    delete state.watched[key];
    changed = true;
  }
  return changed;
}
