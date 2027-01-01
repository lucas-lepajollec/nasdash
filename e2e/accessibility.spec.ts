import { expect, test } from '@playwright/test';

test('reduced-motion preference stops decorative movement', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const reducedMotion = await page.evaluate(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  expect(reducedMotion).toBe(true);

  const motionProbe = page.locator('[data-testid="reduced-motion-probe"]');
  await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.dataset.testid = 'reduced-motion-probe';
    probe.style.animation = 'spin 10s linear 5s infinite';
    probe.style.transition = 'transform 10s linear 5s';
    probe.style.scrollBehavior = 'smooth';
    document.body.appendChild(probe);
  });

  const motionStyles = await motionProbe.evaluate(element => {
    const styles = window.getComputedStyle(element);
    return {
      animationDelay: styles.animationDelay,
      animationDuration: styles.animationDuration,
      animationIterationCount: styles.animationIterationCount,
      scrollBehavior: styles.scrollBehavior,
      transitionDelay: styles.transitionDelay,
      transitionDuration: styles.transitionDuration,
    };
  });

  expect(motionStyles.animationDelay).toBe('0s');
  expect(motionStyles.animationDuration).toBe('1e-05s');
  expect(motionStyles.animationIterationCount).toBe('1');
  expect(motionStyles.scrollBehavior).toBe('auto');
  expect(motionStyles.transitionDelay).toBe('0s');
  expect(motionStyles.transitionDuration).toBe('0s');

  // A size read right after a change is the new one: the header's buttons are measured that way.
  expect(await motionProbe.evaluate(element => {
    element.style.cssText = 'width: 100px';
    element.getBoundingClientRect();
    element.style.width = '300px';
    return element.getBoundingClientRect().width;
  })).toBe(300);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await motionProbe.evaluate(element => { element.style.cssText = 'animation: spin 10s linear 5s infinite; transition: transform 10s linear 5s; scroll-behavior: smooth'; });
  const normalMotionStyles = await motionProbe.evaluate(element => {
    const styles = window.getComputedStyle(element);
    return {
      animationDelay: styles.animationDelay,
      animationDuration: styles.animationDuration,
      animationIterationCount: styles.animationIterationCount,
      scrollBehavior: styles.scrollBehavior,
      transitionDelay: styles.transitionDelay,
      transitionDuration: styles.transitionDuration,
    };
  });

  expect(normalMotionStyles.animationDelay).toBe('5s');
  expect(normalMotionStyles.animationDuration).toBe('10s');
  expect(normalMotionStyles.animationIterationCount).toBe('infinite');
  expect(normalMotionStyles.scrollBehavior).toBe('smooth');
  expect(normalMotionStyles.transitionDelay).toBe('5s');
  expect(normalMotionStyles.transitionDuration).toBe('10s');
});

