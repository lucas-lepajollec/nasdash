import { addressOf, enter, refusal, words } from '@/lib/mcp/door';
import { inVisit } from '@/lib/mcp/inside';
import { runTool } from '@/lib/mcp/protocol';
import { TOOL_NAMES } from '@/lib/mcp/tools';
import { boundedJson } from '@/lib/widgetData/services';

/** The same tools as by MCP, for an agent that only has a command line: the arguments in JSON, the answer as text. */
export const dynamic = 'force-dynamic';
export async function POST(request: Request, { params }: { params: Promise<{ tool: string }> }) {
  const entry = enter(request);
  if ('refused' in entry) return refusal(entry.refused);
  const { tool } = await params;
  if (!TOOL_NAMES.includes(tool)) return words(`Unknown tool: ${tool.slice(0, 80)}. GET /api/agent/tools lists those this access has.`, 404);
  let args: unknown = {};
  if (request.body) try { args = await boundedJson(request); } catch { return words('The arguments must be one JSON object.', 400); }
  const { text, failed } = await inVisit(() => runTool(tool, args, { ...entry.who, address: addressOf(request) }));
  return words(text, failed ? 422 : 200);
}
