import { NextRequest, NextResponse } from 'next/server';
import { isDemoMode } from '@/lib/demoMode';
import type { McpNote } from '@/lib/mcp/areas';
import { readNotes } from '@/lib/mcp/notes';
import { readMcp } from '@/lib/mcp/store';
import { resolveWidgetSettings } from '@/lib/widgetData/resolve';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';

/** The note a widget shows: the latest, or the one of the assistant it was set to. */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
export interface AiNoteAnswer {
  note: McpNote | null;
  /** For administrators, who choose whose note it is. */
  assistants?: { id: string; name: string }[];
  /** The demo's own note, to be said in the visitor's language. */
  example?: true;
}
const example = (): McpNote => ({ access: 'demo', name: 'Claude', at: Date.now() - 2 * 3_600_000, text: 'demo.aiNote.text', points: [{ text: 'demo.aiNote.disk', detail: 'demo.aiNote.diskDetail', state: 'warn' }, { text: 'demo.aiNote.updates', detail: 'demo.aiNote.updatesDetail', state: 'ok' }, { text: 'demo.aiNote.backups', detail: 'demo.aiNote.backupsDetail', state: 'ok' }] });

export async function POST(request: NextRequest) {
  try {
    const body = await boundedJson(request), resolved = resolveWidgetSettings(request, body.widgetId, 'ai-note', body.draft);
    if (!resolved.ok) throw new ServiceError(resolved.error, resolved.status);
    const notes = readNotes(), wanted = resolved.settings.assistant, note = (typeof wanted === 'string' ? notes.find(item => item.access === wanted) : notes[0]) ?? null;
    return NextResponse.json({
      note: note ?? (isDemoMode() ? example() : null), ...(!note && isDemoMode() ? { example: true } : {}),
      ...(resolved.principal.role === 'admin' ? { assistants: readMcp().accesses.map(({ id, name }) => ({ id, name })) } : {}),
    } satisfies AiNoteAnswer, { headers });
  } catch (error) { return serviceFailure(error); }
}
