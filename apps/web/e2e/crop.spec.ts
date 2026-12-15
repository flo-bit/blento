import { expect, test, type Page } from '@playwright/test';

async function addPhoto(page: Page) {
	const [chooser] = await Promise.all([
		page.waitForEvent('filechooser'),
		page.getByRole('button', { name: 'Add image', exact: true }).click()
	]);
	await chooser.setFiles({
		name: 'wide.svg',
		mimeType: 'image/svg+xml',
		buffer: Buffer.from(
			'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="gold"/><rect width="400" height="400" fill="steelblue"/></svg>'
		)
	});
	const card = page.locator('[data-node][aria-label=Image]');
	await expect(card.locator('img')).toHaveJSProperty('naturalWidth', 800);
	return card;
}

test.beforeEach(async ({ page, baseURL }) => {
	await page.routeWebSocket('**/*', (socket) => socket.close());
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== origin || request.method() !== 'GET') return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
	await page.getByRole('button', { name: 'Start editing' }).click();
});

test('dragging the photo pans in Crop and moves the card again after Done', async ({ page }) => {
	const card = await addPhoto(page);
	const image = card.locator('img');
	const crop = card.getByRole('button', { name: 'Crop image' });
	const viewport = card.getByRole('button', { name: 'Reposition image' });
	await card.hover();
	const before = (await card.boundingBox())!;
	const toggle = await crop.elementHandle();
	const position = await crop.boundingBox();
	await crop.click();
	await expect(page.getByRole('button', { name: 'Done', exact: true })).toHaveCount(1);
	await expect.poll(() => toggle!.getAttribute('aria-label')).toBe('Done');
	expect(await toggle!.boundingBox()).toEqual(position);
	await expect(card.locator('[popover] input[type=range]')).toHaveCount(0);
	await expect(viewport).toBeFocused();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	expect(await viewport.boundingBox()).toEqual(before);
	const drag = async () => {
		await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
		await page.mouse.down();
		await page.mouse.move(before.x - before.width, before.y + before.height / 2, { steps: 10 });
		await page.mouse.up();
	};
	await drag();
	await expect(image).toHaveCSS('object-position', '100% 50%');
	expect(await card.boundingBox()).toEqual(before);
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	await expect(viewport).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(image).toHaveCSS('object-position', '50% 50%');
	await page.getByRole('button', { name: 'Redo', exact: true }).click();
	await expect(image).toHaveCSS('object-position', '100% 50%');
	await drag();
	await expect
		.poll(async () => (await card.boundingBox())!.x)
		.toBeLessThan(before.x - before.width / 2);
});

test('trackpad zoom follows the cursor, commits once and stays inside the active crop', async ({
	page
}) => {
	const card = await addPhoto(page);
	await card.hover();
	await card.getByRole('button', { name: 'Crop image' }).click();
	const viewport = card.getByRole('button', { name: 'Reposition image' });
	const slider = card.getByRole('slider', { name: 'Zoom' });
	const box = (await viewport.boundingBox())!;
	await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.55);
	const y = await page.evaluate(() => window.scrollY);
	await page.mouse.wheel(0, -60);
	await expect(slider).not.toHaveValue('100');
	await page.mouse.wheel(0, -45);
	await expect(card.locator('img')).not.toHaveCSS('object-position', '50% 50%');
	await card.getByRole('button', { name: 'Done', exact: true }).click();
	expect(await page.evaluate(() => window.scrollY)).toBe(y);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(card.locator('img')).toHaveCSS('transform', 'none');
	await card.hover();
	await card.getByRole('button', { name: 'Crop image' }).click();
	expect(
		await viewport.evaluate(
			(el) =>
				!el.dispatchEvent(
					new WheelEvent('wheel', { ctrlKey: true, deltaY: -30, bubbles: true, cancelable: true })
				)
		)
	).toBe(true);
	await expect(slider).not.toHaveValue('100');
	await expect.poll(() => card.locator('img').evaluate((el) => el.style.transform)).toBe('');
	await expect(card.locator('img')).not.toHaveCSS('transform', 'none');
	await viewport.press('Control+z');
	await expect(slider).toHaveValue('100');
	const handled = await viewport.evaluate((el) =>
		['gesturestart', 'gesturechange', 'gestureend'].map(
			(type) =>
				!el.dispatchEvent(
					Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
						scale: type === 'gesturestart' ? 1 : 1.65
					})
				)
		)
	);
	expect(handled).toEqual([true, true, true]);
	await expect(slider).toHaveValue('165');
	await viewport.press('Escape');
	expect(
		await card.evaluate((el) =>
			el.dispatchEvent(
				new WheelEvent('wheel', { ctrlKey: true, deltaY: -30, bubbles: true, cancelable: true })
			)
		)
	).toBe(true);
});

