import { describe, expect, it } from 'vitest';
import { messages } from '@/i18n/messages';
import { findOptions, type CalmeSettingsSection } from './CalmeSettingsSidebar';

const french = (key: string) => messages.fr[key] ?? key;
const sections: CalmeSettingsSection[] = [
  { id: 'widget-services', group: 'Tableau de bord', label: 'Services' },
  { id: 'apparence', group: 'Personnel', label: 'Apparence' },
];

describe('settings search', () => {
  it('finds an option inside a section, not only the section', () => {
    const found = findOptions('ping', sections, french);
    expect(found.some(option => option.tab === 'widget-services' && option.label === french('settings.services.underName'))).toBe(true);
  });
  it('still finds an option when a word of the query is not in it', () => {
    expect(findOptions('détails du ping', sections, french).length).toBeGreaterThan(0);
  });
  it('ignores sections the viewer does not have', () => {
    expect(findOptions('ping', [sections[1]], french).every(option => option.tab === 'apparence')).toBe(true);
  });
});
