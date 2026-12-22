import { NextResponse } from 'next/server';
import { getSessionFromRequest, verifyCsrf } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { TerminalError } from './ssh';

/**
 * Who may use the terminal routes: a signed-in administrator, never in the
 * public demo (its terminal is simulated in the browser). Requests that
 * change something also pass the same-origin check.
 */
export function terminalUser(req: Request, changes: boolean): { username: string } | NextResponse {
  if (isDemoMode()) return NextResponse.json({ error: 'terminal.error.demo' }, { status: 403 });
  if (changes && !verifyCsrf(req)) return NextResponse.json({ error: 'Validation CSRF échouée.' }, { status: 403 });
  const session = getSessionFromRequest(req);
  if (session?.role !== 'admin') return NextResponse.json({ error: 'Accès non autorisé.' }, { status: 401 });
  return { username: session.username.toLowerCase() };
}

/** A failed connection, as the interface explains it. */
export function terminalFailure(error: unknown): NextResponse {
  if (error instanceof TerminalError) {
    const status = error.code === 'tooMany' ? 429 : error.code === 'notConfigured' || error.code === 'unknownMachine' ? 404 : 502;
    return NextResponse.json({ error: `terminal.error.${error.code}`, code: error.code, ...(error.fingerprint ? { fingerprint: error.fingerprint } : {}) }, { status });
  }
  console.error('[terminal]', error);
  return NextResponse.json({ error: 'terminal.error.failed', code: 'failed' }, { status: 500 });
}
