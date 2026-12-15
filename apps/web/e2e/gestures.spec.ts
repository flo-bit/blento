import { test, expect, type Locator, type Page } from '@playwright/test';
const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const undoKey = 'ControlOrMeta+z';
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
const center = async (target: Locator) => {
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const left = async (target: Locator) => Math.round((await target.boundingBox())!.x);
async function addLink(page: Page, url: string) {
	await b(page, 'Add link').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('URL').fill(url);
	await dialog.getByLabel('URL').press('Enter');
	await expect(dialog).toHaveCount(0);
}

test('a held grid card ignores undo, Escape puts it back and a finished drag is one step', async ({
	page
}) => {
	await page.setViewportSize({ width: 1200, height: 800 });
	await b(page, 'Start editing').click();
	await b(page, 'Add').click();
	await b(page, 'Card').click();
	await b(page, 'Clock').click();
	const clock = page.locator('[data-node][aria-label=Clock]');
	await expect(clock).toBeVisible();
	const undo = b(page, 'Undo');
	const redo = b(page, 'Redo');
	const home = await left(clock);
	const from = await center(clock);
	const drag = async () => {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + 320, from.y + 10, { steps: 8 });
		await expect.poll(() => left(clock)).toBeGreaterThan(home + 150);
	};
	await drag();
	// History stays as it was while the card is held: the Clock is not un-added under the pointer.
	await page.keyboard.press(undoKey);
	await expect(clock).toBeVisible();
	await expect(redo).toBeDisabled();
	await expect.poll(() => left(clock)).toBeGreaterThan(home + 150);
	await page.keyboard.press('Escape');
	await expect.poll(() => left(clock)).toBe(home);
	// The release after Escape is not a click on whatever is under the pointer.
	await page.mouse.up();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(redo).toBeDisabled();
	await expect.poll(() => left(clock)).toBe(home);

	await drag();
	await page.mouse.up();
	// The lifted card settles back to its size before its place is read.
	await expect(clock).not.toHaveClass(/cursor-grabbing/);
	await page.waitForTimeout(250);
	const moved = await left(clock);
	expect(moved).toBeGreaterThan(home + 150);
	await undo.click();
	await expect.poll(() => left(clock)).toBe(home);
	await expect(clock).toBeVisible();
	await redo.click();
	await expect.poll(() => left(clock)).toBe(moved);
});

test('a held List row ignores undo, Escape puts it back and a finished drag is one step', async ({
	page
}) => {
	await page.setViewportSize({ width: 1200, height: 800 });
	await page.getByRole('button', { name: /^Links/ }).click();
	await b(page, 'Start editing').click();
	for (const url of ['one.example', 'two.example', 'three.example']) await addLink(page, url);
	const rows = page.locator('[data-list-rows] > [data-row]');
	await expect(rows).toHaveCount(3);
	const order = () =>
		rows.evaluateAll((list) => list.map((row) => row.textContent?.match(/\w+\.example/)?.[0]));
	const initial = ['one.example', 'two.example', 'three.example'];
	const moved = ['two.example', 'three.example', 'one.example'];
	const grip = rows.first().locator('> button');
	await rows.first().hover();
	const from = await center(grip);
	const to = (await center(rows.nth(2))).y + 20;
	const drag = async () => {
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x, to, { steps: 10 });
		await expect.poll(order).toEqual(moved);
	};
	await drag();
	await page.keyboard.press(undoKey);
	await expect(rows).toHaveCount(3);
	await expect.poll(order).toEqual(moved);
	await page.keyboard.press('Escape');
	await expect.poll(order).toEqual(initial);
	await page.mouse.up();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(b(page, 'Redo')).toBeDisabled();
	// The rows glide back before the grip can be taken again.
	await expect.poll(async () => Math.round((await center(grip)).y)).toBe(Math.round(from.y));

	await drag();
	await page.mouse.up();
	await expect.poll(order).toEqual(moved);
	await b(page, 'Undo').click();
	await expect.poll(order).toEqual(initial);
	await expect(rows).toHaveCount(3);
	await b(page, 'Redo').click();
	await expect.poll(order).toEqual(moved);
});

test.describe('phone', () => {
	test.use({
		viewport: { width: 390, height: 844 },
		hasTouch: true,
		isMobile: true,
		colorScheme: 'dark'
	});
	test('settings keep the card above the sheet and give the page back on close', async ({
		page
	}, info) => {
		await page.getByRole('button', { name: /^Links/ }).tap();
		await b(page, 'Start editing').tap();
		for (const url of ['one.example', 'two.example', 'three.example', 'four.example']) {
			await b(page, 'Add link').tap();
			const dialog = page.getByRole('dialog');
			await dialog.getByLabel('URL').fill(url);
			await dialog.getByLabel('URL').press('Enter');
			await expect(dialog).toHaveCount(0);
		}
		const last = page.locator('[data-list-rows] [data-node]').last();
		await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
		const height = await page.evaluate(() => document.documentElement.scrollHeight);
		await last.tap({ position: { x: 150, y: 28 } });
		const settings = last.locator('[data-settings-button]');
		// The drawn control is 32px; a finger a little outside its outer edge still reaches it.
		const dot = (await settings.boundingBox())!;
		await page.touchscreen.tap(dot.x + dot.width + 5, dot.y - 5);
		const sheet = page.getByRole('dialog');
		await expect(sheet).toBeVisible();
		await expect
			.poll(async () => {
				const card = (await last.boundingBox())!;
				const panel = (await sheet.boundingBox())!;
				return card.y >= 56 && card.y + card.height <= panel.y;
			})
			.toBe(true);
		await page.screenshot({ path: info.outputPath('sheet.png') });
		// Close stays reachable however far the sheet has scrolled.
		await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
		await expect(b(page, 'Close dialog')).toBeInViewport({ ratio: 1 });
		await b(page, 'Close dialog').tap();
		await expect(sheet).toHaveCount(0);
		await expect(last).toBeFocused();
		await expect
			.poll(() =>
				page.evaluate(() => [
					document.documentElement.style.paddingBottom,
					document.documentElement.scrollHeight
				])
			)
			.toEqual(['', height]);
		// The selected row's controls sit above the section's width grip.
		await expect
			.poll(() =>
				settings.evaluate((el) => {
					const r = el.getBoundingClientRect();
					return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
				})
			)
			.toBe(true);
	});
});
