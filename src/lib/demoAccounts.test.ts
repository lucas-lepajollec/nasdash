import { expect, it } from 'vitest';
import { ACCESS_PERMISSIONS } from './accessPermissions';
import { DEMO_USERS, demoAccount, demoSignIn, SIGNED_OUT } from './demoAccounts';
import fixture from '../../demo/fixtures/pages.json';

it('signs the visitor of the demo in and out, as any of its fictional accounts', () => {
  expect(demoAccount(undefined)?.username).toBe('demo');
  expect(demoAccount(SIGNED_OUT)).toBeNull();
  expect(demoAccount('family')?.role).toBe('viewer');
  expect(demoSignIn(' Demo ', 'demo')?.role).toBe('admin');
  expect(demoSignIn('demo', 'other')).toBeNull();
  expect(demoSignIn('admin', 'demo')).toBeNull();
});

it('gives them pages and widgets that exist', () => {
  for (const { allowedTabs, allowedWidgets } of DEMO_USERS) {
    expect(allowedTabs.filter(id => !fixture.pages.some(page => page.id === id))).toEqual([]);
    expect(allowedWidgets.filter(id => !ACCESS_PERMISSIONS.some(permission => permission.id === id))).toEqual([]);
  }
});
