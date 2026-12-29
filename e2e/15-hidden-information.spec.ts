import { expect, test } from '@playwright/test';

/**
 * The eye of the header: with the information hidden, no page of the demo still shows an address, a place or a person.
 * The demo's are fictional and recognisable, which makes this the guard of every widget, present and to come: one that
 * fails here passes what it shows through `useHidden` (src/hooks/useHidden.tsx).
 */
test.use({ viewport: { width: 1440, height: 1400 } });
test('nothing private is readable once the information is hidden @demo', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Reads the fictional addresses of the demo.');
  test.setTimeout(180_000);
  await page.addInitScript(() => { sessionStorage.setItem('lh-demo-intro-seen', '1'); localStorage.setItem('nd-hide-info', '1'); });
  await page.goto('/?lang=en');
  const { pages } = await (await page.request.get('/api/pages')).json() as { pages: { id: string }[] };
  const found: string[] = [];
  for (const { id } of pages) {
    await page.evaluate(id => localStorage.setItem('nasdash-active-tab', id), id);
    await page.reload();
    const shown = page.locator('.nd-tab-view > [data-active="true"]');
    await expect(shown.locator('.nd-page-widget').first()).toBeVisible();
    // The choice is kept over a reload.
    await expect(shown.locator('[data-tour="privacy"]').first()).toHaveAttribute('aria-pressed', 'true');
    await expect(shown.locator('.ndw-skeleton')).toHaveCount(0, { timeout: 20_000 }).catch(() => {});
    found.push(...await shown.evaluate((root, id) => {
      const PRIVATE = /(?:[a-z0-9-]+\.)+(?:invalid|example|lan|local|arpa)\b(?::\d+)?|\b(?:192\.0\.2|198\.51\.100|203\.0\.113|100\.\d+\.\d+)\.\d{1,3}\b|\bfd7a:[0-9a-f:]+|\b(?:Paris|Amsterdam|Alex|Robin)\b/g;
      const seen = new Set<string>();
      for (const element of root.querySelectorAll<HTMLElement>('*')) {
        if (!element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') continue;
        const widget = element.closest<HTMLElement>('[data-widget-type]')?.dataset.widgetType ?? 'page';
        const texts = [...Array.from(element.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent), element.title, element.getAttribute('aria-label')];
        for (const text of texts) for (const match of text?.match(PRIVATE) ?? []) seen.add(`${id} / ${widget}: ${match}`);
      }
      return [...seen];
    }, id));
  }
  expect(found, 'still readable with the information hidden').toEqual([]);
});
