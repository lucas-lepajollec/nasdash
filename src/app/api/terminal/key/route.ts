import { NextResponse } from 'next/server';
import { terminalKey } from '@/lib/terminal/key';
import { terminalUser } from '@/lib/terminal/routeAccess';

export const dynamic = 'force-dynamic';

/** GET /api/terminal/key: the line a machine adds to `authorized_keys` to let NasDash in. */
export function GET(req: Request) {
  const user = terminalUser(req, false);
  if (user instanceof NextResponse) return user;
  return NextResponse.json({ publicKey: terminalKey().publicKey });
}
