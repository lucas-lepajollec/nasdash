import { NextResponse } from 'next/server';
import { readJsonObject, RequestValidationError } from '@/lib/requestValidation';
import { closeTerminal, resizeTerminal, writeTerminal } from '@/lib/terminal/sessions';
import { terminalUser } from '@/lib/terminal/routeAccess';

export const dynamic = 'force-dynamic';

const gone = () => NextResponse.json({ error: 'terminal.error.closed', code: 'closed' }, { status: 404 });

/** POST /api/terminal/sessions/<id> { input?, cols?, rows? }: keystrokes and the window size. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = terminalUser(req, true);
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = await readJsonObject(req, 128 * 1024);
  } catch (error) {
    const status = error instanceof RequestValidationError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid request.' }, { status });
  }
  if (typeof body.cols === 'number' && typeof body.rows === 'number' && !resizeTerminal(id, user.username, body.cols, body.rows)) return gone();
  if (typeof body.input === 'string' && body.input && !writeTerminal(id, user.username, body.input)) return gone();
  return new NextResponse(null, { status: 204 });
}

/** DELETE /api/terminal/sessions/<id>: ends the shell. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = terminalUser(req, true);
  if (user instanceof NextResponse) return user;
  const { id } = await params;
  closeTerminal(id, user.username);
  return new NextResponse(null, { status: 204 });
}
