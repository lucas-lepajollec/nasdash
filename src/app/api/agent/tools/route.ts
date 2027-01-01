import { enter, refusal, words } from '@/lib/mcp/door';
import { inVisit } from '@/lib/mcp/inside';
import { toolContext, toolsFor } from '@/lib/mcp/tools';

/** What this access may use, a line each; with `?name=`, how one is called. */
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const entry = enter(request);
  if ('refused' in entry) return refusal(entry.refused);
  const name = new URL(request.url).searchParams.get('name');
  return inVisit(async () => {
    const tools = toolsFor(toolContext(entry.who.access, entry.who.user)), tool = name === null ? undefined : tools.find(item => item.name === name);
    if (name !== null) return tool ? words(`${tool.name}: ${tool.description}\n${JSON.stringify(tool.inputSchema)}`) : words('This access has no such tool.', 404);
    return words(tools.map(item => `${item.name}: ${item.name === 'read_service' ? 'Reads one thing from a connected service.' : item.description.split(/(?<=\.)\s/)[0]}`).join('\n'));
  });
}
