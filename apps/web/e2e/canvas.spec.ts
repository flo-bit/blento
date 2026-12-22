import { expect, test, type Page } from '@playwright/test';

import { savedSection } from './fixtures/saved-section.ts';

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
const shot = async (page: Page, name: string) => {
	if (process.env.CANVAS_SHOTS)
		await page.screenshot({ path: `${process.env.CANVAS_SHOTS}/${name}.png` });
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function add(page: Page, query: string) {
	await page.locator('[data-plus]').click();
	const search = page.getByLabel('Search, or paste a link');
	await search.fill(query);
	await search.press('Enter');
}
const editor = (page: Page) => page.locator('[data-canvas-editor]');
const card = (page: Page) => editor(page).locator('.placement');
test.beforeEach(async ({ context, baseURL, page }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin && request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
	await page.goto('/?layout=blank');
	await button(page, 'Start editing: Blank').click({ timeout: 60000 });
	await page.waitForURL('**/edit/try');
	await savedSection(page, 'canvas');
	await expect(editor(page).getByRole('toolbar', { name: 'Canvas tools' })).toBeVisible();
});

test('Add a card, move, draw, undo, reload and pan the only visible Canvas', async ({ page }) => {
	await add(page, 'Clock');
	await expect(card(page)).toBeVisible();
	await editor(page).getByRole('button', { name: 'View', exact: true }).click();
	await page.getByText('Visitors start here', { exact: true }).click();
	await shot(page, 'editor');
	const before = (await card(page).boundingBox())!;
	await page.mouse.move(before.x + 40, before.y + 20);
	await page.mouse.down();
	await page.mouse.move(before.x + 120, before.y + 60, { steps: 8 });
	await page.mouse.up();
	const after = (await card(page).boundingBox())!;
	expect(after.x - before.x).toBeGreaterThan(40);
	await editor(page).getByRole('button', { name: 'Draw', exact: true }).click();
	const frame = (await editor(page).locator('.canvas-frame').boundingBox())!;
	await page.mouse.move(frame.x + 80, frame.y + 120);
	await page.mouse.down();
	for (let i = 1; i <= 10; i++)
		await page.mouse.move(frame.x + 80 + i * 20, frame.y + 120 - (i % 3) * 12);
	await page.mouse.up();
	await editor(page).getByRole('button', { name: 'Select', exact: true }).click();
	const strokes = editor(page).locator('g[data-element] path');
	await expect(strokes.first()).toBeVisible();
	await button(page, 'Undo').click();
	await expect(strokes).toHaveCount(0);
	await button(page, 'Redo').click();
	await expect(strokes.first()).toBeVisible();
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload({ waitUntil: 'networkidle' });
	await expect(strokes.first()).toBeVisible();
	expect(Math.abs((await card(page).boundingBox())!.x - after.x)).toBeLessThan(4);
	await shot(page, 'edited');
	await add(page, 'Grid');
	await expect(page.locator('[data-section]')).toHaveCount(2);
	await button(page, 'Preview').click();
	const preview = page.locator('[data-canvas]');
	await expect(preview.locator('.placement')).toBeVisible();
	await expect(preview).toHaveAttribute('data-surface', 'infinite');
	await page.evaluate(() => window.scrollTo(0, 0));
	await shot(page, 'preview');
	const camera = () =>
		preview.locator('.view > .world').evaluate((el) => {
			const m = new DOMMatrix(getComputedStyle(el).transform);
			return [m.e, m.f, scrollY];
		});
	await preview.locator('.view').hover();
	const start = await camera();
	for (const [dx, dy] of [
		[0, 120],
		[0, -240],
		[120, 0],
		[-240, 0]
	]) {
		const [x, y, scroll] = await camera();
		await page.mouse.wheel(dx, dy);
		await expect
			.poll(async () => {
				const [a, b, s] = await camera();
				return [Math.round(x - a), Math.round(y - b), s];
			})
			.toEqual([dx, dy, scroll]);
	}
	await button(page, 'Back to the start').click();
	await expect.poll(async () => (await camera()).slice(0, 2)).toEqual(start.slice(0, 2));
});

for (const fixed of [true, false])
	test(`short mixed page keeps vertical scrolling (${fixed ? 'fixed' : 'endless'})`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1360, height: 1800 });
		if (fixed) {
			await editor(page).getByRole('button', { name: 'View', exact: true }).click();
			await page.getByText('Page, 1200 × 800', { exact: true }).click();
		}
		await editor(page).getByRole('button', { name: 'Text', exact: true }).click();
		const frame = (await editor(page).locator('.canvas-frame').boundingBox())!;
		await page.mouse.click(frame.x + frame.width / 2, frame.y + frame.height / 2);
		await page.keyboard.type('Hello canvas');
		await page.keyboard.press('Escape');
		await expect(editor(page).locator('.canvas-text', { hasText: 'Hello canvas' })).toBeVisible();
		await add(page, 'Divider');
		await button(page, 'Preview').click();
		const preview = page.locator('[data-canvas]');
		await expect(preview.locator('.sr-only li', { hasText: 'Hello canvas' })).toHaveCount(1);
		await expect(preview).toHaveAttribute('data-surface', fixed ? 'fixed' : 'infinite');
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1))
			.toBe(true);
		const consumed = (deltaX: number, deltaY: number) =>
			preview
				.locator('.view')
				.evaluate(
					(el, [deltaX, deltaY]) =>
						!el.dispatchEvent(
							new WheelEvent('wheel', { cancelable: true, bubbles: true, deltaX, deltaY })
						),
					[deltaX, deltaY]
				);
		expect(await consumed(0, 120)).toBe(false);
		expect(await consumed(120, 0)).toBe(true);
		await shot(page, fixed ? 'mixed-fixed' : 'mixed-endless');
	});

