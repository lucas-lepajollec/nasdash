import { describe, expect, it } from 'vitest';
import { ACCESS_PERMISSIONS } from './accessPermissions';
import { NO_ACCESS, permissionSelection, savedPermissions } from './permissions';
import { messages } from '@/i18n/messages';

describe('viewer permissions', () => {
  it('saves nothing ticked as no access, everything ticked as everything (later ones included)', () => {
    expect(savedPermissions([], ['a', 'b'])).toEqual([NO_ACCESS]);
    expect(savedPermissions(['b', 'a'], ['a', 'b'])).toEqual([]);
    expect(savedPermissions(['a', 'a'], ['a', 'b'])).toEqual(['a']);
    expect(permissionSelection([], ['a', 'b'])).toEqual(['a', 'b']);
    expect(permissionSelection([NO_ACCESS], ['a', 'b'])).toEqual([]);
  });
  it('names every permission that opens several widgets, in every language', () => {
    const shared = ACCESS_PERMISSIONS.filter(permission => permission.widgets.length > 1).map(permission => `access.permission.${permission.id}`);
    for (const language of Object.keys(messages) as (keyof typeof messages)[]) {
      expect(shared.filter(key => !messages[language][key]), language).toEqual([]);
    }
  });
});
