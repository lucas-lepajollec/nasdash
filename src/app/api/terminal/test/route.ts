import { NextResponse } from 'next/server';
import { readJsonObject, RequestValidationError } from '@/lib/requestValidation';
import { validateDeviceSsh } from '@/lib/configEntityValidation';
import { terminalKey } from '@/lib/terminal/key';
import { connectSsh, probeAccess } from '@/lib/terminal/ssh';
import { terminalFailure, terminalUser } from '@/lib/terminal/routeAccess';
import type { DeviceSsh } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * POST /api/terminal/test { address, port?, username, hostKey?, probe? }:
 * signs in once with NasDash's key and answers with the machine's fingerprint,
 * which the machine's dialog then saves as trusted; with `probe`, also with
 * what the key may do there (`opens`: the logs alone, or everything).
 */
export async function POST(req: Request) {
  const user = terminalUser(req, true);
  if (user instanceof NextResponse) return user;
  let target: DeviceSsh, probe: boolean;
  try {
    const { probe: wanted, ...body } = await readJsonObject(req, 4096);
    probe = wanted === true;
    // The same rules as a saved machine's access.
    validateDeviceSsh(body);
    target = {
      address: String(body.address).trim(),
      username: String(body.username).trim(),
      ...(typeof body.port === 'number' ? { port: body.port } : {}),
      ...(typeof body.hostKey === 'string' && body.hostKey ? { hostKey: body.hostKey } : {}),
    };
  } catch (error) {
    const status = error instanceof RequestValidationError ? error.status : 400;
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Invalid request.' }, { status });
  }
  try {
    const { client, fingerprint } = await connectSsh(target, terminalKey().privateKey);
    const opens = probe ? await probeAccess(client) : undefined;
    client.end();
    return NextResponse.json({ ok: true, fingerprint, ...(opens ? { opens } : {}) });
  } catch (error) {
    return terminalFailure(error);
  }
}
