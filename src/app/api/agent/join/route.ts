import { countWrong, refusal, refuseVisitor, words } from '@/lib/mcp/door';
import { handleOf } from '@/lib/mcp/commands';
import { join } from '@/lib/mcp/requests';
import { readMcp } from '@/lib/mcp/store';
import { boundedJson } from '@/lib/widgetData/services';

/**
 * An agent that was given a code comes here to be let in. It is held until an
 * administrator has looked at who it says it is; 202 means "ask again". Its key
 * is the whole answer, so that a command can write it to a file unread.
 */
export const dynamic = 'force-dynamic';
const HELD_MS = 50_000;
const line = (value: unknown) => (typeof value === 'string' ? value.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 60) : '');
export async function POST(request: Request) {
  const refused = refuseVisitor(request);
  if (refused) return refusal(refused);
  if (!readMcp().enabled) return words('AI access is off in this NasDash: Settings → AI access.', 403);
  let body: Record<string, unknown>;
  try { body = await boundedJson(request); } catch { return words('Send {"code", "name", "file", "machine"} in JSON.', 400); }
  const name = line(body.name);
  // It would be read as coming from NasDash itself.
  if (/nas\s*dash/i.test(name)) return words('Give the name of your own application, not NasDash\'s.', 400);
  if (!name || typeof body.code !== 'string') return words('Give the code, and the name of your application.', 400);
  const file = handleOf(line(body.file) || name), answer = await join(body.code.slice(0, 40), { name, machine: line(body.machine), file }, HELD_MS);
  if (!answer) { countWrong(); return words('This code is not good, or not any more: ask the person for a new one (Settings → AI access → Connect an agent).', 403); }
  if (answer.state === 'waiting') return words('The person has not answered yet.', 202);
  return words(answer.text, answer.state === 'done' ? 200 : 403);
}
