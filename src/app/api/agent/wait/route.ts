import { enter, PRIVATE, refusal, words } from '@/lib/mcp/door';
import { requestOf } from '@/lib/mcp/requests';
import { openAccess } from '@/lib/mcp/store';

/**
 * Holds the line until a person has answered, then says what. An agent runs it
 * in the background and is woken by its end: waiting costs it nothing. A line
 * break now and then keeps what is in between from hanging up.
 */
export const dynamic = 'force-dynamic';
const BEAT_MS = 20_000, HELD = 8;
const held = new Map<string, number>();
export async function GET(request: Request) {
  const entry = enter(request);
  if ('refused' in entry) return refusal(entry.refused);
  const { access } = entry.who, id = new URL(request.url).searchParams.get('id') ?? '';
  if (!requestOf(access, id, 0)) return words(`No request ${id.slice(0, 20)}: it was forgotten, or never made.`, 404);
  if ((held.get(access.id) ?? 0) >= HELD) return words(`${HELD} of your requests are waited for already.`, 429);
  held.set(access.id, (held.get(access.id) ?? 0) + 1);
  const release = () => { const left = (held.get(access.id) ?? 1) - 1; if (left > 0) held.set(access.id, left); else held.delete(access.id); };
  const encoder = new TextEncoder();
  let gone = false;
  return new Response(new ReadableStream({
    async start(stream) {
      const say = (text: string) => { if (!gone) try { stream.enqueue(encoder.encode(text)); } catch { gone = true; } };
      // The headers leave at once.
      say('\n');
      while (!gone) {
        if (!openAccess(access.id)) { say('This access was closed.\n'); break; }
        const found = requestOf(access, id, BEAT_MS);
        if (!found) { say('It was forgotten: NasDash restarted.\n'); break; }
        const { state, text } = await found;
        if (state !== 'waiting' && state !== 'running') { say(`${text}\n`); break; }
        say('\n');
      }
      release();
      if (!gone) try { stream.close(); } catch { /* Already closed by the other side. */ }
    },
    cancel() { gone = true; },
  }), { headers: { ...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8', 'X-Accel-Buffering': 'no' } });
}
