import { expect, test, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function center(el: Locator) {
	const r = (await el.boundingBox())!;
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
async function place(page: Page) {
	await button(page, 'Add').click();
	await page.locator('[data-choice="sticker"]').click();
	await button(page, 'Daisy').click();
	await expect(button(page, 'Move sticker')).toBeVisible();
}
async function move(page: Page, to: { x: number; y: number }) {
	const at = await center(button(page, 'Move sticker'));
	await page.mouse.move(at.x, at.y);
	// Check the pointer delta, not the nearby guides' five-pixel snap zone.
	await page.keyboard.down('Alt');
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps: 4 });
	await page.mouse.up();
	await page.keyboard.up('Alt');
	const end = await center(page.locator('[data-artwork]'));
	expect(Math.hypot(end.x - to.x, end.y - to.y)).toBeLessThan(3);
}
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.route('**/api/stickers?*', (route) => route.fulfill({ json: { items: [] } }));
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Sections/ }).click({ timeout: 45000 });
	await button(page, 'Start editing').click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
});

for (const width of [1280, 320]) {
	test(`sticker picker stays put through loading, search and empty results at ${width}px`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 760 });
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const catalog = Promise.withResolvers<void>();
		await page.route('**/api/stickers?*', async (route) => {
			await catalog.promise;
			await route.fulfill({ json: { items: [] } });
		});
		await button(page, 'Add').click();
		await page.locator('[data-choice="sticker"]').click();
		const dialog = page.getByRole('dialog');
		const search = dialog.getByLabel('Search stickers');
		await expect(dialog.getByText('Loading stickers…')).toBeVisible();
		await search.hover({ trial: true });
		const geometry = async () => [await dialog.boundingBox(), await search.boundingBox()];
		const initial = await geometry();
		catalog.resolve();
		await expect(button(page, 'Daisy')).toBeVisible();
		expect(await geometry()).toEqual(initial);
		await search.fill('butterfly');
		await expect(dialog.locator('[data-slot="sticker-picker"] img')).toHaveCount(1);
		expect(await geometry()).toEqual(initial);
		await search.fill('nothing-matches-this');
		await expect(dialog.getByText('No matching stickers.')).toBeVisible();
		expect(await geometry()).toEqual(initial);
	});
}

test('first drag selects and moves, including after a text edit and when leaving a small pin target', async ({
	page
}) => {
	await place(page);
	await move(page, { x: 400, y: 440 });
	const text = page.getByRole('textbox', { name: 'Text', exact: true });
	await text.fill('A new line');
	const intro = page.locator('[data-section=intro]');
	const target = await center(intro);
	await move(page, target);
	await button(page, 'Pin to section').click();
	await page.keyboard.press('Escape');
	await move(page, { x: 375, y: 530 });
	await expect(button(page, 'Unpin sticker')).toHaveCount(0);
	await button(page, 'Undo').click();
	await expect
		.poll(async () => {
			const end = await center(page.locator('[data-artwork]'));
			return Math.hypot(end.x - target.x, end.y - target.y);
		})
		.toBeLessThan(2);
});

test('placement presses down, a handoff keeps the drag, and blur cancels cleanly', async ({
	page
}) => {
	await page.evaluate(() => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (...args) {
			const animation = animate.apply(this, args);
			if (animation.id === 'sticker-paper') this.setAttribute('data-paper-motion', '');
			return animation;
		};
	});
	await place(page);
	const image = page.locator('[data-artwork] [data-slot="sticker"]');
	await expect(image).toHaveAttribute('data-paper-motion', '');
	const sticker = button(page, 'Move sticker');
	const at = await center(sticker);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(368, 251, { steps: 3 });
	await expect(page.locator('[data-sticker-guide]')).toHaveCount(2);
	await page.evaluate(() => window.dispatchEvent(new Event('blur')));
	await page.mouse.up();
	await expect(page.locator('[data-sticker-guide]')).toHaveCount(0);
	expect(await center(sticker)).toEqual(at);
	await page.keyboard.press('Escape');
	await sticker.evaluate((el) =>
		el.addEventListener(
			'gotpointercapture',
			(event) => {
				el.releasePointerCapture((event as PointerEvent).pointerId);
			},
			{ once: true }
		)
	);
	await move(page, { x: 389, y: 440 });
	await expect(sticker).toHaveAttribute('aria-pressed', 'true');
	await button(page, 'Preview').click();
	await expect(image).not.toHaveAttribute('data-paper-motion', '');
});

test('pin follows the moving section, its final layout and Preview', async ({ page }) => {
	await page.getByRole('textbox', { name: 'Text', exact: true }).fill('Tiny note');
	await place(page);
	const intro = page.locator('[data-section=intro]');
	await move(page, await center(intro));
	await button(page, 'Pin to section').press('Enter');
	await expect(button(page, 'Unpin sticker')).toBeVisible();
	const art = page.locator('[data-artwork]');
	const tracking = await intro.evaluateHandle((el) => {
		const sticker = document.querySelector('[data-artwork]')!;
		const samples: { y: number; delta: number }[] = [];
		const observer = new MutationObserver(() => {
			const r = el.getBoundingClientRect(),
				s = sticker.getBoundingClientRect();
			samples.push({ y: r.top, delta: Math.abs(s.top + s.height / 2 - r.top - r.height / 2) });
		});
		observer.observe(sticker, { attributeFilter: ['style'] });
		return { samples, observer };
	});
	await button(page, 'Move Text section').press('ArrowDown');
	await expect(page.locator('[data-section]').last()).toHaveAttribute('data-section', 'intro');
	await expect
		.poll(() => tracking.evaluate(({ samples }) => new Set(samples.map((f) => f.y)).size))
		.toBeGreaterThan(2);
	const frames = await tracking.evaluate(({ samples, observer }) => {
		observer.disconnect();
		return samples;
	});
	expect(Math.max(...frames.map((f) => f.delta))).toBeLessThan(3);
	await intro.evaluate(async (el) => {
		await Promise.all(
			el
				.closest('.section-frame')!
				.getAnimations()
				.map((a) => a.finished)
		);
	});
	const follows = (subject: Locator) =>
		expect
			.poll(async () => Math.abs((await center(subject)).y - (await center(art)).y))
			.toBeLessThan(2);
	await follows(intro);
	await button(page, 'Preview').click();
	await follows(page.locator('#intro'));
});

test.describe('small touch screen', () => {
	test.use({
		viewport: { width: 320, height: 740 },
		hasTouch: true,
		colorScheme: 'dark',
		reducedMotion: 'reduce'
	});
	test('first touch after deselection moves, pin and unpin are reversible without motion', async ({
		page
	}) => {
		await place(page);
		const sticker = button(page, 'Move sticker');
		await page.keyboard.press('Escape');
		const start = await center(sticker);
		const target = await center(page.locator('[data-section=intro]'));
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(sticker).toHaveAttribute('aria-pressed', 'true');
		expect(
			await page
				.locator('[data-artwork]')
				.evaluate((el) => el.getAnimations({ subtree: true }).length)
		).toBe(0);
		await button(page, 'Pin to section').tap();
		const pin = await center(sticker);
		await button(page, 'Unpin sticker').tap();
		expect(await center(sticker)).toEqual(pin);
		await button(page, 'Undo').tap();
		await sticker.press('Enter');
		await expect(button(page, 'Unpin sticker')).toBeVisible();
		await sticker.press('Shift+ArrowLeft');
		expect((await center(sticker)).x).toBeCloseTo(pin.x - 10, 0);
		await expect(page.locator('[data-section]')).toHaveCount(2);
	});
});
