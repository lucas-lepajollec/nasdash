import { describe, expect, it } from 'vitest';
import { EventTrail, problemReportFile, withoutAddresses, type ProblemCapture } from './problemReport';

describe('withoutAddresses', () => {
  it('removes addresses and keeps the message', () => {
    expect(withoutAddresses('Failed to fetch https://nas.home.arpa:8096/x?api_key=1 from 192.168.1.20:80 by me@example.com'))
      .toBe('Failed to fetch <address> from <ip> by <email>');
    expect(withoutAddresses('fd12:3456:789a:1::1 refused, then fe80::1')).toBe('<ip> refused, then <ip>');
    expect(withoutAddresses('wss://host.lan/socket closed')).toBe('<address> closed');
  });

  it('keeps the path of the app’s own scripts and the times of a message', () => {
    expect(withoutAddresses('at f (http://10.0.0.2:2504/_next/a.js:12:3)', 'http://10.0.0.2:2504')).toBe('at f (/_next/a.js:12:3)');
    expect(withoutAddresses('late since 12:30:45')).toBe('late since 12:30:45');
  });
});

describe('EventTrail', () => {
  it('keeps the last three minutes, in order, and a bounded number', () => {
    const trail = new EventTrail();
    trail.add({ at: 1_000, kind: 'click', detail: 'old' });
    trail.add({ at: 200_000, kind: 'click', detail: 'second' });
    trail.add({ at: 190_000, kind: 'long-task', detail: 'first' });
    expect(trail.recent(200_000).map(event => event.detail)).toEqual(['first', 'second']);
    for (let i = 0; i < 1_000; i++) trail.add({ at: 200_000 + i, kind: 'request', detail: 'x'.repeat(5_000) });
    expect(trail.recent(201_000)).toHaveLength(400);
    expect(trail.recent(201_000)[0].detail).toHaveLength(600);
  });
});

it('names the file by its date and adds a screenshot only when there is one', () => {
  const capture = { takenAt: '2026-12-22T10:20:30.000Z', events: [] } as unknown as ProblemCapture;
  const file = problemReportFile(capture, { note: ' a square ', afterOpening: 'gone' });
  expect(file.name).toBe('nasdash-problem-2026-12-22-10-20-30.json');
  expect(JSON.parse(file.text)).toMatchObject({ note: 'a square', afterOpening: 'gone' });
  expect(JSON.parse(file.text)).not.toHaveProperty('screenshot');
});
