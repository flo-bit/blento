import { test, expect, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function open(page: Page, name: string) {
	await button(page, 'Start editing').click();
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape');
	else await button(page, 'Structure').click();
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	const search = page.getByRole('searchbox', { name: 'Search sections' });
	await search.fill(name);
	await search.press('Enter');
	await expect(button(page, 'Photo')).toBeVisible();
}

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150000);
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (req) => {
		if (req.method() === 'POST' && !req.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${req.url()}`);
	});
	await page.goto('/edit/try');
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60000
	});
});

test('collage: gestures undo once, copied uploads and type survive a draft reload', async ({
	page
}) => {
	await open(page, 'Collage');
	const b = (name: string) => button(page, name);
	await b('Shape').click();
	await b('Add burst').click();
	const shape = b('burst layer 1');
	await shape.scrollIntoViewIfNeeded();
	const rect = (await shape.boundingBox())!;
	const x = rect.x + rect.width / 2,
		y = rect.y + rect.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x - 60, y - 38, { steps: 10 });
	await page.mouse.up();
	await expect.poll(async () => (await shape.boundingBox())!.x).toBeLessThan(rect.x - 50);
	await b('Undo').click();
	await expect.poll(async () => (await shape.boundingBox())!.x).toBeCloseTo(rect.x, 0);
	await b('Text').click();
	const text = page.getByLabel('Layer text');
	await expect(text).toBeFocused();
	await page.keyboard.type('Lost and found');
	await page.keyboard.press('Escape');
	await expect(text).not.toBeFocused();
	await text.click();
	await expect(text).toBeFocused();
	await text.press('ControlOrMeta+a');
	await page.keyboard.insertText('Replaced');
	await expect(text).toHaveValue('Replaced');
	await text.press('ControlOrMeta+z');
	await expect(text).toHaveValue('Lost and found');
	const move = b('Move layer');
	const handle = (await move.boundingBox())!;
	const start = (await text.boundingBox())!;
	await page.mouse.move(handle.x + 15, handle.y + 15);
	await page.mouse.down();
	await page.mouse.move(handle.x + 55, handle.y + 15, { steps: 5 });
	await page.mouse.up();
	await expect.poll(async () => (await text.boundingBox())!.x).toBeGreaterThan(start.x + 30);
	await b('Undo').click();
	await expect.poll(async () => (await text.boundingBox())!.x).toBeCloseTo(start.x, 0);
	const chooser = page.waitForEvent('filechooser');
	await b('Photo').click();
	await (
		await chooser
	).setFiles({
		name: 'cutout.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4HxX1nwEIABGOArM2ixpuAAAAAElFTkSuQmCC',
			'base64'
		)
	});
	await b('Layer details').click();
	await page.getByLabel('Alt text', { exact: true }).fill('A cutout');
	await page.keyboard.press('Escape');
	await b('Duplicate layer').click();
	await b('Delete layer').click();
	await b('Saved in this browser').waitFor();
	await page.reload();
	await expect(b('photo layer 3').locator('img')).toHaveAttribute('alt', 'A cutout');
	await b('Preview').click();
	await expect(page.getByText('Lost and found', { exact: true })).toBeVisible();
	await expect(page.getByAltText('A cutout')).toBeVisible();
});

test.describe('touch canvas', () => {
	test.use({ hasTouch: true, viewport: { width: 320, height: 740 } });
	test('tap rotated text to edit it in place and choose a starter sticker signed out', async ({
		page
	}) => {
		await page.route('**/api/stickers**', (route) => route.fulfill({ json: { items: [] } }));
		await open(page, 'Collage');
		const b = (name: string) => button(page, name);
		await b('Text').tap();
		const text = page.getByLabel('Layer text');
		await expect(text).toBeFocused();
		await text.fill('Hello');
		await b('Layer details').tap();
		const width = page.getByLabel('Width (%)');
		await width.fill('50');
		await width.blur();
		const angle = page.getByLabel('Angle (°)');
		await angle.fill('20');
		await angle.blur();
		await page.keyboard.press('Escape');
		await text.tap();
		await expect(text).toBeFocused();
		const caret = await text.evaluate((field: HTMLTextAreaElement) => field.selectionStart);
		expect(caret).toBeGreaterThan(0);
		expect(caret).toBeLessThan(5);
		await text.dispatchEvent('keydown', { key: 'Escape', isComposing: true });
		await expect(text).toBeFocused();
		await text.press('ControlOrMeta+a');
		await text.press('ArrowRight');
		await text.press('Enter');
		await page.keyboard.insertText('World');
		await expect(text).toHaveValue('Hello\nWorld');
		const mirror = text.locator('..').locator('[aria-hidden=true]');
		await expect(mirror).toHaveText('Hello\nWorld');
		expect(await text.boundingBox()).toEqual(await mirror.boundingBox());
		await b('Sticker').tap();
		const modal = page.getByRole('dialog', { name: 'Add sticker' });
		await modal.getByRole('button', { name: 'Daisy', exact: true }).tap();
		await expect(modal).not.toBeVisible();
		await expect(b('photo layer 2').locator('img')).toBeVisible();
		await b('Sticker').tap();
		const chooser = page.waitForEvent('filechooser');
		await modal.getByRole('button', { name: 'Upload sticker' }).tap();
		await (await chooser).setFiles([]);
		await expect(modal).not.toBeVisible();
	});
});

test('zine: duplicate and reorder pages, turn pages and read fullscreen at phone width', async ({
	page
}) => {
	await open(page, 'Zine');
	const b = (name: string) => button(page, name);
	await b('Text').click();
	await page.getByLabel('Layer text').fill('First');
	const positions = () =>
		page.locator('.studio').evaluate((root) =>
			['.stage', '.strip'].map((selector) => {
				const el = root.querySelector(selector)!;
				const { top, width, height } = el.getBoundingClientRect();
				return [top + window.scrollY, width, height];
			})
		);
	const selected = await positions();
	await page.locator('.studio .stage').click({ position: { x: 12, y: 12 } });
	await expect(b('Layer details')).toHaveCount(0);
	expect(await positions()).toEqual(selected);
	await page.getByLabel('Layer text').click();
	await expect(b('Layer details')).toBeVisible();
	expect(await positions()).toEqual(selected);
	await b('Layer details').click();
	await expect(page.getByLabel('Width (%)')).toBeVisible();
	expect(await positions()).toEqual(selected);
	await page.keyboard.press('Escape');
	await b('Duplicate zine page').click();
	await page.getByLabel('Layer text').click();
	await expect(page.getByLabel('Layer text')).toBeFocused();
	await page.getByLabel('Layer text').fill('Second');
	await b('Move page earlier').click();
	await b('Add zine page').click();
	await b('Remove zine page').click();
	await b('Preview').click();
	await page.setViewportSize({ width: 360, height: 740 });
	const reader = page.getByRole('region', { name: 'Zine' });
	await expect(reader.getByText('Second')).toBeVisible();
	await reader.press('ArrowRight');
	await expect(reader.getByText('First')).toBeVisible();
	await b('Fullscreen zine').click();
	const dialog = page.getByRole('dialog', { name: 'Fullscreen zine' });
	await dialog.getByRole('button', { name: 'Previous page' }).click();
	await expect(dialog.getByText('Second')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(dialog).not.toBeVisible();
	await expect(reader).toBeVisible();
});
