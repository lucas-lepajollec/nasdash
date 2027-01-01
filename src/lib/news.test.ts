import { describe, expect, it } from 'vitest';
import { messages, UI_LANGUAGES } from '@/i18n/messages';
import { calmeSettingsSections } from '@/components/modals/settings/CalmeSettingsSidebar';
import { COMING, isNewer, NEWS, newsSince } from './news';

describe('what a new version brings', () => {
  it('is said once, and only for a version one has', () => {
    const [latest] = NEWS, [major, minor] = latest.version.split('.').map(Number), before = `${major}.${minor - 1}.9`, patch = `${major}.${minor}.4`;
    expect(newsSince(before, latest.version)).toBe(latest);
    // An installation from before there was any news, or that skipped a version.
    expect(newsSince(undefined, patch)).toBe(latest);
    expect(newsSince(latest.version, patch)).toBeUndefined();
    expect(newsSince(undefined, before)).toBeUndefined();
    expect([isNewer('0.10.0', '0.9.9'), isNewer('1.0.0', '1.0.0'), isNewer('0.6.0', '0.6.1')]).toEqual([true, false, false]);
  });
  it('is short, in every language, and leads to pages that exist', () => {
    const pages = calmeSettingsSections(key => key).map(section => section.id);
    for (const { items } of NEWS) {
      expect(items.length).toBeLessThanOrEqual(5);
      for (const { id, settings } of items) {
        if (settings) expect(pages, id).toContain(settings);
        for (const { id: language } of UI_LANGUAGES) {
          expect(messages[language][`news.${id}.title`]?.length, `${language} ${id}`).toBeLessThan(60);
          expect(messages[language][`news.${id}.text`]?.length, `${language} ${id}`).toBeLessThan(170);
        }
      }
    }
    for (const id of COMING) expect(messages.en[`news.next.${id}`], id).toBeTruthy();
  });
  it('comes in order, the newest first', () => {
    for (let at = 1; at < NEWS.length; at += 1) expect(isNewer(NEWS[at - 1].version, NEWS[at].version)).toBe(true);
  });
});
