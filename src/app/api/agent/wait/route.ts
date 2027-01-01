import { enter, PRIVATE, refusal, words } from '@/lib/mcp/door';
import { requestOf } from '@/lib/mcp/requests';

/**
 * Holds the line until a person has answered, then says what. An agent runs it
 * in the background and is woken by its end: waiting costs it nothing. A line
 * break now and then keeps what is in between from hanging up.
 */
export const dynamic = 'force-dynamic';
const BEAT_MS = 20_000;
export async function GET(request: Request) {
  const entry = enter(request);
  if ('refused' in entry) return refusal(entry.refused);
  const { access } = entry.who, id = new URL(request.url).searchParams.get('id') ?? '';
  if (!requestOf(access, id, 0)) return words(`No request ${id.slice(0, 20)}: it was forgotten, or never made.`, 404);
  const encoder = new TextEncoder();
  let gone = false;
  return new Response(new ReadableStream({
    async start(stream) {
      const say = (text: string) => { if (!gone) try { stream.enqueue(encoder.encode(text)); } catch { gone = true; } };
      // The headers leave at once.
      say('\n');
      while (!gone) {
        const found = requestOf(access, id, BEAT_MS);
        if (!found) { say('It was forgotten: NasDash restarted.\n'); break; }
        const { state, text } = await found;
        if (state !== 'waiting' && state !== 'running') { say(`${text}\n`); break; }
        say('\n');
      }
      if (!gone) try { stream.close(); } catch { /* Already closed by the other side. */ }
    },
    cancel() { gone = true; },
  }), { headers: { ...PRIVATE, 'Content-Type': 'text/plain; charset=utf-8', 'X-Accel-Buffering': 'no' } });
}
