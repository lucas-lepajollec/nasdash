import { describe, expect, it } from 'vitest';
import { UI_LANGUAGES, messages } from '@/i18n/messages';
import { calmeSettingsSections } from '@/components/modals/settings/CalmeSettingsSidebar';
import { WIDGET_GROUP_ORDER } from '@/lib/widgets/catalog';
import { TOUR_STEPS } from './ProductTour';

/** The tour opens real screens: one that is renamed or removed must not leave a step in front of nothing. */
describe('the guided tour', () => {
  it('opens settings and families that exist', () => {
    const settings = calmeSettingsSections(key => key).map(section => section.id);
    for (const { id, place } of TOUR_STEPS) {
      if (place?.settings) expect(settings, id).toContain(place.settings);
      if (place?.library && place.library !== 'all') expect(WIDGET_GROUP_ORDER, id).toContain(place.library);
      // The library belongs to edit mode.
      if (place?.library) expect(place.edit, id).toBe(true);
    }
  });

  it('says something short at every step, in every language', () => {
    for (const { id: language } of UI_LANGUAGES) for (const { id } of TOUR_STEPS) {
      expect(messages[language][`tour.${id}.title`], `${language} ${id}`).toBeTruthy();
      expect(messages[language][`tour.${id}.text`]?.length, `${language} ${id}`).toBeLessThan(230);
    }
  });
});
