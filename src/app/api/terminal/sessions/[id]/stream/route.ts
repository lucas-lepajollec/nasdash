import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { attachTerminal, type TerminalEvent } from '@/lib/terminal/sessions';
import { terminalUser } from '@/lib/terminal/routeAccess';

export const dynamic = 'force-dynamic';

const HEARTBEAT_MS = 20_000;

/**
 * GET /api/terminal/sessions/<id>/stream: the shell's output as server-sent
 * events, each numbered; a reconnecting browser sends the last number it
 * drew (Last-Event-ID, or `?after=`) and gets only what followed.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = terminalUser(req, false);
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  const lastSeen = Number(req.headers.get('last-event-id') ?? new URL(req.url).searchParams.get('after') ?? 0);
  const after = Number.isSafeInteger(lastSeen) && lastSeen > 0 ? lastSeen : 0;
  const encoder = new TextEncoder();
  let detach: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        detach?.();
        if (heartbeat) clearInterval(heartbeat);
        try { controller.close(); } catch { /* already closed */ }
      };
      const send = (text: string) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(text)); } catch { close(); }
      };
      const forward = (event: TerminalEvent) => {
        if (event.type === 'data') send(`id: ${event.seq}\nevent: output\ndata: ${JSON.stringify(event.text)}\n\n`);
        else if (event.type === 'reset') send('event: reset\ndata: {}\n\n');
        else { send('event: exit\ndata: {}\n\n'); queueMicrotask(close); }
      };
      detach = attachTerminal(id, user.username, after, forward);
      if (!detach) {
        send('event: exit\ndata: {}\n\n');
        close();
        return;
      }
      // Keeps proxies from closing a quiet stream, and ends it once the
      // account is no longer an administrator (or signed out).
      heartbeat = setInterval(() => {
        if (getSessionFromRequest(req)?.role !== 'admin') { close(); return; }
        send(': ping\n\n');
      }, HEARTBEAT_MS);
      req.signal.addEventListener('abort', close);
    },
    cancel() {
      closed = true;
      detach?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    },
  });
}
