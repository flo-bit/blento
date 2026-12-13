import { test, expect, type Page, type Locator } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function add(page: Page, name: string) {
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	await page.getByRole('searchbox', { name: 'Search sections' }).fill(name);
	await page.locator('[data-tile]').getByText(name, { exact: true }).first().click();
}
async function drag(page: Page, handle: Locator, dx: number, dy = 0) {
	await handle.hover();
	const r = (await handle.boundingBox())!;
	await page.mouse.down();
	await page.mouse.move(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy, { steps: 10 });
}

test('portfolio boundaries preview, cancel, undo and persist as a single edit', async ({
	page,
	hasTouch,
	baseURL
}) => {
	test.setTimeout(150000);
	await page.setViewportSize({ width: 1360, height: 960 });
	await page.route(/^https?:/, (route) =>
		route.request().method() === 'GET' &&
		new URL(route.request().url()).origin === new URL(baseURL!).origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await button(page, 'Start editing').click({ timeout: 60000 });
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
	await add(page, 'Split');
	const split = page.locator('[data-story=split]');
	await split.getByLabel('Split title').fill('Still / Moving');
	await split
		.getByLabel('Description')
		.fill('A collection of film and album art. Selected work from the archive, 1969–2016.');
	const ready = page.waitForEvent('filechooser');
	await button(page, 'Add photo').click();
	await (await ready).setFiles('static/home/arrival.webp');
	await expect(split.locator('img')).toBeVisible();
	const width = split.getByRole('slider', { name: 'Photo width' });
	const image = split.locator('.media');
	const initial = (await image.boundingBox())!.width;
	await drag(page, width, -initial * 0.24);
	await expect(width).toHaveAttribute('aria-valuenow', '38');
	const rect = (await image.boundingBox())!;
	const copy = (await split.locator('.copy').boundingBox())!;
	const grip = (await width.boundingBox())!;
	expect(Math.abs(grip.x + grip.width / 2 - (rect.x + rect.width + copy.x) / 2)).toBeLessThan(1);
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(width).toHaveAttribute('aria-valuenow', '50');
	await drag(page, width, -initial * 0.2);
	await page.mouse.up();
	await expect(width).toHaveAttribute('aria-valuenow', '40');
	await button(page, 'Undo').click();
	await expect(width).toHaveAttribute('aria-valuenow', '50');
	await button(page, 'Redo').click();
	await expect(width).toHaveAttribute('aria-valuenow', '40');
	await width.press('ArrowRight');
	await expect(width).toHaveAttribute('aria-valuenow', '41');
	await button(page, 'Split, section settings').click();
	await page.getByRole('radio', { name: 'Right', exact: true }).click();
	await page.keyboard.press('Escape');
	await drag(page, width, -initial * 0.18);
	await page.mouse.up();
	await expect(width).toHaveAttribute('aria-valuenow', '50');
	await button(page, 'Undo').click();
	await button(page, 'Undo').click();
	await expect(width).toHaveAttribute('aria-valuenow', '41');
	await add(page, 'Gallery');
	await page
		.getByLabel('Upload images')
		.setInputFiles(
			['abbey-road', 'up', 'rumours', 'spirited-away'].map((name) => `static/home/${name}.webp`)
		);
	const grid = page.locator('[data-layout=Grid]');
	const first = grid.locator('[data-media-id]').first();
	await first.click();
	await first.getByRole('button', { name: 'Crop image' }).click();
	await expect(grid.getByRole('slider', { name: 'Spacing' })).toBeHidden();
	await button(page, 'Done').click();
	const columns = grid.getByRole('slider', { name: 'Columns' });
	const spacing = grid.getByRole('slider', { name: 'Spacing' });
	await expect(columns).toHaveAttribute('aria-valuenow', '3');
	await drag(page, columns, (await grid.boundingBox())!.width / 6);
	await expect(columns).toHaveAttribute('aria-valuenow', '2');
	await page.mouse.up();
	await button(page, 'Undo').click();
	await expect(columns).toHaveAttribute('aria-valuenow', '3');
	await button(page, 'Redo').click();
	await expect(columns).toHaveAttribute('aria-valuenow', '2');
	await drag(page, spacing, 0, 16);
	await page.mouse.up();
	await expect(grid).toHaveCSS('gap', '24px');
	const frame = grid.getByRole('slider', { name: 'Frame height' });
	const side = (await first.boundingBox())!.width;
	await drag(page, frame, 0, -side * 0.22);
	await page.mouse.up();
	await expect(frame).toHaveAttribute('aria-valuenow', '78');
	expect((await first.boundingBox())!.height).toBeCloseTo(side * 0.78, 0);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(width).toHaveAttribute('aria-valuenow', '41', { timeout: 60000 });
	await expect(grid).toHaveCSS('gap', '24px');
	await expect(columns).toHaveAttribute('aria-valuenow', '2');
	await expect(frame).toHaveAttribute('aria-valuenow', '78');
	if (hasTouch) await first.tap();
	await frame.hover();
	await page.screenshot({ path: test.info().outputPath('gallery.png'), fullPage: true });
	await width.hover();
	await page.screenshot({ path: test.info().outputPath('editor.png'), fullPage: true });
	await button(page, 'Preview').click();
	await expect(split.getByRole('slider')).toHaveCount(0);
	await expect(grid.getByRole('slider')).toHaveCount(0);
	await expect(grid).toHaveCSS('gap', '24px');
	const tile = (await first.boundingBox())!;
	expect(tile.height / tile.width).toBeCloseTo(0.78, 2);
	const ratio = await split.evaluate(
		(el) => el.querySelector('.media')!.clientWidth / el.querySelector('.copy')!.clientWidth
	);
	expect(ratio).toBeCloseTo(41 / 59, 2);
	await page.screenshot({ path: test.info().outputPath('preview.png'), fullPage: true });
	await page.getByRole('radio', { name: 'Phone' }).click();
	await expect
		.poll(
			async () =>
				(await image.boundingBox())!.y < (await split.locator('.copy').boundingBox())!.y &&
				(await image.boundingBox())!.width === (await split.locator('.copy').boundingBox())!.width
		)
		.toBe(true);
	await page.setViewportSize({ width: 320, height: 780 });
	await expect(grid).toHaveCSS('gap', '24px');
	await page.screenshot({ path: test.info().outputPath('phone.png'), fullPage: true });
	await button(page, 'Edit').click();
	await expect(width).toBeHidden();
	await first.click();
	await expect(frame).toBeVisible();
	await frame.hover();
	await page.screenshot({ path: test.info().outputPath('phone-editor.png'), fullPage: true });
	await button(page, 'Gallery, section settings').click();
	await page
		.getByRole('combobox', { name: 'Gallery layout', exact: true })
		.selectOption('Filmstrip');
	await page.keyboard.press('Escape');
	const strip = page.getByRole('slider', { name: 'Photo height' });
	await page.locator('[data-layout=Filmstrip] .tile').first().click();
	const original = Number(await strip.getAttribute('aria-valuenow'));
	await drag(page, strip, 0, -37);
	await page.mouse.up();
	await expect(strip).toHaveAttribute('aria-valuenow', String(original - 37));
	await button(page, 'Preview').click();
	await expect(page.locator('[data-layout=Filmstrip] .tile').first()).toHaveCSS(
		'height',
		`${original - 37}px`
	);
});