test('core dashboard and settings stay keyboard accessible', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Search dashboard' }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous month' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next month' })).toBeVisible();

  await page.goto('/login');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('playwright-admin-password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  const settingsButton = page.getByRole('button', { name: 'Global Settings' });
  await settingsButton.click();

  const dialog = page.getByRole('dialog', { name: 'NasDash Settings' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);

  const sidebar = dialog.locator('.nd-settings-sidebar');
  await sidebar.getByRole('button', { name: 'Tabs and dock', exact: true }).click();
  await expect(dialog.getByText('Dock Position', { exact: true })).toBeVisible();

  // Every connection lives on the Integrations page; its catalogue has one block per category.
  await sidebar.getByRole('button', { name: 'Integrations', exact: true }).click();
  await expect(dialog.getByRole('heading', { level: 2, name: 'Integrations' })).toBeVisible();
  await dialog.getByRole('tab', { name: /^Catalogue/ }).click();
  for (const category of ['Machine monitoring', 'Docker containers', 'Private network']) {
    await expect(dialog.getByRole('heading', { level: 3, name: category })).toBeVisible();
  }

  // Widget settings open from the Widgets hub: first what is general to a type, then the rest, which has nothing to open.
  await sidebar.getByRole('button', { name: 'Widgets', exact: true }).click();
  await expect(dialog.getByRole('heading', { level: 3 })).toHaveText([/^General options/, /^Nothing to set here/]);
  // On a page, though nothing is connected for it: listed. A widget nothing here can feed is only there for who looks for it.
  await expect(dialog.locator('.ndc-lib-row').filter({ hasText: 'Tailscale VPN' })).toHaveCount(1);
  await expect(dialog.locator('.ndc-lib-row').filter({ hasText: 'Game servers' })).toHaveCount(0);
  await dialog.getByRole('searchbox', { name: 'Search widgets' }).fill('game servers');
  await expect(dialog.locator('.ndc-lib-row').filter({ hasText: 'Game servers' })).toHaveCount(1);
  await dialog.getByRole('searchbox', { name: 'Search widgets' }).fill('');
  await expect(dialog.getByRole('button', { name: /^\W*Tailscale VPN\b/u })).toHaveCount(0);
  const widgetPages = [
    { hub: /^\W*Devices\b/u, title: 'Devices' },
    { hub: /^\W*Clock\b/u, title: 'Clock', selectName: 'Time Zone' },
    { hub: /^\W*Calendar\b/u, title: 'Calendar', fieldNames: ['iCal Calendar URL'] },
    { hub: /^\W*Weather\b/u, title: 'Weather', fieldNames: ['Search for a city'] },
  ];

  for (const widgetPage of widgetPages) {
    await sidebar.getByRole('button', { name: 'Widgets', exact: true }).click();
    await dialog.getByRole('button', { name: widgetPage.hub }).first().click();
    await expect(dialog.getByRole('heading', { level: 2, name: widgetPage.title, exact: true })).toBeVisible();
    for (const fieldName of widgetPage.fieldNames || []) {
      await expect(dialog.getByLabel(fieldName)).toBeVisible();
    }
    if (widgetPage.selectName) {
      const select = dialog.getByRole('button', { name: widgetPage.selectName });
      await select.focus();
      await page.keyboard.press('ArrowDown');
      await expect(select).toHaveAttribute('aria-expanded', 'true');
      // The list is drawn above the page (portal), outside the dialog box.
      await expect(page.getByRole('listbox', { name: widgetPage.selectName })).toBeVisible();
      await expect(page.getByRole('option', { selected: true })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(select).toHaveAttribute('aria-expanded', 'false');
      await expect(select).toBeFocused();
    }
  }

  const lastButton = dialog.locator('button:not([disabled])').last();
  await lastButton.focus();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(settingsButton).toBeFocused();
});

test('mobile menu opens without changing the React hook order', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', error => pageErrors.push(error));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const menuButton = page.getByRole('button', { name: 'Open menu' });
  await expect(menuButton).toBeVisible();
  await menuButton.click();

  const sheet = page.getByRole('dialog', { name: 'Menu' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Log in' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  expect(pageErrors).toEqual([]);
});

test('network editor dialogs keep keyboard focus without changing topology', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill('admin');
  await page.getByLabel('Password').fill('playwright-admin-password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });

  await page.evaluate(() => localStorage.setItem('nasdash-active-tab', 'networks'));
  await page.reload();
  // The network page shows its map (Calme) once loaded.
  await expect(page.locator('.ndc-map').first()).toBeVisible({ timeout: 30_000 });

  await page.getByTitle('Edit mode').filter({ visible: true }).click();
  // Editing tools live in the map itself, in edit mode.
  await page.getByRole('toolbar', { name: 'Map tools' }).getByRole('button', { name: 'Node' }).click();

  const dialog = page.getByRole('dialog', { name: 'Add a topology node' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);

  const lastButton = dialog.locator('button:not([disabled])').last();
  await lastButton.focus();
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
