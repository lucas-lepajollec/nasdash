import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin, getSessionFromRequest } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { profileLevels, readLevels, readLimits, readRules, readShows } from '@/lib/mcp/areas';
import { answerRequest, lastChange, waitingRequests } from '@/lib/mcp/requests';
import { putBack } from '@/lib/mcp/undo';
import { readUsers } from '@/lib/auth';
import { ACCESS_LIMIT, addAccess, changeAccess, readMcp, removeAccess, setMcpEnabled } from '@/lib/mcp/store';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';

/** Settings → AI access: administrators only. A key is in one answer only, the one that makes it. */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
/** The public demo is shared by its visitors: it keeps nothing of what one of them types. */
const shared = () => isDemoMode() && !!process.env.VERCEL;
const all = () => ({ ...readMcp(), requests: waitingRequests(), changedAt: lastChange(), ...(isDemoMode() ? { demo: shared() ? 'shared' : 'own' } : {}) });

export async function GET(request: NextRequest) {
  return checkAdmin(request) ?? NextResponse.json(all(), { headers });
}

/** `{ enabled }`, `{ add: { name, levels, shows, rules, limits } }`, `{ id, change: { …the same, paused } }`, `{ remove: id }`, `{ answer: request, agreed }` or `{ putBack: id }`. */
export async function PUT(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  try {
    const body = await boundedJson(request);
    if (shared()) return NextResponse.json(all(), { headers });
    if (typeof body.enabled === 'boolean') setMcpEnabled(body.enabled);
    else if (body.add && typeof body.add === 'object') {
      const { name, levels, shows, rules, limits } = body.add as Record<string, unknown>;
      if (typeof name !== 'string' || !name.trim()) throw new ServiceError('mcp.error.name', 400);
      if (readMcp().accesses.length >= ACCESS_LIMIT) throw new ServiceError('mcp.error.limit', 400);
      const by = isDemoMode() ? 'demo' : getSessionFromRequest(request)!.username;
      const { access, key } = addAccess({ name: name.trim().slice(0, 60), levels: levels === undefined ? profileLevels('look', false) : readLevels(levels), shows: readShows(shows), rules: readRules(rules), limits: readLimits(limits), by });
      return NextResponse.json({ ...all(), added: { id: access.id, key } }, { headers });
    } else if (typeof body.id === 'string' && body.change && typeof body.change === 'object') {
      const { name, levels, shows, rules, limits, paused } = body.change as Record<string, unknown>;
      if (name !== undefined && (typeof name !== 'string' || !name.trim())) throw new ServiceError('mcp.error.name', 400);
      const known = changeAccess(body.id, { ...(name === undefined ? {} : { name: String(name).trim().slice(0, 60) }), ...(levels === undefined ? {} : { levels: readLevels(levels) }), ...(shows === undefined ? {} : { shows: readShows(shows) }), ...(rules === undefined ? {} : { rules: readRules(rules) }), ...(limits === undefined ? {} : { limits: readLimits(limits) }), ...(typeof paused === 'boolean' ? { paused } : {}) });
      if (!known) throw new ServiceError('widgets.error.notFound', 404);
    } else if (typeof body.answer === 'string' && typeof body.agreed === 'boolean') { if (!await answerRequest(body.answer, body.agreed)) throw new ServiceError('mcp.error.gone', 404);
    } else if (typeof body.putBack === 'string') {
      const user = isDemoMode() ? { username: 'demo', role: 'admin' as const, passwordHash: '', sessionVersion: 0 } : readUsers().find(item => item.username === getSessionFromRequest(request)?.username);
      if (!user || !putBack(body.putBack, user)) throw new ServiceError('mcp.error.undo', 409);
    } else if (typeof body.remove === 'string') { if (!removeAccess(body.remove)) throw new ServiceError('widgets.error.notFound', 404); }
    else throw new ServiceError('widgets.error.invalidRequest', 400);
    return NextResponse.json(all(), { headers });
  } catch (error) { return serviceFailure(error); }
}
