import { describe, expect, it } from 'vitest';
import { ACCESS_PERMISSIONS } from './accessPermissions';
import { NO_ACCESS, permissionSelection, savedPermissions } from './permissions';
import { messages } from '@/i18n/messages';
import { WIDGET_CATALOG } from '@/lib/widgets/catalog';

describe('viewer permissions', () => {
  it('saves nothing ticked as no access, everything ticked as everything (later ones included)', () => {
    expect(savedPermissions([], ['a', 'b'])).toEqual([NO_ACCESS]);
    expect(savedPermissions(['b', 'a'], ['a', 'b'])).toEqual([]);
    expect(savedPermissions(['a', 'a'], ['a', 'b'])).toEqual(['a']);
    expect(permissionSelection([], ['a', 'b'])).toEqual(['a', 'b']);
    expect(permissionSelection([NO_ACCESS], ['a', 'b'])).toEqual([]);
  });
  it('lists every widget whose data a viewer needs a permission for', () => {
    const listed = new Set(ACCESS_PERMISSIONS.flatMap(permission => permission.widgets.map(widget => widget.type)));
    const missing = WIDGET_CATALOG.filter(widget => widget.access && !('adminOnly' in widget.access) && !listed.has(widget.type)).map(widget => widget.type);
    // The Docker explorer follows its page alone. Any other name here is a widget nobody can be given.
    expect(missing).toEqual(['docker-explorer']);
  });
  it('names every permission that opens several widgets, in every language', () => {
    const shared = ACCESS_PERMISSIONS.filter(permission => permission.widgets.length > 1).map(permission => `access.permission.${permission.id}`);
    for (const language of Object.keys(messages) as (keyof typeof messages)[]) {
      expect(shared.filter(key => !messages[language][key]), language).toEqual([]);
    }
  });
});
