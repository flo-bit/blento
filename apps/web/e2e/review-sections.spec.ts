import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Sections/ }).click({ timeout: 45000 });
	await button(page, 'Start editing').click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
});

test('a narrow Grid shows and edits phone cells on desktop and reserves their height in Preview', async ({
	page
}) => {
	const grid = page.locator('[data-section=grid]');
	const grip = button(page, 'Resize Grid section from right');
	await button(page, 'Add a card').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Link', exact: true }).click();
	await dialog.getByLabel('URL').fill('example.org');
	await dialog.getByLabel('Title').fill('Garden');
	await button(page, 'Add link').click();
	const card = grid.locator('[data-node]');
	const fraction = () =>
		card.evaluate((el) => (el.offsetWidth + 2 * el.offsetLeft) / el.parentElement!.clientWidth);
	await expect.poll(fraction).toBeCloseTo(0.25, 2);
	await grip.press('Home');
	await expect.poll(fraction).toBeCloseTo(0.5, 2);
	await expect(page.getByRole('radio', { name: 'Desktop' })).toBeChecked();
	await card.press('Shift+ArrowDown');
	await expect.poll(() => card.evaluate((el) => el.offsetHeight > el.offsetWidth)).toBe(true);
	await button(page, 'Preview').click();
	const preview = page.locator('.grid-card').first();
	await expect(preview).toBeVisible();
	await expect
		.poll(() =>
			preview.evaluate((el) => {
				const spacer = el.parentElement!.lastElementChild!;
				return Math.abs(
					spacer.getBoundingClientRect().height - el.getBoundingClientRect().height - 24
				);
			})
		)
		.toBeLessThan(2);
	await button(page, 'Edit').click();
	await grip.press('ArrowRight');
	await expect.poll(fraction).toBeCloseTo(0.25, 2);
});

test('side grips preview continuously around a fixed center, cancel and commit once', async ({
	page
}) => {
	const grip = button(page, 'Resize Grid section from right');
	const grid = page.locator('[data-section=grid]');
	const frame = page.locator('.section-frame').filter({ has: grid });
	await grip.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	const box = (await grip.boundingBox())!;
	const initial = (await grid.boundingBox())!;
	for (const cancel of [true, false]) {
		const x = box.x + box.width / 2;
		const y = box.y + box.height / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		for (const dx of [45, 114]) {
			await page.mouse.move(x - dx, y, { steps: 5 });
			const live = (await grid.boundingBox())!;
			expect(live.x).toBeCloseTo(initial.x + dx, 0);
			expect(live.width).toBeCloseTo(initial.width - 2 * dx, 0);
			expect((await grip.boundingBox())!.y).toBeCloseTo(box.y, 0);
			await expect(frame).not.toHaveAttribute('data-width');
		}
		if (cancel) await page.keyboard.press('Escape');
		await page.mouse.up();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(frame).not.toHaveAttribute('data-resizing-section');
		if (cancel) expect(await grid.boundingBox()).toEqual(initial);
	}
	await expect(frame).toHaveAttribute('data-width', 'narrow');
	await button(page, 'Undo').click();
	await expect(frame).not.toHaveAttribute('data-width');
	await button(page, 'Redo').click();
	await button(page, 'Resize Grid section from left').press('ArrowLeft');
	await expect(frame).toHaveAttribute('data-width', 'normal');
	await grip.press('End');
	await expect(frame).toHaveAttribute('data-width', 'full');
	await grip.click();
	await page.getByLabel('Width', { exact: true }).selectOption('auto');
	await expect(frame).not.toHaveAttribute('data-width');
});

test('only section types in the picker; selection stays put and reordering respects reduced motion', async ({
	page
}) => {
	await expect(button(page, 'Edit grid')).toHaveCount(1);
	await expect(button(page, 'Edit text')).toHaveCount(1);
	const insert = button(page, 'New section after Text');
	await expect(insert).toHaveAccessibleName('New section after Text');
	await insert.click();
	const list = page.locator('[data-section-browser]');
	await expect(list).toBeVisible();
	await expect(list.getByRole('button', { name: /Stickers|Live list/ })).toHaveCount(0);
	for (const word of ['sticker', 'live list']) {
		await page.getByLabel('Search sections').fill(word);
		await expect(list.locator('[data-tile]')).toHaveCount(0);
	}
	await page.keyboard.press('Escape');
	const first = page.locator('[data-section]').first();
	const move = button(page, 'Edit grid');
	await move.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	const initial = await first.boundingBox();
	await button(page, 'Edit text').focus();
	await move.focus();
	expect(await first.boundingBox()).toEqual(initial);
	await page.evaluate(() => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (...args) {
			if (this.matches('.section-frame')) this.setAttribute('data-moved', '');
			return animate.apply(this, args);
		};
	});
	const start = (await move.boundingBox())!;
	await page.mouse.move(start.x + 10, start.y + 10);
	await page.mouse.down();
	await page.mouse.move(start.x + 10, initial!.y, { steps: 8 });
	await page.mouse.up();
	await expect(first).toHaveAttribute('data-section', 'grid');
	await expect(page.locator('.section-frame[data-moved]')).toHaveCount(2);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page
		.locator('[data-moved]')
		.evaluateAll((els) => els.forEach((el) => el.removeAttribute('data-moved')));
	await move.press('ArrowDown');
	await expect(first).toHaveAttribute('data-section', 'intro');
	await expect(move).toBeFocused();
	await expect(page.locator('[data-moved]')).toHaveCount(0);
});

test.describe('small touch screen', () => {
	test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, colorScheme: 'dark' });
	test('resize by touch, recover a hidden section and retain its legacy name', async ({
		page
	}, info) => {
		await page.locator('[data-guest-draft="saved"]').waitFor({ state: 'attached' });
		await page.evaluate(
			() =>
				new Promise<void>((resolve, reject) => {
					const open = indexedDB.open('atmo-page-trial');
					open.onsuccess = () => {
						const tx = open.result.transaction('local', 'readwrite');
						const store = tx.objectStore('local');
						const draft = store.get('draft');
						draft.onsuccess = () => {
							const grid = draft.result.doc.pages[0].value.sections.find(
								(s: { id: string }) => s.id === 'grid'
							);
							grid.style = { ...grid.style, section: { name: 'Legacy', hidden: true } };
							store.put(draft.result, 'draft');
						};
						tx.oncomplete = () => {
							open.result.close();
							resolve();
						};
						tx.onabort = () => reject(tx.error);
					};
				})
		);
		await page.reload();
		await button(page, 'More actions for Legacy').tap({ timeout: 30000 });
		const show = page.getByRole('menuitem', { name: 'Show on site' });
		await show.tap();
		await expect(show).toHaveCount(0);
		const grip = button(page, 'Resize Legacy section from left');
		await grip.evaluate((el) => el.scrollIntoView({ block: 'center' }));
		const box = (await grip.boundingBox())!;
		const cdp = await page.context().newCDPSession(page);
		const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0) =>
			cdp.send('Input.dispatchTouchEvent', {
				type,
				touchPoints:
					type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 }]
			});
		await touch('touchStart');
		await touch('touchMove', 30);
		await touch('touchEnd');
		const frame = page.locator('.section-frame').filter({ has: grip });
		await expect(frame).toHaveAttribute('data-width', 'narrow');
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await page.screenshot({ path: info.outputPath('narrow.png') });
		await grip.tap();
		await page.getByLabel('Width', { exact: true }).selectOption('full');
		await expect(frame).toHaveAttribute('data-width', 'full');
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			320
		);
	});
});
