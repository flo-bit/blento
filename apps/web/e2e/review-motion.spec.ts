import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cards = (page: Page) => page.locator('[data-node][data-sticker-card]');
async function add(page: Page, name: string) {
	await page.locator('[data-plus]').click();
	await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}

// Record starts, not samples taken at a particular frame rate.
async function motions(page: Page) {
	return page.evaluate(async () => {
		await new Promise(requestAnimationFrame);
		const ids = document.body.dataset.motions?.split(' ').filter(Boolean) ?? [];
		delete document.body.dataset.motions;
		return ids;
	});
}

test.beforeEach(async ({ page, baseURL }) => {
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === baseURL
			? route.continue()
			: route.abort()
	);
	await page.addInitScript(() => {
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (...args) {
			const animation = animate.apply(this, args);
			if (animation.id.startsWith('card-')) {
				document.body.dataset.motions = `${document.body.dataset.motions ?? ''} ${animation.id}`;
			}
			return animation;
		};
	});
	await page.goto('/edit/try');
});

for (const reduced of [false, true]) {
	test(`grid focus, movement, deletion and history (reduced: ${reduced})`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
		await start(page, 'Grid');
		await add(page, 'Clock');
		const clock = cards(page).first();
		await expect(clock).toBeFocused();
		if (reduced) await expect(clock).toHaveCSS('transition-property', 'none');
		else await expect(clock).not.toHaveCSS('transition-property', 'all');
		expect(await motions(page)).toEqual(reduced ? [] : ['card-add']);
		const left = () => clock.evaluate((el) => (el as HTMLElement).offsetLeft);
		const home = await left();
		await clock.press('ArrowRight');
		await expect.poll(left).toBeGreaterThan(home);
		await page.keyboard.press('ControlOrMeta+z');
		await expect.poll(left).toBe(home);
		await page.keyboard.press('ControlOrMeta+Shift+z');
		await expect.poll(left).toBeGreaterThan(home);
		if (reduced) expect(await motions(page)).toEqual([]);
		else expect(await motions(page)).toContain('card-move');
		await clock.press('Delete');
		await expect(clock).toHaveCount(0);
		expect(await motions(page)).toEqual(reduced ? [] : ['card-remove']);
		await page.keyboard.press('ControlOrMeta+z');
		await expect(clock).toHaveCount(1);
		expect(await motions(page)).toEqual(reduced ? [] : ['card-add']);
		await clock.hover();
		await clock.getByRole('button', { name: 'Change timezone' }).click();
		const panel = page.getByRole('dialog');
		await expect(panel).toHaveAttribute('data-editor-popover', 'center');
		await expect(panel).toHaveCSS('animation-duration', reduced ? '0s' : '0.14s');
		await page.keyboard.press('Escape');
		await button(page, 'Preview').click();
		await button(page, 'Edit').click();
		await expect(clock).toBeVisible();
		expect(await motions(page)).toEqual([]);
	});
}

test('list editing stays immediate and only structural edits move the neighbors', async ({
	page
}) => {
	await start(page, 'List');
	for (const name of ['First', 'Second']) {
		await add(page, 'Text');
		const field = cards(page).last().getByRole('textbox');
		await expect(field).toBeFocused();
		expect(await motions(page)).toContain('card-add');
		await page.keyboard.type(name);
		await expect(field).toHaveText(name);
		await page.keyboard.press('Escape');
		expect(await motions(page)).toEqual([]);
	}
	await cards(page).last().press('ArrowUp');
	await expect(cards(page).first()).toContainText('Second');
	expect(await motions(page)).toEqual(['card-move', 'card-move']);
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((a) => a.id === 'card-move')
				.map((a) => a.finished)
		)
	);
	await cards(page).first().press('Delete');
	await expect(cards(page)).toHaveCount(1);
	await expect(cards(page)).toContainText('First');
	expect(await motions(page)).toEqual(['card-move', 'card-remove']);
});

test('a live drag stays under the pointer and commits a single move', async ({ page }) => {
	await start(page, 'Grid');
	await add(page, 'Clock');
	const clock = cards(page).first();
	await clock.hover();
	const box = (await clock.boundingBox())!;
	const left = () => clock.evaluate((el) => (el as HTMLElement).offsetLeft);
	const home = await left();
	await motions(page);
	await page.mouse.move(box.x + 45, box.y + 45);
	await page.mouse.down();
	await page.mouse.move(box.x + 330, box.y + 45, { steps: 6 });
	await expect.poll(left).toBeGreaterThan(home);
	await page.mouse.up();
	expect(await motions(page)).toEqual([]);
	await button(page, 'Undo').click();
	await expect.poll(left).toBe(home);
	expect(await motions(page)).toContain('card-move');
});

test.describe('phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	for (const reduced of [false, true]) {
		test(`first card and bottom sheet (reduced: ${reduced})`, async ({ page }) => {
			await page.emulateMedia({
				reducedMotion: reduced ? 'reduce' : 'no-preference',
				colorScheme: 'dark'
			});
			await start(page);
			await page.locator('[data-plus]').tap();
			await button(page, 'Clock').tap();
			const clock = cards(page).first();
			await expect(clock).toBeVisible();
			expect(await motions(page)).toEqual(reduced ? [] : ['card-add']);
			await clock.locator('[data-settings-button]').tap();
			const sheet = page.getByRole('dialog');
			await expect(sheet).toBeVisible();
			await expect(sheet).not.toHaveAttribute('data-editor-popover');
			await expect(sheet).toHaveCSS('bottom', '0px');
			await button(page, 'Close dialog').tap();
			await expect(clock).toBeFocused();
			await clock.locator('[data-remove]').tap();
			await expect(clock).toHaveCount(0);
			expect(await motions(page)).toEqual(reduced ? [] : ['card-remove']);
			await page.locator('.editor-header').getByRole('button', { name: 'Undo' }).tap();
			await expect(clock).toBeVisible();
			expect(await motions(page)).toEqual(reduced ? [] : ['card-add']);
		});
	}
});
