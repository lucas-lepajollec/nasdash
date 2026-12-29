import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

/** Themes made by the user, a widget's own look, and notifications: as an administrator uses them, then what a viewer gets. */
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '198.18.0.13' } });
test.beforeEach(async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE === 'true', 'Uses installed-instance fixtures.');
  expect((await page.request.post('/api/auth/login', { data: { username: 'admin', password: 'playwright-admin-password' } })).status()).toBe(200);
});

test('a theme is made, kept over a reload, shown before signing in, and deleted', async ({ page, browser }) => {
  await page.goto('/?lang=en');
  const open = async () => { await page.getByRole('button', { name: 'Global Settings' }).click(); const settings = page.getByRole('dialog', { name: 'NasDash Settings' }); await settings.locator('.nd-settings-sidebar').getByRole('button', { name: 'Appearance', exact: true }).click(); return settings; };
  let settings = await open();
  const editor = page.locator('.ndc-theme-editor');
  await settings.getByRole('button', { name: 'Create a theme' }).click();
  await editor.getByLabel('Name', { exact: true }).fill('Plum');
  await editor.getByRole('radio', { name: 'One colour' }).click();
  await editor.locator('.ndc-theme-color .nd-input').first().fill('#7a4fd6');
  // The page wears it at once; leaving puts the saved theme back.
  const accent = () => page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--nd-accent').trim());
  const before = '#5fd3e6';
  await expect.poll(accent).not.toBe(before);
  // The dashboard is the preview: nothing covers it, and it can be used.
  await expect(page.locator('.nd-modal-overlay')).toHaveCount(0);
  await editor.locator('.ndc-theme-editor-foot').getByRole('button', { name: 'Cancel' }).click();
  await expect.poll(accent).toBe(before);

  await settings.getByRole('button', { name: 'Create a theme' }).click();
  await editor.getByLabel('Name', { exact: true }).fill('Plum');
  await editor.getByRole('radio', { name: 'One colour' }).click();
  await editor.locator('.ndc-theme-color .nd-input').first().fill('#7a4fd6');
  await editor.getByRole('radio', { name: 'Light', exact: true }).click();
  // What is seen is what is kept: the class is light before saving too.
  await expect(page.locator('body')).toHaveClass(/(^|\s)light(\s|$)/);
  await editor.locator('.ndc-theme-editor-foot').getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByRole('radio', { name: 'Plum' })).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.locator('body')).toHaveClass(/theme-custom-/);
  await expect(page.locator('body')).toHaveClass(/(^|\s)light(\s|$)/);
  await expect.poll(accent).toBe('#7a4fd6');

  const visitor = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '198.18.0.14' } });
  const login = await visitor.newPage();
  await login.goto('/login?lang=en');
  await expect(login.locator('body')).toHaveClass(/theme-custom-/);
  await visitor.close();

  settings = await open();
  await settings.getByRole('button', { name: 'Edit Plum' }).click();
  await editor.locator('.ndc-theme-editor-foot').getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Delete “Plum”?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('body')).not.toHaveClass(/theme-custom-/);
  await page.request.put('/api/config', { data: { type: 'settings', theme: 'nasdash', mode: 'dark' } });
});

