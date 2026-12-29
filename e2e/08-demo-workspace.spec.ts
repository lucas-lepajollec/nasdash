import { expect, test } from '@playwright/test';

test('@demo edits survive reloads and alternating workers while reset restores the fixture', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  let requests = 0;
  const secondWorker = process.env.NASDASH_DEMO_SECOND_WORKER;
  if (secondWorker) await page.route('**/api/demo/workspace', async route => {
    const response = await route.fetch({ url: `${++requests % 2 ? secondWorker : process.env.FIX_BASE_URL}/api/demo/workspace` });
    await route.fulfill({ response });
  });
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  const calendar = page.locator('.nd-tab-view [data-active="true"] .ndc-calendar:visible').first();
  await calendar.locator('.ndc-cal-event').first().click();
  await page.locator('.ndc-dialog').getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit event', exact: true });
  await edit.locator('#event-title').fill('Portable demo event');
  await edit.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(calendar).toContainText('Portable demo event');
  await page.reload();
  await expect(calendar).toContainText('Portable demo event');
  if (secondWorker) expect(requests).toBeGreaterThan(2);
  await page.getByRole('button', { name: 'Reset the demo', exact: true }).click();
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  await expect(calendar).not.toContainText('Portable demo event');
});

test('@demo a copy kept from an older demo gives way to its new pages', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  const infrastructure = page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ });
  await expect(infrastructure).toBeVisible();
  // The browser's copy, as an older demo without that page left it.
  await page.evaluate(() => {
    const key = 'nasdash-demo-workspace-v1', copy = JSON.parse(sessionStorage.getItem(key)!);
    copy.config.demoRevision = 'older';
    copy.pages.pages = copy.pages.pages.filter((item: { id: string }) => item.id !== 'proxmox');
    sessionStorage.setItem(key, JSON.stringify(copy));
  });
  await page.reload();
  await infrastructure.click();
  await page.getByRole('button', { name: 'Proxmox', exact: true }).last().click();
  await expect(page.locator('[data-active="true"] [data-widget-type^="proxmox"]')).toHaveCount(5);
});

test('@demo a Proxmox machine picked in the list opens beside it, with its logs once given access', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  await page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ }).click();
  await page.getByRole('button', { name: 'Proxmox', exact: true }).last().click();
  // The page buttons get the room they need: the account name is whole.
  await expect.poll(() => page.locator('[data-active="true"] .nd-hw-user-name').evaluate(name => name.scrollWidth <= name.clientWidth)).toBe(true);
  const list = page.locator('[data-active="true"] [data-widget-type="proxmox-guests"]');
  const detail = page.locator('[data-active="true"] [data-widget-type="proxmox-guest"]');
  await list.getByRole('button', { name: 'Open pihole', exact: true }).click();
  await expect(detail.getByRole('heading', { name: 'pihole' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Its server has no access yet: given once, it opens every machine on it.
  await detail.getByRole('button', { name: 'Set up access' }).click();
  const access = page.getByRole('dialog', { name: 'Access to vega' });
  await expect(access.getByLabel('Address')).toHaveValue('192.0.2.12');
  await access.getByRole('button', { name: 'Test the connection' }).click();
  await expect(access.getByRole('status')).toBeVisible();
  await access.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(detail.locator('.nd-terminal')).toContainText('systemd');
  await list.getByRole('button', { name: 'Open backup-relay', exact: true }).click();
  await expect(detail.locator('.nd-terminal')).toContainText('backup-relay');

  // The server itself opens from the widget that lists them.
  const servers = page.locator('[data-active="true"] [data-widget-type="proxmox"]').first();
  await servers.getByRole('button', { name: 'Open vega', exact: true }).click();
  const server = page.getByRole('dialog', { name: 'vega', exact: true });
  await expect(server).toContainText('Seagate IronWolf');
  await expect(server.locator('.nd-terminal')).toContainText('vega');
  await page.keyboard.press('Escape');

  // Another Proxmox chosen there is the one the whole page shows; this one saves nothing by itself.
  await servers.getByRole('button', { name: 'Proxmox servers', exact: true }).click();
  await page.getByRole('option', { name: 'Proxmox Office' }).click();
  await expect(list.getByRole('button', { name: 'Open file-share', exact: true })).toBeVisible();
  await expect(list.getByRole('button', { name: 'Open pihole', exact: true })).toHaveCount(0);
  await expect(detail.getByRole('heading', { name: 'accounting' })).toBeVisible();
  await expect(page.locator('[data-active="true"] [data-widget-type="proxmox-backups"]')).toContainText('This Proxmox backs up no machine');
});

test('@demo the Docker and Proxmox details choose their parts and draw the same logs', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  for (const [name, type, part] of [['Docker', 'docker-explorer', 'Volumes used'], ['Proxmox', 'proxmox-guest', 'Snapshots']] as const) {
    await page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ }).click();
    await page.getByRole('button', { name, exact: true }).last().click();
    const widget = page.locator(`[data-active="true"] [data-widget-type="${type}"]`);
    if (type === 'proxmox-guest') await page.locator('[data-active="true"] [data-widget-type="proxmox-guests"]').getByRole('button', { name: 'Open grafana', exact: true }).click();
    await expect(widget.locator('.nd-log .nd-terminal-line').first()).toBeVisible();
    // Reading logs only: how NasDash signs in is set elsewhere.
    await expect(widget.locator('.nd-terminal-head').getByRole('button')).toHaveCount(0);
    await page.getByRole('button', { name: 'Edit mode' }).filter({ visible: true }).first().click();
    await widget.hover();
    await widget.getByRole('button', { name: /settings$/ }).first().click();
    const settings = page.getByRole('dialog');
    await settings.getByRole('switch', { name: part, exact: true }).click();
    await settings.getByRole('switch', { name: 'Show the logs', exact: true }).click();
    // Nothing left to choose about logs that are not shown.
    await expect(settings.getByText('Height of the logs')).toHaveCount(0);
    await settings.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(widget.locator('.nd-log')).toHaveCount(0);
    await expect(widget.locator('.nd-docker-detail-label').filter({ hasText: part.split(' ')[0] })).toHaveCount(0);
    await page.locator('.nd-page-editor-bar').getByRole('button', { name: 'Save', exact: true }).click();
    // Kept once the page is saved.
    await expect(page.locator('.nd-page-editor-bar')).toHaveCount(0);
    await expect(widget.locator('.nd-log')).toHaveCount(0);
  }
});

