/** What a log line is about, told by its colour: the same for a container and for a machine. */
export type LogTone = 'error' | 'warn' | 'info' | '';
export interface LogLine { id: number; text: string; tone: LogTone }

const ESCAPES = /\x1b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\x07\x1b]*(?:\x07|\x1b\\)|[@-Z\\-_])/g;

/** The colour a system journal gave the line by its priority, else what its words say. */
export function toneOf(raw: string): LogTone {
  for (const [, codes] of raw.matchAll(/\x1b\[([0-9;]*)m/g)) {
    // The yellow of recent journals, then the plain ones; other shades say nothing.
    if (codes.endsWith('38;5;185')) return 'warn';
    const list = codes.includes('38;') ? [] : codes.split(';');
    if (list.includes('31') || list.includes('91')) return 'error';
    if (list.includes('33') || list.includes('93')) return 'warn';
  }
  const lower = raw.toLowerCase();
  if (lower.includes('error') || lower.includes('fatal') || lower.includes('panic')) return 'error';
  if (lower.includes('warn')) return 'warn';
  return lower.includes('info') ? 'info' : '';
}

/** Without the codes meant for a terminal. */
export const plainText = (raw: string) => raw.replace(ESCAPES, '').replace(/\r/g, '');

const KEPT = 1000;

/** Gathers a stream into lines, the latest ones only; what is not a whole line yet waits. */
export function logStream() {
  let lines: LogLine[] = [], rest = '', next = 0;
  const add = (raw: string) => ({ id: next++, text: plainText(raw), tone: toneOf(raw) });
  return {
    write(text: string) {
      const parts = (rest + text).split('\n');
      rest = parts.pop()!;
      if (parts.length) lines = [...lines, ...parts.map(add)].slice(-KEPT);
      return lines;
    },
    /** It ended: what was waiting is a line too. */
    end() {
      if (plainText(rest).trim()) lines = [...lines, add(rest)].slice(-KEPT);
      rest = '';
      return lines;
    },
    reset() { lines = []; rest = ''; return lines; },
  };
}
