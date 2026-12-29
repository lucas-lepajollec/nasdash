import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { interpolate, messages } from '@/i18n/messages';
import { readConfig } from '@/lib/config';
import { isDemoMode } from '@/lib/demoMode';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';
import { readChannel } from '@/lib/notifications/channelTypes';
import { failureKey, send } from '@/lib/notifications/channels';
import { readChoices } from '@/lib/notifications/store';

export const dynamic = 'force-dynamic';

/** Sends a trial message through a channel as typed in its form (administrators): `{ ok, message }`. Nothing is saved. */
export async function POST(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  try {
    const body = await boundedJson(request);
    if (isDemoMode()) return NextResponse.json({ ok: true, message: 'integrations.test.demo' });
    const read = readChannel(body.channel, readChoices().channels.find(item => item.id === (body.channel as { id?: unknown } | null)?.id));
    if ('error' in read) throw new ServiceError(read.error, 400);
    const language = readConfig().settings?.uiLanguage ?? 'en', t = (key: string) => interpolate(messages[language][key] ?? key);
    try { await send(read.channel, { title: t('notifications.test.title'), body: t('notifications.test.body'), level: 'info', over: false, events: [], at: Date.now() }); }
    catch (error) { return NextResponse.json({ ok: false, message: failureKey(error), ...(error instanceof ServiceError && error.parameters ? { messageParameters: error.parameters } : {}) }); }
    return NextResponse.json({ ok: true, message: 'notifications.test.sent' });
  } catch (error) { return serviceFailure(error); }
}
