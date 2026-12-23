import { NextResponse } from 'next/server';
import { readConfig, writeCalendar } from '@/lib/config';
import { randomUUID } from 'node:crypto';
import { checkAdmin } from '@/lib/auth';
import { checkReadAccess, READ_ACCESS } from '@/lib/access';
import {
  RequestValidationError,
  assertSafeIdentifier,
  readBoolean,
  readJsonObject,
  readString,
} from '@/lib/requestValidation';
import { withDemoSession } from '@/lib/demoSession';
import { validateCalendarDates } from '@/lib/calendarDates';

export const dynamic = 'force-dynamic';
const MAX_CALENDAR_BODY_BYTES = 64 * 1024;

function validationResponse(error: unknown) {
  if (error instanceof RequestValidationError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  return null;
}

async function handleGET(req: Request) {
  const config = readConfig();
  const access = checkReadAccess(
    req,
    config.settings?.securityMode || 'public',
    READ_ACCESS.calendar
  );
  if (access.error) return access.error;

  return NextResponse.json(config.localEvents || []);
}

async function handlePOST(req: Request) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  try {
    const body = await readJsonObject(req, MAX_CALENDAR_BODY_BYTES);
    const config = readConfig();
    if (!config.localEvents) config.localEvents = [];

    const title = readString(body, 'title', { maxLength: 200 });
    const start = readString(body, 'start', { required: true, maxLength: 64 })!;
    const end = readString(body, 'end', { maxLength: 64 });
    validateCalendarDates(start, end);
    const description = readString(body, 'description', { maxLength: 4000 });
    const isAllDay = readBoolean(body, 'isAllDay');

    const newEvent = {
      id: randomUUID(),
      title: title || 'Nouvel événement',
      start,
      end,
      description,
      isAllDay: isAllDay || false
    };

    config.localEvents.push(newEvent);
    if (!writeCalendar(config.localEvents)) {
      return NextResponse.json({ error: 'Impossible d’enregistrer le calendrier.' }, { status: 500 });
    }

    return NextResponse.json(newEvent, { status: 201 });
  } catch (e: unknown) {
    const response = validationResponse(e);
    if (response) return response;
    console.error("Calendar API error (POST):", e);
    return NextResponse.json({ error: 'Une erreur interne est survenue.' }, { status: 500 });
  }
}

async function handlePUT(req: Request) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  try {
    const body = await readJsonObject(req, MAX_CALENDAR_BODY_BYTES);
    const id = assertSafeIdentifier(readString(body, 'id', { required: true, maxLength: 128 })!);
    const config = readConfig();
    if (!config.localEvents) config.localEvents = [];

    const event = config.localEvents.find(e => e.id === id);
    if (!event) return NextResponse.json({ error: 'Événement non trouvé' }, { status: 404 });

    const title = readString(body, 'title', { maxLength: 200 });
    const start = readString(body, 'start', { maxLength: 64 });
    const end = readString(body, 'end', { maxLength: 64 });
    validateCalendarDates(start, end);
    const description = readString(body, 'description', { maxLength: 4000 });
    const isAllDay = readBoolean(body, 'isAllDay');

    validateCalendarDates(start ?? event.start, end ?? event.end);
    if (title !== undefined) event.title = title;
    if (start !== undefined) event.start = start;
    if (end !== undefined) event.end = end;
    if (description !== undefined) event.description = description;
    if (isAllDay !== undefined) event.isAllDay = isAllDay;

    if (!writeCalendar(config.localEvents)) {
      return NextResponse.json({ error: 'Impossible d’enregistrer le calendrier.' }, { status: 500 });
    }
    return NextResponse.json(event);
  } catch (e: unknown) {
    const response = validationResponse(e);
    if (response) return response;
    console.error("Calendar API error (PUT):", e);
    return NextResponse.json({ error: 'Une erreur interne est survenue.' }, { status: 500 });
  }
}

async function handleDELETE(req: Request) {
  const authError = checkAdmin(req);
  if (authError) return authError;


  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'ID requis' }, { status: 400 });
    assertSafeIdentifier(id);

    const config = readConfig();
    if (!config.localEvents) config.localEvents = [];

    const filtered = config.localEvents.filter(e => e.id !== id);
    if (!writeCalendar(filtered)) {
      return NextResponse.json({ error: 'Impossible d’enregistrer le calendrier.' }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const response = validationResponse(e);
    if (response) return response;
    console.error("Calendar API error (DELETE):", e);
    return NextResponse.json({ error: 'Une erreur interne est survenue.' }, { status: 500 });
  }
}

export function GET(req: Request) {
  return withDemoSession(req, () => handleGET(req));
}

export function POST(req: Request) {
  return withDemoSession(req, () => handlePOST(req));
}

export function PUT(req: Request) {
  return withDemoSession(req, () => handlePUT(req));
}

export function DELETE(req: Request) {
  return withDemoSession(req, () => handleDELETE(req));
}
