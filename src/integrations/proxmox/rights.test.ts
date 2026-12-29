import { expect, it } from 'vitest';
import { isProtected, levelOf, reaches, withProtection } from './rights';

it('looks only, unless told otherwise', () => {
  expect([undefined, {}, { access: '' }, { access: 'everything' }].map(levelOf)).toEqual(['read', 'read', 'read', 'read']);
  expect(reaches({ access: 'save' }, 'power')).toBe(true);
  expect(reaches({ access: 'save' }, 'restore')).toBe(false);
});

it('protects each machine by itself', () => {
  const settings = { protected: withProtection({ protected: withProtection(undefined, 'lxc.101', true) }, 'qemu.10', true) };
  expect(settings.protected).toBe('lxc.101,qemu.10');
  expect([isProtected(settings, 'lxc.101'), isProtected(settings, 'lxc.10')]).toEqual([true, false]);
  expect(withProtection(settings, 'lxc.101', false)).toBe('qemu.10');
});
