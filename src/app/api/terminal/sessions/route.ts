import { NextResponse } from 'next/server';
import { readConfig } from '@/lib/config';
import { readJsonObject, RequestValidationError } from '@/lib/requestValidation';
import { openTerminal } from '@/lib/terminal/sessions';
import { TerminalError } from '@/lib/terminal/ssh';
import { terminalFailure, terminalUser } from '@/lib/terminal/routeAccess';

export const dynamic = 'force-dynamic';

/** POST /api/terminal/sessions { deviceId, cols, rows }: opens a shell on a machine. */
export async function POST(req: Request) {
  const user = terminalUser(req, true);
  if (user instanceof NextResponse) return user;
  let deviceId: string, cols: number, rows: number;
  try {
    const body = await readJsonObject(req, 1024);
    if (typeof body.deviceId !== 'string' || body.deviceId.length > 128) throw new RequestValidationError('deviceId is required.');
    deviceId = body.deviceId;
    cols = typeof body.cols === 'number' ? body.cols : 80;
    rows = typeof body.rows === 'number' ? body.rows : 24;
  } catch (error) {
    const status = error instanceof RequestValidationError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid request.' }, { status });
  }
  const device = readConfig().devices?.find(candidate => candidate.id === deviceId);
  try {
    if (!device) throw new TerminalError('unknownMachine');
    const id = await openTerminal(user.username, device, { cols, rows });
    return NextResponse.json({ id }, { status: 201 });
  } catch (error) {
    return terminalFailure(error);
  }
}
