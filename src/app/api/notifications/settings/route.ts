import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';
import { publicChannel, readChannel } from '@/lib/notifications/channelTypes';
import { demoChoices } from '@/lib/notifications/demo';
import { readSettings } from '@/lib/notifications/rules';
import { readChoices, writeChoices } from '@/lib/notifications/store';
import { settingsChanged } from '@/lib/notifications/watch';

/** What is watched, and where it is sent (administrators). Secrets go in, never out. */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
const MAX_CHANNELS = 20;
const answer = () => { const { settings, channels } = readChoices(); return NextResponse.json({ settings, channels: channels.map(publicChannel) }, { headers }); };

export async function GET(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  if (isDemoMode()) return NextResponse.json({ demo: true, ...demoChoices() }, { headers });
  return answer();
}

/** `{ settings }`, `{ channel }` (added or changed) or `{ removeChannel }`. */
export async function PUT(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  try {
    const body = await boundedJson(request);
    if (isDemoMode()) return NextResponse.json({ demo: true, ...demoChoices(), ...(body.settings ? { settings: readSettings(body.settings) } : {}) }, { headers });
    const choices = readChoices();
    if (body.settings !== undefined) {
      writeChoices({ ...choices, settings: readSettings(body.settings) });
      settingsChanged();
    } else if (body.channel !== undefined) {
      const saved = choices.channels.find(item => item.id === (body.channel as { id?: unknown } | null)?.id);
      const read = readChannel(body.channel, saved);
      if ('error' in read) throw new ServiceError(read.error, 400);
      if (!saved && choices.channels.length >= MAX_CHANNELS) throw new ServiceError('notifications.channel.tooMany', 400);
      const channel = { ...read.channel, ...(saved?.last ? { last: saved.last } : {}) };
      writeChoices({ ...choices, channels: saved ? choices.channels.map(item => (item === saved ? channel : item)) : [...choices.channels, channel] });
    } else if (typeof body.removeChannel === 'string') {
      writeChoices({ ...choices, channels: choices.channels.filter(item => item.id !== body.removeChannel) });
    } else throw new ServiceError('widgets.error.invalidRequest', 400);
    return answer();
  } catch (error) { return serviceFailure(error); }
}