test('@demo a command that would stop NasDash is held back in its own terminal', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  await page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ }).click();
  await page.getByRole('button', { name: 'Machines', exact: true }).last().click();
  const terminal = page.locator('[data-active="true"] [data-widget-type="terminal"]');
  await expect(terminal.locator('.xterm').first()).toContainText('Simulated session');
  await terminal.locator('.xterm').first().click();
  const run = async (command: string) => { await page.keyboard.type(command); await page.keyboard.press('Enter'); };
  await run('docker restart jellyfin');
  await expect(terminal.locator('.ndw-terminal-notice')).toHaveCount(0);
  await run('docker compose -f nasdash/compose.yml up -d');
  await expect(terminal.getByRole('alert')).toContainText('This command stops NasDash');
  await terminal.getByRole('button', { name: 'Prepare it' }).click();
  await expect(terminal.locator('.xterm').first()).toContainText("trap '' HUP");
  await expect(terminal.locator('.ndw-terminal-notice')).toContainText('press Enter');
  await page.keyboard.press('Enter');
  await expect(terminal.locator('.xterm').first()).toContainText('4242');
  await expect(terminal.locator('.ndw-terminal-notice')).toHaveCount(0);
});

test('@demo going back to a snapshot asks for the name, and a protected machine is left alone', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  await page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ }).click();
  await page.getByRole('button', { name: 'Proxmox', exact: true }).last().click();
  const list = page.locator('[data-active="true"] [data-widget-type="proxmox-guests"]');
  const detail = page.locator('[data-active="true"] [data-widget-type="proxmox-guest"]');
  await list.getByRole('button', { name: 'Open dev-box', exact: true }).click();
  await expect(detail.getByRole('button', { name: /^Go back to/ })).toHaveCount(2);
  await detail.getByRole('button', { name: 'Take a snapshot' }).click();
  await expect(detail.getByRole('button', { name: /^Go back to/ })).toHaveCount(3, { timeout: 20_000 });
  await detail.getByRole('button', { name: /^Go back to/ }).first().click();
  const question = page.getByRole('dialog', { name: 'Take dev-box back?' });
  await expect(question.getByRole('button', { name: 'Go back' })).toBeDisabled();
  await question.getByLabel('Type dev-box to confirm').fill('dev-box');
  await expect(question.getByRole('button', { name: 'Go back' })).toBeEnabled();
  await question.getByRole('button', { name: 'Cancel' }).click();
  // Protected: it is still saved, never stopped nor taken back.
  await detail.getByRole('button', { name: 'Protect against accidents' }).click();
  await expect(detail.getByRole('button', { name: /^Go back to/ })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: 'Shut down dev-box' })).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Shut down dev-box' })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: 'Take a snapshot' })).toBeEnabled();
});

test('@demo a list is sorted and filtered from its search, and what is kept as the default stays', async ({ page }) => {
  test.skip(process.env.NASDASH_DEMO_MODE !== 'true', 'Requires an isolated demo');
  const open = async () => {
    await page.locator('.nd-hw-menu:visible').getByRole('button', { name: /^Infrastructure/ }).click();
    await page.getByRole('button', { name: 'Proxmox', exact: true }).last().click();
  };
  await page.goto('/?lang=en');
  await page.getByRole('button', { name: 'Explore on my own', exact: true }).click();
  await open();
  const list = page.locator('[data-active="true"] [data-widget-type="proxmox-guests"]');
  const names = () => list.locator('.nd-container-name').allTextContents();
  await expect.poll(async () => (await names())[0]).toBe('backup-relay');
  await list.getByRole('button', { name: 'Sort and filter' }).click();
  const view = page.getByRole('dialog', { name: 'Sort and filter' });
  const choose = async (field: string, option: string) => { await view.getByRole('button', { name: field, exact: true }).click(); await page.getByRole('option', { name: option, exact: true }).click(); };
  await choose('Sort by', 'Memory use');
  await choose('Type', 'Containers');
  await expect.poll(names).toEqual(['postgres', 'jellyfin', 'grafana', 'backup-relay', 'nginx-proxy', 'pihole', 'old-wiki']);
  // For now only, unless kept.
  await view.getByRole('button', { name: 'Back to default' }).click();
  await expect.poll(async () => (await names()).length).toBe(11);
  await choose('State', 'Stopped');
  await view.getByRole('button', { name: 'Set as default' }).click();
  await expect.poll(() => page.evaluate(() => JSON.stringify(JSON.parse(sessionStorage.getItem('nasdash-demo-workspace-v1')!).pages ?? ''))).toContain('"state":"stopped"');
  await page.reload();
  await expect.poll(names).toEqual(['old-wiki', 'windows-lab']);
});
