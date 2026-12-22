import { describe, expect, it } from 'vitest';
import { formatLogArgument } from './logger';

describe('formatLogArgument', () => {
  it('prints an error with its cause, not {}', () => {
    const error = new Error('fetch failed', { cause: Object.assign(new Error('connect refused'), { code: 'ECONNREFUSED' }) });
    const text = formatLogArgument(error);
    expect(text).toContain('Error: fetch failed');
    expect(text).toContain('caused by Error: connect refused');
    expect(text).toContain('[ECONNREFUSED]');
    expect(formatLogArgument({ step: 'save', error: new Error('disk full') })).toContain('disk full');
  });

  it('leaves credentials and query values out of addresses', () => {
    const text = formatLogArgument(new Error('Failed to parse http://user:secret@nas:80/api?apikey=abc123&mode=queue'));
    expect(text).toContain('http://…@nas:80/api?apikey=…&mode=…');
    expect(text).not.toMatch(/secret|abc123/);
  });

  it('prints everything else as before', () => {
    expect(formatLogArgument('ready')).toBe('ready');
    expect(formatLogArgument({ a: 1 })).toBe('{\n  "a": 1\n}');
    expect(formatLogArgument(null)).toBe('null');
  });
});
