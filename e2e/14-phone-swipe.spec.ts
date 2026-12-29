import { expect, test } from '@playwright/test';

/** On a phone, a swipe turns the page: both pages follow the finger, and nothing but their position changes. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, extraHTTPHeaders: { 'x-forwarded-for': '198.18.0.15' } });
test.beforeEach(async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE === 'true', 'Uses installed-instance fixtures.');
  expect((await page.request.post('/api/auth/login', { data: { username: 'admin', password: 'playwright-admin-password' } })).status()).toBe(200);
});

test('a swipe brings the next page in beside the finger, a short one lets go of it', async ({ page }) => {
  await page.goto('/?lang=en');
  const active = page.locator('.nd-tab-view > [data-active="true"]');
  const next = page.locator('.nd-tab-view > [data-side="1"]');
  await expect(next).toHaveCount(1);
  const id = (of: typeof active) => of.locator('.nd-page').getAttribute('data-page-id');
  const first = await id(active), second = await id(next);
  // Out of sight and out of reach, it takes no room.
  expect(await next.evaluate(element => [element.clientHeight, (element as HTMLElement).inert])).toEqual([0, true]);

  const session = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  const drag = async (from: number, to: number) => {
    await touch('touchStart', from);
    for (let step = 1; step <= 10; step++) { await touch('touchMove', from + (to - from) * step / 10); await page.waitForTimeout(16); }
  };

  await drag(320, 250);
  const shift = (of: typeof active) => of.evaluate(element => [Math.round(new DOMMatrix(getComputedStyle(element).transform).m41), getComputedStyle(element).opacity]);
  await expect.poll(async () => (await shift(active))[0]).toBeLessThan(-40);
  const [moved, opacity] = await shift(active);
  expect(opacity).toBe('1');
  expect(await shift(next)).toEqual([Number(moved) + 390 + 12, '1']);
  await page.waitForTimeout(150);
  await touch('touchEnd');
  await expect.poll(async () => (await shift(active))[0]).toBe(0);
  expect(await id(active)).toBe(first);

  await drag(340, 60);
  await touch('touchEnd');
  await expect.poll(() => id(active)).toBe(second);
  await expect(active).toHaveCSS('transform', 'none');
  await expect(page.locator('.nd-page-dot').nth(1)).toHaveAttribute('aria-current', 'page');

  // The dots turn the page the same way.
  await page.locator('.nd-page-dot').first().tap();
  await expect.poll(() => id(active)).toBe(first);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
