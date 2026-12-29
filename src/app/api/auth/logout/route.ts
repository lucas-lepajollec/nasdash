import { NextRequest, NextResponse } from 'next/server';
import { isSecureRequest } from '@/lib/auth';
import { demoAccountCookie, SIGNED_OUT } from '@/lib/demoAccounts';
import { isDemoMode } from '@/lib/demoMode';

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ success: true });
  if (isDemoMode()) response.cookies.set(demoAccountCookie(SIGNED_OUT, isSecureRequest(req)));

  // Supprimer le cookie de session
  response.cookies.set({
    name: 'nasdash_session',
    value: '',
    httpOnly: true,
    secure: isSecureRequest(req),
    path: '/',
    maxAge: 0, // Expirer immédiatement
    sameSite: 'lax'
  });

  return response;
}
