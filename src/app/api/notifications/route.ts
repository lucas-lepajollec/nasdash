import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin, getSessionFromRequest } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';
import { demoEvents } from '@/lib/notifications/demo';
import { isEventKey, readSettings } from '@/lib/notifications/rules';
import { clearEnded, eventsFor, markSeen, readChoices, writeChoices } from '@/lib/notifications/store';
import { settingsChanged } from '@/lib/notifications/watch';

/**
 * The bell. What happened tells a lot about an installation (machines,
 * services, containers): administrators only, reading included.
 */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const answer = (request: NextRequest) => {
  const { settings } = readChoices();
  return NextResponse.json({ enabled: settings.enabled, ...eventsFor(getSessionFromRequest(request)?.username ?? '') }, { headers });
};

export async function GET(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  if (isDemoMode()) return NextResponse.json({ enabled: true, ...demoEvents() }, { headers });
  return answer(request);
}

/** `{ action: 'seen' | 'clear' }`, or `{ action: 'mute', key }`: never again about this one. */
export async function POST(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  try {
    const body = await boundedJson(request);
    if (isDemoMode()) {
      // Shown as done until the next reading: the demo keeps nothing.
      const feed = demoEvents(), events = feed.events.filter(event => (body.action === 'clear' ? !event.once && !event.endedAt : body.action !== 'mute' || event.key !== body.key));
      return NextResponse.json({ enabled: true, ...feed, events, unread: 0, seenAt: Date.now() }, { headers });
    }
    if (body.action === 'seen') markSeen(getSessionFromRequest(request)?.username ?? '');
    else if (body.action === 'clear') clearEnded();
    else if (body.action === 'mute' && isEventKey(body.key)) {
      const event = eventsFor('').events.find(item => item.key === body.key), choices = readChoices();
      if (!event) throw new ServiceError('widgets.error.notFound', 404);
      writeChoices({ ...choices, settings: readSettings({ ...choices.settings, muted: [...choices.settings.muted.filter(item => item.key !== event.key), { key: event.key, rule: event.rule, name: [event.name, event.detail].filter(Boolean).join(' · ') }] }) });
      settingsChanged([event.key]);
    } else throw new ServiceError('widgets.error.invalidRequest', 400);
    return answer(request);
  } catch (error) { return serviceFailure(error); }
}
