import { describe, expect, it } from 'vitest';
import { resolveButtonsSettings } from './buttons';

describe('resolveButtonsSettings', () => {
  it('shows everything, separately, until something is chosen', () => {
    expect(resolveButtonsSettings({ align: 'end' }, undefined)).toEqual({ style: 'separate', eye: true, bell: true, name: true });
    expect(resolveButtonsSettings({}, { style: 'plain', eye: 'no' })).toEqual({ style: 'separate', eye: true, bell: true, name: true });
  });
  it('uses the shared settings, unless the widget keeps its own', () => {
    const shared = { style: 'bar', eye: false };
    expect(resolveButtonsSettings({ style: 'menu' }, shared)).toMatchObject({ style: 'bar', eye: false });
    expect(resolveButtonsSettings({ ownSettings: true, style: 'menu', name: false }, shared)).toEqual({ style: 'menu', eye: true, bell: true, name: false });
  });
});
