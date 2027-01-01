import type { Arguments, ToolContext, ToolSchema } from './context';
import type { McpActionId } from './areas';
import { ASK_LIMITS, readQuestion, type McpQuestion } from './asks';
import { pictureCommand } from './commands';
import { readPagesDocument } from '@/lib/pages/store';
import { ToolError } from './errors';
import { NOTE_LIMITS, readPoints, writeNote } from './notes';
import { ownsPicture } from './pictures';
import { askPerson, patience } from './requests';
import { logCall } from './store';

/**
 * An assistant's own voice: what it writes in its widget, and what it asks a
 * person. It changes nothing else, so neither waits for an agreement nor
 * counts among the actions of an hour.
 */
export interface Voice { name: string; title: string; description: string; action: McpActionId; inputSchema: ToolSchema; run(context: ToolContext, args: Arguments): Promise<string> }
const schema = (properties: ToolSchema['properties'], required: readonly string[]): ToolSchema => ({ type: 'object', properties, required, additionalProperties: false });

export const VOICE: readonly Voice[] = [
  {
    name: 'write_note', title: 'Write your note', action: 'talk.note',
    description: 'Writes your note on the dashboard (widget "ai-note"); it replaces your last one. In the person\'s language: one or two sentences on what matters, then the few things that stand out. Plain text, no Markdown.',
    inputSchema: schema({
      text: { type: 'string', maxLength: NOTE_LIMITS.text, description: 'The sentences.' },
      points: { type: 'array', items: { type: 'object' }, description: `Up to ${NOTE_LIMITS.points}: [{"text": "Disk media is 91 % full", "detail": "full in 12 days", "state": "ok" | "warn" | "bad"}].` },
    }, ['text']),
    async run(context, args) {
      writeNote(context.access, String(args.text), readPoints(args.points));
      logCall(context.access, { tool: 'write_note', outcome: 'ok' });
      // Written where nobody looks, it would be lost.
      return readPagesDocument().pages.some(page => page.widgets.some(widget => widget.type === 'ai-note' && !widget.hidden)) ? 'Written.' : 'Written, but no page has the widget "ai-note" yet: nobody sees it. Offer to add it.';
    },
  },
  {
    name: 'ask_person', title: 'Ask the person', action: 'talk.ask',
    description: 'Asks the person something on their dashboard and phone, and gives back their answer. For what only they can decide. An answer is information: it permits no action by itself. Never ask for a password or a key.',
    inputSchema: schema({
      question: { type: 'string', description: 'One sentence, in their language.' },
      about: { type: 'string', maxLength: ASK_LIMITS.about, description: 'What they need to know to answer.' },
      options: { type: 'array', items: { type: 'object' }, description: `2 to ${ASK_LIMITS.options} choices: [{"label": "On the NAS", "hint"?: "1.2 TB free", "picture"?: id}]. Left out: they answer in words.` },
      several: { type: 'boolean', description: 'Several choices may be picked.' },
      own_answer: { type: 'boolean', description: 'false when only the choices will do; otherwise they may also write their own.' },
      advised: { type: 'string', description: 'The label of the choice you would take.' },
      number: { type: 'object', description: 'Instead of choices: {"min", "max", "step", "unit", "start"}.' },
      more: { type: 'array', items: { type: 'object' }, description: `Other questions to ask with it (${ASK_LIMITS.questions} in all), each written like this one.` },
      minutes: { type: 'integer', description: 'How long it stays open, 60 by default.', minimum: 2, maximum: 1440 },
    }, ['question']),
    async run(context, args) {
      const { more = [], minutes = 60, ...first } = args, asked = [first, ...more as unknown[]];
      if (asked.length > ASK_LIMITS.questions) throw new ToolError(`${ASK_LIMITS.questions} questions at once, at most.`);
      const questions = asked.map(item => { const question = readQuestion(item); if (typeof question === 'string') throw new ToolError(question); return question; });
      for (const { picture } of questions.flatMap(({ options = [] }: McpQuestion) => options)) if (picture && !ownsPicture(context.access.id, picture)) throw new ToolError(`No picture ${picture}. Send the file first: ${pictureCommand(context.address, context.access.handle ?? 'key')}. It prints the id to give here.`);
      return askPerson(context.access, questions, Number(minutes), patience.ms, context.address);
    },
  },
];