test('keyboard adjustments, reset and Escape stay on the selected image', async ({ page }) => {
	const card = await addPhoto(page);
	const crop = card.getByRole('button', { name: 'Crop image' });
	await card.hover();
	await crop.click();
	const slider = card.getByRole('slider', { name: 'Zoom' });
	await slider.press('ArrowRight');
	await expect(slider).toHaveValue('101');
	await slider.press('Control+z');
	await expect(slider).toHaveValue('100');
	await slider.press('Control+Shift+z');
	await expect(slider).toHaveValue('101');
	await card.getByRole('button', { name: 'Reposition image' }).press('ArrowRight');
	await expect(card.locator('img')).not.toHaveCSS('object-position', '50% 50%');
	await card.getByRole('button', { name: 'Reset' }).click();
	await expect(card.locator('img')).toHaveCSS('transform', 'none');
	await slider.press('Escape');
	await expect(crop).toBeFocused();
	await expect(slider).toHaveCount(0);
	// A run of nudges is one step back, not one per key press.
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	const image = card.locator('img');
	await crop.click();
	const view = card.getByRole('button', { name: 'Reposition image' });
	for (let i = 0; i < 4; i++) await view.press('ArrowRight');
	const panned = await image.evaluate((el) => getComputedStyle(el).objectPosition);
	for (let i = 0; i < 3; i++) await view.press('+');
	await expect(slider).toHaveValue('130');
	await view.press('Escape');
	await undo.click();
	await expect(image).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)');
	await expect(image).toHaveCSS('object-position', panned);
	await undo.click();
	await expect(image).toHaveCSS('object-position', '50% 50%');
});

test.describe('compact photo crop', () => {
	test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
	test('touch panning and Zoom fit the screen without resizing the photo', async ({ page }) => {
		const card = await addPhoto(page);
		const image = card.locator('img');
		const before = await card.getAttribute('style');
		const original = (await image.boundingBox())!;
		await card.getByRole('button', { name: 'Crop image' }).tap();
		const dialog = page.getByRole('dialog', { name: 'Crop image' });
		const viewport = dialog.getByRole('button', { name: 'Reposition image' });
		const slider = dialog.getByRole('slider', { name: 'Zoom' });
		const done = dialog.getByRole('button', { name: 'Done', exact: true });
		await expect(slider).toBeInViewport({ ratio: 1 });
		await expect(done).toBeInViewport({ ratio: 1 });
		const area = (await viewport.boundingBox())!;
		const bar = (await slider.boundingBox())!;
		expect(area.width).toBeGreaterThan(original.width);
		expect(area.width / area.height).toBeCloseTo(original.width / original.height, 1);
		expect(bar.y).toBeGreaterThanOrEqual(area.y + area.height);
		await viewport.hover();
		await page.mouse.wheel(0, -60);
		await expect(slider).not.toHaveValue('100');
		await expect(image).toHaveCSS('transform', 'none');
		await slider.fill('200');
		await expect(dialog.locator('img')).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		const box = (await viewport.boundingBox())!;
		const session = await page.context().newCDPSession(page);
		for (const offset of [0, 12, 24]) {
			await session.send('Input.dispatchTouchEvent', {
				type: offset ? 'touchMove' : 'touchStart',
				touchPoints: [{ x: box.x + box.width / 2 + offset, y: box.y + box.height / 2 }]
			});
		}
		await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(dialog.locator('img')).not.toHaveCSS('object-position', '50% 50%');
		expect(await card.getAttribute('style')).toEqual(before);
		await done.tap();
		await expect(viewport).toHaveCount(0);
		await expect(image).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		await expect(image).not.toHaveCSS('object-position', '50% 50%');
	});
});
