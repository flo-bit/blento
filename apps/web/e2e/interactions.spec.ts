import { test, expect, type Page } from '@playwright/test';
const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
});
test('current navigation label renames in place, cancels and survives undo and reload', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Several pages/ }).click();
	await b(page, 'Start editing').click();
	const active = page.locator('nav[aria-label=Pages] [aria-current=page]');
	const title = page.getByRole('textbox', { name: 'Page name' });
	const initial = await active.innerText();
	await active.dblclick();
	await expect(title).toBeFocused();
	await title.fill('Studio');
	await title.press('Enter');
	await expect(active).toHaveText('Studio');
	await active.press('F2');
	await title.fill('Discard');
	await title.press('Escape');
	await expect(active).toHaveText('Studio');
	await b(page, 'Undo').click();
	await expect(active).toHaveText(initial);
	await b(page, 'Redo').click();
	await expect(active).toHaveText('Studio');
	await b(page, 'Saved in this browser').waitFor();
	await page.reload();
	await expect(active).toHaveText('Studio');
	await b(page, 'Preview').click();
	await expect(active).toHaveText('Studio');
	await active.dblclick();
	await expect(title).toHaveCount(0);
});
test('List header edits the name and style, adds a live row, and inserts another section below', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await b(page, 'Start editing').click();
	await b(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await b(page, 'Structure').click();
	const dialog = page.getByRole('dialog');
	await b(page, 'List, section settings').click();
	await expect(dialog.getByLabel('Layout', { exact: true })).toHaveCount(0);
	await expect(dialog.getByLabel('Width', { exact: true })).toBeVisible();
	await dialog.getByLabel('Section name').fill('Notebook');
	await page.keyboard.press('Escape');
	await b(page, 'Insert after Notebook').click();
	await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
	await b(page, 'Add to Notebook').click();
	await dialog.getByRole('button', { name: 'Live list', exact: true }).click();
	await dialog.getByLabel('Shows').selectOption('events');
	await page.keyboard.press('Escape');
	const first = page.locator('[data-section]').first();
	await expect(first.getByRole('button', { name: /Edit feed/ })).toContainText('Events');
	await expect(page.locator('[data-section]').last().locator('[data-row]')).toHaveCount(0);
	await b(page, 'Add to Notebook').click();
	await dialog.getByRole('button', { name: 'Heading', exact: true }).click();
	await expect(first.locator('[data-row]')).toHaveCount(2);
	await b(page, 'Saved in this browser').waitFor();
	await page.reload();
	await expect(first.locator('[data-row]')).toHaveCount(2);
	await expect(first.getByRole('button', { name: /Edit feed/ })).toContainText('Events');
	const profile = await page.locator('[data-profile]').boundingBox();
	const list = await first.boundingBox();
	expect(Math.abs(profile!.width - list!.width)).toBeLessThanOrEqual(80);
});
for (const width of [320, 1200])
	test(`restore the editing position after Preview at ${width}`, async ({ page }) => {
		await page.setViewportSize({ width, height: 580 });
		await b(page, 'Templates').click();
		await page.getByRole('button', { name: /^Product/ }).click();
		await b(page, 'Start editing').click();
		await page.locator('[data-section]').last().waitFor();
		const before = await page.evaluate(() => {
			window.scrollTo(0, 480);
			return window.scrollY;
		});
		expect(before).toBeGreaterThan(100);
		await b(page, 'Preview').click();
		await page.evaluate(() => window.scrollTo(0, 0));
		await b(page, 'Edit').click();
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(before, 0);
	});
