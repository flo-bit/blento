import { test, expect, type Locator, type Page } from '@playwright/test';

async function center(locator: Locator) {
	const { x, y, width, height } = (await locator.boundingBox())!;
	return { x: x + width / 2, y: y + height / 2 };
}

async function drag(page: Page, locator: Locator, end: { x: number; y: number }) {
	const start = await center(locator);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(end.x, end.y, { steps: 10 });
	await page.mouse.up();
}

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
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' ? route.fallback() : route.abort()
	);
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

for (const kind of ['Collage', 'Zine']) {
	test(`${kind} crops a rotated photo without moving its layer`, async ({ page }) => {
		await open(page, kind);
		const b = (name: string) => button(page, name);
		const chooser = page.waitForEvent('filechooser');
		await b('Photo').click();
		await (await chooser).setFiles('static/home/up.webp');
		const layer = b('photo layer 1');
		await layer.scrollIntoViewIfNeeded();
		const at = await center(layer);
		await drag(page, b('Rotate layer'), { x: at.x + 70, y: at.y });
		await expect(layer).toHaveAttribute('style', /rotate\(90deg\)/);
		const pose = await layer.getAttribute('style');
		await b('Crop image').click();
		await page.getByRole('slider', { name: 'Zoom' }).fill('200');
		const frame = b('Reposition image');
		const pt = await center(frame);
		await drag(page, frame, { x: pt.x + 25, y: pt.y });
		const img = layer.locator('img');
		await expect(img).toHaveCSS('object-position', /^50% (?!50%)/);
		await b('Done').click();
		await expect(layer).toHaveAttribute('style', pose!);
		await expect(b('Resize layer')).toBeVisible();
		await b('Preview').click();
		await expect(page.locator('[data-sticker-anchor] img').first()).toHaveCSS(
			'transform',
			'matrix(2, 0, 0, 2, 0, 0)'
		);
	});
}

test('collage: gestures undo once, reordered uploads and type survive a draft reload', async ({
	page
}) => {
	await open(page, 'Collage');
	const b = (name: string) => button(page, name);
	await page.route('**/api/stickers**', (route) => route.fulfill({ json: { items: [] } }));
	await b('Sticker').click();
	await b('Daisy').click();
	const shape = b('photo layer 1');
	await shape.scrollIntoViewIfNeeded();
	const rect = (await shape.boundingBox())!;
	const { x, y } = await center(shape);
	const resize = b('Resize layer'),
		rotate = b('Rotate layer');
	await expect
		.poll(async () => Math.abs((await center(resize)).y - rect.y - rect.height))
		.toBeLessThan(2);
	expect(Math.abs((await center(resize)).x - rect.x - rect.width)).toBeLessThan(2);
	expect(Math.abs((await center(rotate)).x - x)).toBeLessThan(2);
	expect((await center(rotate)).y).toBeLessThan(rect.y);
	const corner = await center(resize);
	await drag(page, resize, { x: corner.x + 20, y: corner.y + 20 });
	await expect
		.poll(async () => Math.abs((await shape.boundingBox())!.width - rect.width - 40))
		.toBeLessThan(2);
	await b('Undo').click();
	await shape.click();
	await drag(page, rotate, { x: x + 60, y });
	await expect(shape).toHaveAttribute('style', /rotate\(90deg\)/);
	await b('Undo').click();
	await drag(page, shape, { x: x - 60, y: y - 38 });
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
	const handle = await center(move);
	const start = (await text.boundingBox())!;
	await drag(page, move, { x: handle.x + 40, y: handle.y });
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
	await b('photo layer 3').click({ button: 'right' });
	await b('Send backward').click();
	await expect(b('Bring forward')).toBeEnabled();
	await b('Bring forward').click();
	await page.keyboard.press('Escape');
	await b('Delete layer').click();
	await expect(b('photo layer 3')).toHaveCount(0);
	await b('Undo').click();
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(b('photo layer 3').locator('img')).toHaveAttribute('alt', 'A cutout');
	await b('Preview').click();
	await expect(page.getByText('Lost and found', { exact: true })).toBeVisible();
	await expect(page.getByAltText('A cutout')).toBeVisible();
	await expect(page.locator('[data-sticker-anchor]')).toBeVisible();
});

