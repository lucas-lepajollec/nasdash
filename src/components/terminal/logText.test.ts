import { expect, it } from 'vitest';
import { logStream, plainText, toneOf } from './logText';

it('tells what a line is about by the journal’s colour, else by its words', () => {
  expect(['\x1b[0;1;31mdisk slow\x1b[0m', '\x1b[0;1;38;5;185mlate\x1b[0m', '\x1b[33mlate\x1b[0m', '\x1b[0;38;5;31mquiet\x1b[0m', 'WARN low', 'Fatal: no', 'INFO ready', 'GET /'].map(toneOf)).toEqual(['error', 'warn', 'warn', '', 'warn', 'error', 'info', '']);
  expect(plainText('\x1b[1;31mdisk\x1b[0m \x1b]8;;http://x\x07link\x1b]8;;\x07\r')).toBe('disk link');
});

it('gathers a stream into whole lines, and keeps the latest', () => {
  const stream = logStream();
  expect(stream.write('one\r\ntw').map(line => line.text)).toEqual(['one']);
  expect(stream.write('o\r\nthr').map(line => line.text)).toEqual(['one', 'two']);
  expect(stream.end().map(line => line.text)).toEqual(['one', 'two', 'thr']);
  expect(stream.reset()).toEqual([]);
  const many = stream.write(Array.from({ length: 1500 }, (_, index) => `${index}\n`).join(''));
  expect([many.length, many.at(-1)!.text]).toEqual([1000, '1499']);
});
