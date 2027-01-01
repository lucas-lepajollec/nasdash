import { addressOf, refusal, refuseVisitor, words } from '@/lib/mcp/door';
import { agentPage } from '@/lib/mcp/agentPage';
import { readMcp } from '@/lib/mcp/store';

/** What an agent reads to connect itself: the same for all of them, and nothing private in it. */
export const dynamic = 'force-dynamic';
export function GET(request: Request) {
  const refused = refuseVisitor(request);
  if (refused) return refusal(refused);
  if (!readMcp().enabled) return words('AI access is off in this NasDash. The person turns it on in Settings → AI access.', 403);
  const address = addressOf(request);
  return address ? words(agentPage(address), 200, { 'Content-Type': 'text/markdown; charset=utf-8' }) : words('This address cannot be used.', 400);
}
