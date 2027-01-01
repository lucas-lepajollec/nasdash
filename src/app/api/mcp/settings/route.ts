import { NextRequest, NextResponse } from 'next/server';
import { checkAdmin, getSessionFromRequest } from '@/lib/auth';
import { isDemoMode } from '@/lib/demoMode';
import { profileLevels, readLevels, readLimits, readRules, readShows } from '@/lib/mcp/areas';
import { forgetNote } from '@/lib/mcp/notes';
import { answerRequest, forgetRequests, lastChange, newCode, waitingRequests } from '@/lib/mcp/requests';
import { toolContext, weightOf } from '@/lib/mcp/tools';
import { putBack } from '@/lib/mcp/undo';
import { readUsers } from '@/lib/auth';
import { ACCESS_LIMIT, addAccess, changeAccess, readMcp, removeAccess, setMcpEnabled } from '@/lib/mcp/store';
import type { User } from '@/lib/auth';
import { boundedJson, serviceFailure, ServiceError } from '@/lib/widgetData/services';

/** Settings → AI access: administrators only. A key is in one answer only, the one that makes it. */
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };
/** The public demo is shared by its visitors: it keeps nothing of what one of them types. */
const shared = () => isDemoMode() && !!process.env.VERCEL;
const DEMO: User = { username: 'demo', role: 'admin', passwordHash: '', sessionVersion: 0 };
/** About how much each access adds to a conversation, in tokens. */
const weights = (accesses: ReturnType<typeof readMcp>['accesses']) => Object.fromEntries(accesses.map(access => [access.id, weightOf(toolContext(access, DEMO))]));
const all = () => ({ ...readMcp(), weights: weights(readMcp().accesses), requests: waitingRequests(), changedAt: lastChange(), ...(isDemoMode() ? { demo: shared() ? 'shared' : 'own' } : {}) });

export async function GET(request: NextRequest) {
  return checkAdmin(request) ?? NextResponse.json(all(), { headers });
}

/** `{ enabled }`, `{ add: { name, levels, shows, rules, limits } }`, `{ id, change: { …the same, paused } }`, `{ remove: id }`, `{ answer: request, agreed, answers?, access? }`, `{ pair: true }` or `{ putBack: id }`. */
export async function PUT(request: NextRequest) {
  const denied = checkAdmin(request);
  if (denied) return denied;
  const by = isDemoMode() ? 'demo' : getSessionFromRequest(request)?.username ?? '';
  try {
    const body = await boundedJson(request);
    if (shared()) return NextResponse.json(all(), { headers });
    if (typeof body.enabled === 'boolean') { setMcpEnabled(body.enabled); if (!body.enabled) forgetRequests(); }
    else if (body.add && typeof body.add === 'object') {
      const { name, levels, shows, rules, limits } = body.add as Record<string, unknown>;
      if (typeof name !== 'string' || !name.trim()) throw new ServiceError('mcp.error.name', 400);
      if (readMcp().accesses.length >= ACCESS_LIMIT) throw new ServiceError('mcp.error.limit', 400);
      const { access, key } = addAccess({ name: name.trim().slice(0, 60), levels: levels === undefined ? profileLevels('look', false) : readLevels(levels), shows: readShows(shows), rules: readRules(rules), limits: readLimits(limits), by });
      return NextResponse.json({ ...all(), added: { id: access.id, key } }, { headers });
    } else if (typeof body.id === 'string' && body.change && typeof body.change === 'object') {
      const { name, levels, shows, rules, limits, paused } = body.change as Record<string, unknown>;
      if (name !== undefined && (typeof name !== 'string' || !name.trim())) throw new ServiceError('mcp.error.name', 400);
      const known = changeAccess(body.id, { ...(name === undefined ? {} : { name: String(name).trim().slice(0, 60) }), ...(levels === undefined ? {} : { levels: readLevels(levels) }), ...(shows === undefined ? {} : { shows: readShows(shows) }), ...(rules === undefined ? {} : { rules: readRules(rules) }), ...(limits === undefined ? {} : { limits: readLimits(limits) }), ...(typeof paused === 'boolean' ? { paused } : {}) });
      if (!known) throw new ServiceError('widgets.error.notFound', 404);
    } else if (typeof body.answer === 'string' && typeof body.agreed === 'boolean') {
      const chosen = body.access && typeof body.access === 'object' ? body.access as Record<string, unknown> : undefined;
      if (chosen && readMcp().accesses.length >= ACCESS_LIMIT) throw new ServiceError('mcp.error.limit', 400);
      const access = chosen && { ...(typeof chosen.name === 'string' && chosen.name.trim() ? { name: chosen.name.trim().slice(0, 60) } : {}), levels: readLevels(chosen.levels), shows: readShows(chosen.shows), rules: readRules(chosen.rules), limits: readLimits(chosen.limits) };
      if (!await answerRequest(body.answer, body.agreed, { answers: body.answers, access, by })) throw new ServiceError('mcp.error.gone', 404);
    } else if (body.pair === true) {
      if (!readMcp().enabled) throw new ServiceError('widgets.error.invalidRequest', 400);
      return NextResponse.json({ ...all(), pairing: newCode() }, { headers });
    } else if (typeof body.putBack === 'string') {
      const user = isDemoMode() ? DEMO : readUsers().find(item => item.username === by);
      if (!user || !putBack(body.putBack, user)) throw new ServiceError('mcp.error.undo', 409);
    } else if (typeof body.remove === 'string') { if (!removeAccess(body.remove)) throw new ServiceError('widgets.error.notFound', 404); forgetNote(body.remove); }
    else throw new ServiceError('widgets.error.invalidRequest', 400);
    return NextResponse.json(all(), { headers });
  } catch (error) { return serviceFailure(error); }
}
