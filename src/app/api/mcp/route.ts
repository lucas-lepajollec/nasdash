import { NextResponse } from 'next/server';
import { addressOf, enter, PRIVATE } from '@/lib/mcp/door';
import { inVisit } from '@/lib/mcp/inside';
import { answer } from '@/lib/mcp/protocol';
import { boundedJson, ServiceError } from '@/lib/widgetData/services';

/**
 * Where an AI connects by MCP (Settings → AI access, docs/MCP.md). Closed until
 * an administrator opens it, and then only to the keys they made.
 */
export const dynamic = 'force-dynamic';
const problem = (status: number, message: string, more: Record<string, string> = {}) => NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32000, message } }, { status, headers: { ...PRIVATE, ...more } });

export async function POST(request: Request) {
  const entry = enter(request);
  if ('refused' in entry) return problem(entry.refused.status, entry.refused.message, entry.refused.headers);
  let message: unknown;
  try { message = await boundedJson(request); } catch (error) { return problem(error instanceof ServiceError ? error.status : 400, 'The request is not JSON, or is too long.'); }
  const { status, body } = await inVisit(() => answer(message, request.headers, { ...entry.who, address: addressOf(request) }));
  return body === undefined ? new NextResponse(null, { status, headers: PRIVATE }) : NextResponse.json(body, { status, headers: PRIVATE });
}
const onlyPost = () => problem(405, 'Requests are sent here with POST.', { Allow: 'POST' });
export const GET = onlyPost;
export const DELETE = onlyPost;
