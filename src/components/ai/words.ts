import type { McpLogEntry, McpRequest } from '@/lib/mcp/areas';

type Translate = (key: string, variables?: Record<string, string | number>) => string;
/** "Stop jellyfin": what an AI wants to do, or did. */
export const deedText = (action: string, about: string | undefined, t: Translate) => t(`mcp.do.${action}`, { about: about ?? '' }).trim();
export const requestText = (request: Pick<McpRequest, 'action' | 'detail'>, t: Translate) => deedText(request.action, request.detail, t);
/** One line of the journal. */
export const logText = (entry: McpLogEntry, t: Translate) => (entry.acted ? deedText(entry.tool, entry.detail, t) : t(`mcp.tool.${entry.tool}`));
