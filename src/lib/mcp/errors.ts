import { messages } from '@/i18n/messages';
import { InsideError } from './inside';

/** Said to the AI as it is, in English: it is a tool's answer, not NasDash's interface. */
export class ToolError extends Error {}
/** NasDash's own message keys, in English. */
export const english = (value: string) => (Object.prototype.hasOwnProperty.call(messages.en, value) ? messages.en[value].replace(/\s*\{\w+\}/g, '') : value);
/** The same in every language: a person asks for "Accueil", the page is saved as "Home". */
export const everyName = (value: string): string[] => [...new Set([value, ...Object.values(messages).map(language => language[value]).filter((name): name is string => !!name)])];
/** In the language of the dashboard, for what its administrator reads. */
export const spoken = (value: string, language: string | undefined) => { const own = messages[language as keyof typeof messages] ?? messages.en; return own[value] ?? english(value); };
export function reason(error: unknown): string {
  if (error instanceof ToolError) return error.message;
  if (error instanceof InsideError) return english(error.key);
  return 'NasDash could not do this.';
}
