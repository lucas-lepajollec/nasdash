import type { McpLogEntry, McpRequest } from '@/lib/mcp/areas';

/** An assistant's sentence, without a question mark left alone on a line. */
export const tidy = (text: string) => text.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
type Translate = (key: string, variables?: Record<string, string | number>) => string;
/** "Stop jellyfin": what an AI wants to do, or did. Names of pages and widgets are said in the reader's language. */
export const deedText = (action: string, about: string | undefined, t: Translate) => t(`mcp.do.${action}`, { about: (about ?? '').split(' · ').map(part => t(part)).join(' · ') }).trim();
/** What waits, in one line. An action is told by NasDash, a question in the assistant's own words. */
export const requestText = (request: McpRequest, t: Translate) => (request.kind === 'deed' ? deedText(request.action!, request.detail, t) : request.kind === 'join' ? t('mcp.join.title', { name: request.name }) : tidy(request.questions?.[0].ask ?? ''));
/** One line of the journal. */
export const logText = (entry: McpLogEntry, t: Translate) => (entry.acted ? deedText(entry.tool, entry.detail, t) : t(`mcp.tool.${entry.tool}`));
