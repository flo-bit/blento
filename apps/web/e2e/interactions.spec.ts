import { test, expect, type Page } from '@playwright/test';
const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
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
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(active).toHaveText('Studio');
	await b(page, 'Preview').click();
	await expect(active).toHaveText('Studio');
	await active.dblclick();
	await expect(title).toHaveCount(0);
});
test('List header adjusts the width, adds a live row and inserts another section below', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await b(page, 'Start editing').click();
	await b(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await b(page, 'Structure').click();
	const dialog = page.getByRole('dialog');
	await expect(b(page, 'Edit list')).toHaveCount(1);
	await b(page, 'Resize List section from right').click();
	await dialog.getByLabel('Width', { exact: true }).selectOption('narrow');
	await b(page, 'New section after List').click();
	await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
	const first = page.locator('[data-section]').first();
	await first.getByRole('button', { name: 'Add content', exact: true }).click();
	await dialog.getByRole('button', { name: 'Live', exact: true }).click();
	await b(page, 'Upcoming events').click();
	await b(page, 'Add card').click();
	await expect(first.getByRole('button', { name: /Edit feed/ })).toContainText('Upcoming events');
	await expect(page.locator('[data-section]').last().locator('[data-row]')).toHaveCount(0);
	await first.getByRole('button', { name: 'Add content', exact: true }).click();
	await dialog.getByRole('button', { name: 'Heading', exact: true }).click();
	await expect(first.locator('[data-row]')).toHaveCount(2);
	await page.keyboard.press('Escape');
	const rows = first.locator('[data-list-rows]');
	const position = {
		x: 60,
		y:
			(await rows
				.locator('[data-row]')
				.first()
				.evaluate((el) => el.offsetHeight)) + 6
	};
	await rows.click({ position });
	await expect(dialog).toHaveCount(0);
	await rows.click({ position, button: 'right' });
	await expect(page.getByRole('dialog', { name: 'List background' })).toBeVisible();
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(first.locator('[data-row]')).toHaveCount(2);
	await expect(first.getByRole('button', { name: /Edit feed/ })).toContainText('Upcoming events');
	const profile = await page.locator('[data-profile]').boundingBox();
	const list = await first.boundingBox();
	expect(Math.abs(profile!.width - list!.width)).toBeLessThanOrEqual(80);
});
test('List rows follow the section without jumping back when the width snaps', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.getByRole('button', { name: /^Links/ }).click();
	await b(page, 'Start editing').click();
	await b(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await b(page, 'Structure').click();
	await page
		.locator('[data-list-rows]')
		.getByRole('button', { name: 'Add content', exact: true })
		.click();
	await b(page, 'Heading').click();
	await page.keyboard.press('Escape');
	const grip = b(page, 'Resize List section from right');
	await grip.hover();
	const box = (await grip.boundingBox())!;
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2 + 105, box.y + box.height / 2, { steps: 10 });
	const row = page.locator('[data-row]').first();
	const before = (await row.boundingBox())!.width;
	await page.mouse.up();
	const frames = await row.evaluate(async (el) => {
		const widths = [];
		const list = el.parentElement!;
		for (let i = 0; i < 16; i++) {
			await new Promise(requestAnimationFrame);
			widths.push({
				row: el.getBoundingClientRect().width,
				list: list.getBoundingClientRect().width
			});
		}
		return widths;
	});
	let last = before;
	for (const sample of frames) {
		expect(Math.abs(sample.row - sample.list)).toBeLessThan(1);
		expect(sample.row).toBeGreaterThanOrEqual(last - 1);
		last = sample.row;
	}
	expect(last).toBeGreaterThan(before);
	await b(page, 'Undo').click();
	await expect.poll(async () => (await row.boundingBox())!.width).toBeCloseTo(before - 210, 0);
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
