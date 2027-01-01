import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin } from '@/lib/auth';
import { lastChange, waitingRequests } from '@/lib/mcp/requests';
import { readMcp } from '@/lib/mcp/store';

/** What an open dashboard asks every few seconds: does an AI wait for an answer, has one changed something. */
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest) {
  return checkAdmin(request) ?? NextResponse.json({ enabled: readMcp().enabled, requests: waitingRequests(), changedAt: lastChange() }, { headers: { 'Cache-Control': 'private, no-store' } });
}
