import type { DashboardConfig } from '@/lib/types';
import { MCP_SIGHTS, sees, type McpActionId, type McpChange } from './areas';
import type { ToolContext } from './context';
import { ask } from './inside';
import { say } from './pages';
import { remember } from './undo';

/** One part of NasDash's settings, as an AI reads and changes it (`setup.ts` holds them all). */
export type Settings = DashboardConfig['settings'];
export type Values = Record<string, unknown>;
export interface Planned { /** More than its own action, when it goes further. */ also?: readonly McpActionId[]; changes: McpChange[]; touches?: readonly string[]; run: () => Promise<{ result: unknown; undo?: string }> }
export interface Part {
  action: McpActionId;
  /** What one must be allowed to see to read it (`MCP_SIGHTS`). */
  sight: string;
  /** In the list of parts, for the AI. */
  about: string;
  how: Readonly<Record<string, unknown>> | ((context: ToolContext) => Record<string, unknown>);
  now(context: ToolContext): unknown;
  plan(context: ToolContext, values: Values): Planned | Promise<Planned>;
}

/** "Card opacity: 80 %", in the language of the dashboard. */
export const line = (context: ToolContext, label: string, value: string | number): McpChange => ({ sign: '+', text: say(context, 'mcp.change.value').replace('{name}', () => say(context, label)).replace('{value}', () => String(value)) });

/** Saves settings as the settings window does, and keeps what they replace. */
export async function saveSettings(context: ToolContext, after: Partial<Settings>) {
  const { PUT } = await import('@/app/api/config/route'), { settings } = (await import('@/lib/config')).readConfig();
  const before = Object.fromEntries(Object.keys(after).map(key => [key, settings[key as keyof Settings] ?? null]));
  await ask(context.user, PUT, '/api/config', { method: 'PUT', body: { type: 'settings', ...after } });
  return remember({ kind: 'settings', settings: before });
}

/** What an access does not see is not named to it either, not even to say what was mistyped. */
export const maySee = ({ access }: ToolContext, id: string) => { const sight = MCP_SIGHTS.find(item => item.id === id); return !!sight && sees(access, sight); };
export const isIcon = (value: unknown): value is string => typeof value === 'string' && /^lucide:[A-Za-z0-9]{1,40}$/.test(value);
/** `{ add: […], remove: […] }`, the shape of every list. */
export function listsOf(values: Values) {
  const add = (values.add ?? []) as Values[], remove = (values.remove ?? []) as string[];
  const good = Array.isArray(add) && Array.isArray(remove) && add.every(item => item && typeof item === 'object' && !Array.isArray(item)) && remove.every(item => typeof item === 'string') && add.length + remove.length > 0;
  return { add, remove, strange: !good || Object.keys(values).some(name => name !== 'add' && name !== 'remove') };
}