test('the buttons of every page follow one style, and their menu still leads everywhere', async ({ page }) => {
  await page.goto('/?lang=en');
  const buttons = page.locator('.nd-tab-view > [data-active="true"] [data-widget-type="page-actions"]');
  await buttons.getByRole('button', { name: 'Edit mode' }).click();
  await buttons.hover();
  await page.getByRole('button', { name: 'Buttons settings' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Buttons settings' });
  await dialog.getByRole('radio', { name: 'Grouped' }).click();
  await dialog.getByRole('switch', { name: 'Hide information button' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(buttons.getByRole('button', { name: 'Hide information' })).toHaveCount(0);
  await expect(buttons.locator('.nd-hw-actions-row--bar')).toHaveCSS('height', '36px');
  // The width asked for is the same with the name shown or hidden: one deciding the other flickered without end.
  const [shown, hidden] = await buttons.locator('.nd-hw-actions-row').evaluate(row => [false, true].map(short => {
    row.querySelector('.nd-hw-user-name')!.parentElement!.classList.toggle('is-short', short);
    row.classList.add('is-measuring');
    const { width } = row.getBoundingClientRect();
    row.classList.remove('is-measuring');
    return width;
  }));
  expect(hidden).toBe(shown);

  await buttons.hover();
  await page.getByRole('button', { name: 'Buttons settings' }).first().click();
  await dialog.getByRole('radio', { name: 'Account menu' }).click();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await page.locator('.nd-page-editor-bar').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.nd-page-editor-bar')).toHaveCount(0);
  await page.reload();
  await buttons.getByRole('button', { name: /^Menu/ }).click();
  await expect(page.getByRole('menuitem')).toHaveText(['Edit mode', 'Global Settings', 'Log out']);
  await page.getByRole('menuitem', { name: 'Global Settings' }).click();
  await expect(page.getByRole('dialog', { name: 'NasDash Settings' })).toBeVisible();
  await page.request.put('/api/config', { data: { type: 'settings', pageButtons: { style: 'separate', eye: true, bell: true, name: true } } });
});

test('widgets chosen on the page get their own look, undone and saved like the rest', async ({ page }) => {
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Edit mode' }).first().click();
  await page.getByRole('button', { name: 'Widget appearance' }).click();
  const panel = page.getByRole('dialog', { name: 'Widget appearance' }), picks = page.locator('.nd-look-pick:visible');
  await picks.nth(0).click(); await picks.nth(1).click();
  await expect(panel).toContainText('2 widgets chosen');
  await panel.getByRole('radio', { name: 'Glass' }).click();
  await panel.getByRole('radio', { name: '#ef7c8e' }).click();
  const dressed = page.locator('.nd-page-widget[data-look]:visible');
  await expect(dressed).toHaveCount(2);
  await page.getByRole('button', { name: 'Undo' }).click(); await page.getByRole('button', { name: 'Undo' }).click();
  await expect(dressed).toHaveCount(0);
  await page.getByRole('button', { name: 'Redo' }).click();
  // Those that differ are framed; one goes back to the general look from its corner, undone like the rest.
  await expect(page.locator('.nd-look-pick.is-own:visible')).toHaveCount(2);
  await page.locator('.nd-look-reset:visible').getByRole('button').first().click();
  await expect(dressed).toHaveCount(1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(dressed).toHaveCount(2);
  // Nothing chosen: the panel lists them.
  await panel.getByRole('button', { name: 'None', exact: true }).click();
  await expect(panel.locator('.nd-look-own li')).toHaveCount(2);
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(picks).toHaveCount(0);
  await page.locator('.nd-page-editor-bar').getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.nd-page-editor-bar')).toHaveCount(0);
  await page.reload();
  await expect(dressed).toHaveCount(2);
  await expect(dressed.first()).toHaveAttribute('data-look-blur', 'on');
  const home = (await (await page.request.get('/api/pages')).json()).pages[0];
  for (const widget of home.widgets) delete widget.settings.look;
  expect((await page.request.put('/api/pages', { data: { page: home } })).status()).toBe(200);
});

test('a destination is added and tried, the bell answers administrators only', async ({ page, browser }) => {
  const received: string[] = [];
  const server = http.createServer((req, res) => { let body = ''; req.on('data', chunk => { body += chunk; }); req.on('end', () => { received.push(body); res.end('{}'); }); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    await page.goto('/?lang=en');
    await page.getByRole('button', { name: /^Notifications/ }).first().click();
    const panel = page.getByRole('dialog', { name: 'Notifications' });
    await expect(panel).toBeVisible();
    await panel.getByRole('button', { name: 'Notification settings' }).click();
    const settings = page.getByRole('dialog', { name: 'NasDash Settings' });
    await settings.locator('.ndc-int-tile', { hasText: 'Webhook' }).click();
    const dialog = page.getByRole('dialog', { name: 'Add Webhook' });
    await dialog.locator('#channel-webhook').fill(`http://127.0.0.1:${(server.address() as AddressInfo).port}/hook`);
    await dialog.getByRole('button', { name: 'Send a trial' }).click();
    await expect(dialog).toContainText('Sent');
    expect(JSON.parse(received[0])).toMatchObject({ app: 'NasDash', level: 'info' });
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(settings.locator('.ndc-int-row', { hasText: 'Webhook' })).toContainText('To check');
    const saved = await (await page.request.get('/api/notifications/settings')).json();
    expect(saved.channels).toMatchObject([{ type: 'webhook', secrets: { webhook: '********' } }]);
    await settings.getByRole('switch', { name: 'The memory is nearly full' }).click();
    await expect.poll(async () => (await (await page.request.get('/api/notifications/settings')).json()).settings.rules).toEqual({ 'machine-memory': { enabled: true } });
    await page.request.put('/api/notifications/settings', { data: { removeChannel: saved.channels[0].id } });
    await page.request.put('/api/notifications/settings', { data: { settings: {} } });

    const viewer = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '198.18.0.15' } });
    const visit = await viewer.newPage();
    expect((await visit.request.post('/api/auth/login', { data: { username: 'viewer', password: 'playwright-viewer-password' } })).status()).toBe(200);
    for (const path of ['/api/notifications', '/api/notifications/settings']) expect((await visit.request.get(path)).status()).toBeGreaterThanOrEqual(401);
    await visit.goto('/?lang=en');
    await expect(visit.locator('.nd-hw-actions').first()).toBeVisible();
    await expect(visit.locator('.nd-notif-bell')).toHaveCount(0);
    await viewer.close();
  } finally { await new Promise(resolve => server.close(resolve)); }
});