test('vertical wheel reaches tools, artwork and active cards, not just the page', async ({
	page
}) => {
	await page.setViewportSize({ width: 900, height: 600 });
	await add(page, 'Clock');
	const surface = editor(page);
	const paper = surface.locator('.stage > .paper');
	const wheel = (target: ReturnType<typeof card>) =>
		target.evaluate((el) => {
			let received = false;
			el.addEventListener('wheel', () => (received = true), { once: true });
			const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 40 });
			el.dispatchEvent(event);
			return { received, consumed: event.defaultPrevented };
		});
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollHeight > innerHeight))
		.toBe(true);
	// Only vertical wheel over blank Select paper may scroll the page.
	expect((await wheel(paper)).consumed).toBe(false);
	expect(await wheel(card(page))).toEqual({ received: true, consumed: true });
	await surface.getByRole('button', { name: 'Draw', exact: true }).click();
	expect(await wheel(paper)).toEqual({ received: true, consumed: true });
	await surface.getByRole('button', { name: 'Select', exact: true }).click();
	await card(page).press('Enter');
	await expect(surface.getByRole('button', { name: 'Done' })).toBeVisible();
	expect(await wheel(card(page).locator('[data-host]'))).toEqual({
		received: true,
		consumed: false
	});
});

test.describe('on a phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	test('Select lets the page scroll from blank paper without moving objects', async ({
		page,
		context
	}) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await add(page, 'Clock');
		const toolbar = editor(page).getByRole('toolbar', { name: 'Canvas tools' });
		await expect(toolbar.getByRole('button', { name: 'More' })).toBeVisible();
		expect(await toolbar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		const frame = editor(page).locator('.canvas-frame');
		await frame.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const box = (await frame.boundingBox())!;
		const cdp = await context.newCDPSession(page);
		const at = (i: number) => ({ x: box.x + 12, y: box.y + box.height * 0.7 - 12 * i, id: 1 });
		const before = await page.evaluate(() => scrollY);
		const transform = await card(page).evaluate((el) => el.style.transform);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
		for (let i = 1; i <= 10; i++)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 20);
		expect(await card(page).evaluate((el) => el.style.transform)).toBe(transform);
	});
	test('Select pans and pinches from paper, then keeps the navigated view on rotation', async ({
		page,
		context
	}) => {
		await add(page, 'Clock');
		const frame = editor(page).locator('.canvas-frame');
		await frame.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const box = (await frame.boundingBox())!;
		const state = () =>
			card(page).evaluate((el) => {
				const r = el.getBoundingClientRect();
				const f = el.closest('.canvas-frame')!.getBoundingClientRect();
				return {
					x: (r.left + r.right - f.left - f.right) / 2,
					y: (r.top + r.bottom - f.top - f.bottom) / 2,
					width: r.width,
					scrollY,
					scale: visualViewport!.scale
				};
			});
		const before = await state();
		const cdp = await context.newCDPSession(page);
		const points = (dx: number, dy: number, spread: number) =>
			[-1, 1].map((sign, id) => ({
				x: box.x + box.width / 2 + dx + sign * spread,
				y: box.y + box.height * 0.23 + dy,
				id: id + 1
			}));
		// The second finger arrives separately, after the first was reserved for page scroll.
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: points(0, 0, 40).slice(0, 1)
		});
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: points(0, 0, 40)
		});
		for (let i = 1; i <= 8; i++)
			await cdp.send('Input.dispatchTouchEvent', {
				type: 'touchMove',
				touchPoints: points(i * 5, i * 4, 40)
			});
		const pan = await state();
		for (let i = 1; i <= 8; i++)
			await cdp.send('Input.dispatchTouchEvent', {
				type: 'touchMove',
				touchPoints: points(40, 32, 40 + i * 4)
			});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		const pinch = await state();
		expect(pan.x - before.x).toBeCloseTo(40, 0);
		expect(pan.y - before.y).toBeCloseTo(32, 0);
		expect(pinch.width / before.width).toBeCloseTo(1.8, 1);
		expect(pinch.scrollY).toBe(before.scrollY);
		expect(pinch.scale).toBe(before.scale);
		await page.setViewportSize({ width: 820, height: 1180 });
		await expect.poll(async () => (await frame.boundingBox())!.width).toBeGreaterThan(box.width);
		await expect
			.poll(async () => {
				const rotated = await state();
				return Math.max(
					Math.abs(rotated.x - pinch.x),
					Math.abs(rotated.y - pinch.y),
					Math.abs(rotated.width - pinch.width)
				);
			})
			.toBeLessThan(1);
	});
	test('a paper tap deselects even without a pointer click', async ({ page }) => {
		await add(page, 'Clock');
		const more = editor(page).getByRole('button', { name: 'More' });
		await expect(more).toBeVisible();
		const frame = editor(page).locator('.canvas-frame');
		await frame.evaluate((el) => {
			el.scrollIntoView({ block: 'center' });
			el.addEventListener('click', (event) => event.stopImmediatePropagation(), {
				capture: true,
				once: true
			});
		});
		const box = (await frame.boundingBox())!;
		await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.23);
		await expect(more).toHaveCount(0, { timeout: 2000 });
	});
	test('opening view stays centered and fits after rotation', async ({ page }) => {
		await add(page, 'Clock');
		await editor(page).getByRole('button', { name: 'Back to the start' }).tap();
		for (const width of [820, 320]) {
			await page.setViewportSize({ width, height: width === 820 ? 1180 : 568 });
			await expect
				.poll(() =>
					card(page).evaluate((el) => {
						const box = el.getBoundingClientRect();
						const frame = el.closest('.canvas-frame')!.getBoundingClientRect();
						return (
							box.left >= frame.left &&
							box.right <= frame.right &&
							Math.abs(box.left + box.right - frame.left - frame.right) < 2 &&
							Math.abs(box.top + box.bottom - frame.top - frame.bottom) < 2
						);
					})
				)
				.toBe(true);
		}
	});
	test('enters and leaves a card with Done', async ({ page }) => {
		await add(page, 'Clock');
		await card(page).press('Enter');
		const done = editor(page).getByRole('button', { name: 'Done' });
		await expect(done).toBeVisible();
		await shot(page, 'phone-interacting');
		await done.tap();
		await expect(done).toHaveCount(0);
	});
});

test.describe('with a finger', () => {
	test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true });
	test('draws with real touch events', async ({ page, context }) => {
		const strokes = editor(page).locator('g[data-element] path');
		await editor(page).getByRole('button', { name: 'Draw', exact: true }).tap();
		const frame = (await editor(page).locator('.canvas-frame').boundingBox())!;
		const cdp = await context.newCDPSession(page);
		const at = (i: number) => ({
			x: frame.x + 60 + i * 14,
			y: frame.y + frame.height - 90 - (i % 3) * 10,
			id: 1
		});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
		for (let i = 1; i <= 12; i++)
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(strokes.first()).toBeVisible();
		await shot(page, 'touch-draw');
	});
});