test.describe('touch canvas', () => {
	test.use({ hasTouch: true, viewport: { width: 320, height: 740 } });
	test('tall type keeps a distinct, reachable move handle on the paper', async ({ page }) => {
		await open(page, 'Zine');
		await button(page, 'Text').tap();
		const text = page.getByLabel('Layer text');
		await text.fill(
			'Stardust and sequins. Records scratch and galaxies spin. We dance until sunrise. '.repeat(3)
		);
		const paper = page.locator('[data-sticker-anchor]');
		await paper.scrollIntoViewIfNeeded();
		const bounds = (await paper.boundingBox())!;
		for (const name of ['Rotate layer', 'Resize layer', 'Move layer']) {
			const handle = button(page, name);
			await handle.tap({ trial: true });
			const point = await center(handle);
			expect(point.y).toBeGreaterThanOrEqual(bounds.y + 15);
			expect(point.y).toBeLessThanOrEqual(bounds.y + bounds.height - 15);
		}
		const move = button(page, 'Move layer');
		const start = await center(move),
			before = await center(text);
		await drag(page, move, { x: start.x + 45, y: start.y });
		await expect.poll(async () => (await center(text)).x).toBeGreaterThan(before.x + 40);
		// Collapsing a small layer into the corner must not stack its hit targets.
		await text.fill('Hi');
		await button(page, 'Layer details').tap();
		const width = page.getByLabel('Width (%)');
		await width.fill('6');
		await width.blur();
		await page.keyboard.press('Escape');
		await paper.scrollIntoViewIfNeeded();
		const corner = (await paper.boundingBox())!;
		await drag(page, move, { x: corner.x, y: corner.y });
		for (const name of ['Rotate layer', 'Resize layer', 'Move layer'])
			await button(page, name).tap({ trial: true });
	});

	test('a page sticker overlapping the page strip does not steal the add-page tap', async ({
		page
	}) => {
		await page.setViewportSize({ width: 360, height: 740 });
		await page.route('**/api/stickers?*', (route) => route.fulfill({ json: { items: [] } }));
		const b = (name: string) => button(page, name);
		await b('Templates').tap();
		await page.getByRole('button', { name: /^Magazine/ }).tap();
		await b('Start editing').tap();
		const add = b('Add zine pages');
		await add.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		await b('Add').tap();
		await b('Sticker').last().tap();
		await b('Disco ball').tap();
		const sticker = b('Move sticker');
		await drag(page, sticker, await center(add));
		await page.locator('[data-sticker-anchor]').tap({ position: { x: 40, y: 350 } });
		await expect(sticker).toHaveAttribute('aria-pressed', 'false');
		expect(
			await add.evaluate((el) => {
				const r = el.getBoundingClientRect();
				return document
					.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2)
					.some((node) => node.hasAttribute('data-page-sticker'));
			})
		).toBe(true);
		await add.tap();
		await expect(b('Page 2')).toHaveAttribute('aria-pressed', 'true');
	});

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

test('zine: drag pages, add and delete spreads, turn pages and read fullscreen at phone width', async ({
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
	await expect(page.locator('.thumb')).toHaveCount(4);
	await b('Page 2').click();
	await expect(page.locator('.studio .stage')).toHaveCount(2);
	await b('Text').click();
	await page.getByLabel('Layer text').fill('Second');
	await drag(page, b('Page 2'), await center(b('Cover')));
	await expect(b('Cover')).toHaveAttribute('aria-pressed', 'true');
	await b('Add zine pages').click();
	await expect(page.locator('.thumb')).toHaveCount(6);
	await b('Delete pages 2 and 3').click();
	await b('Page 2').click();
	await b('Delete pages 2 and 3').click();
	await b('Cancel').click();
	await expect(page.getByLabel('Layer text')).toHaveValue('First');
	await b('Delete pages 2 and 3').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(page.locator('.thumb')).toHaveCount(2);
	await b('Undo').click();
	await expect(page.locator('.thumb')).toHaveCount(4);
	await b('Preview').click();
	const reader = page.getByRole('region', { name: 'Zine' });
	await reader.press('ArrowRight');
	await expect(reader.locator('.leaf:visible')).toHaveCount(2);
	await reader.press('ArrowRight');
	await expect(reader.locator('.leaf:visible')).toHaveCount(1);
	await reader.press('Home');
	await page.setViewportSize({ width: 360, height: 740 });
	await expect(reader.getByText('Second')).toBeVisible();
	await expect(reader.locator('[data-sticker-anchor]')).toBeVisible();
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
