/**
 * What an assistant may ask a person, and how it is answered (browser-safe).
 * One shape for every format: a choice, several choices, a number, words of
 * one's own, or a few of these in a row. What is not understood is refused to
 * the assistant, in words; a person is never shown half a question.
 */
export interface McpOption { label: string; hint?: string; /** A picture sent beforehand (`pictures.ts`). */ picture?: string }
export interface McpQuestion {
  ask: string;
  about?: string;
  options?: McpOption[];
  /** Several options may be picked. */
  several?: boolean;
  /** Words of one's own are welcome: instead of an option, or beside them. */
  own: boolean;
  /** The option the assistant would take. */
  advised?: string;
  number?: { min: number; max: number; step: number; unit?: string; start: number };
}
/** One per question, in their order. Empty: the person passed. */
export interface McpAnswer { picked?: string[]; own?: string; number?: number }

export const ASK_LIMITS = { questions: 6, options: 12, ask: 300, about: 600, label: 120, hint: 160, own: 2000 } as const;

/** Words an assistant wrote, for a person: no hidden sign that would turn them around or hide a part. */
export const plainWords = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[^\P{C}\n]/gu, '').trim().slice(0, most) : '');
const text = plainWords;
const object = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {});
const finite = (value: unknown, otherwise: number) => (typeof value === 'number' && Number.isFinite(value) ? value : otherwise);

/** A question out of what an assistant wrote, or what is wrong with it. */
export function readQuestion(value: unknown): McpQuestion | string {
  const raw = object(value), ask = text(raw.question, ASK_LIMITS.ask);
  if (!ask) return 'Every question needs "question": one sentence.';
  const about = text(raw.about, ASK_LIMITS.about), base = { ask, ...(about ? { about } : {}) };
  if (raw.number !== undefined) {
    const { min, max, step, unit, start } = object(raw.number), low = finite(min, 0), high = finite(max, 100), by = finite(step, 1);
    if (high <= low || by <= 0) return '"number" needs a min below its max, and a step above 0.';
    return { ...base, own: false, number: { min: low, max: high, step: by, start: Math.min(high, Math.max(low, finite(start, low))), ...(text(unit, 20) ? { unit: text(unit, 20) } : {}) } };
  }
  if (raw.options === undefined) return { ...base, own: true };
  if (!Array.isArray(raw.options)) return '"options" is a list: ["One", "Two"], or [{"label": "One", "hint": "why"}].';
  const options = raw.options.map((item): McpOption => {
    const { label, hint, picture } = typeof item === 'string' ? { label: item } as Record<string, unknown> : object(item);
    return { label: text(label, ASK_LIMITS.label), ...(text(hint, ASK_LIMITS.hint) ? { hint: text(hint, ASK_LIMITS.hint) } : {}), ...(text(picture, 40) ? { picture: text(picture, 40) } : {}) };
  });
  if (options.length < 2 || options.length > ASK_LIMITS.options) return `Give 2 to ${ASK_LIMITS.options} options, or none for an answer in words.`;
  if (options.some(option => !option.label)) return 'Every option needs a label.';
  if (new Set(options.map(option => option.label.toLowerCase())).size < options.length) return 'Two options have the same label.';
  const advised = options.find(option => option.label.toLowerCase() === text(raw.advised, ASK_LIMITS.label).toLowerCase())?.label;
  return { ...base, options, own: raw.own_answer !== false, ...(raw.several === true ? { several: true } : {}), ...(advised ? { advised } : {}) };
}

/** What a person sent, kept to what each question allows. Nothing when it answers none of them as they were asked. */
export function readAnswers(questions: readonly McpQuestion[], value: unknown): McpAnswer[] | null {
  if (!Array.isArray(value)) return null;
  return questions.map((question, index) => {
    const raw = object(value[index]), own = question.own || question.options ? text(raw.own, ASK_LIMITS.own) : '';
    if (question.number) { const { min, max } = question.number; return typeof raw.number === 'number' && raw.number >= min && raw.number <= max ? { number: raw.number } : {}; }
    const wanted = Array.isArray(raw.picked) ? raw.picked : [], picked = (question.options ?? []).filter(option => wanted.includes(option.label)).map(option => option.label).slice(0, question.several ? undefined : 1);
    return { ...(picked.length ? { picked } : {}), ...(own ? { own } : {}) };
  });
}
export const isAnswered = (answer: McpAnswer | undefined) => !!answer && (!!answer.picked?.length || !!answer.own || answer.number !== undefined);

/** For the assistant: short, and nothing to guess. */
export function tellAnswers(questions: readonly McpQuestion[], answers: readonly McpAnswer[]): string {
  return JSON.stringify(questions.map((question, index) => {
    const { picked, own, number } = answers[index] ?? {};
    const answer = number ?? (picked ? (question.several ? picked : picked[0]) : own ?? null);
    return { question: question.ask, answer, ...(picked && own ? { note: own } : {}), ...(answer === null ? { passed: true } : {}) };
  }));
}
