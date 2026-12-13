import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Crop image' });

async function photo(page: Page, label: string) {
	const chooser = page.waitForEvent('filechooser');
	await button(page, label).click();
	await (await chooser).setFiles('static/home/up.webp');
}

test.beforeEach(async ({ page, baseURL }) => {
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		return request.method() === 'GET' &&
			url.origin === new URL(baseURL!).origin &&
			!url.pathname.startsWith('/api/')
			? route.continue()
			: route.abort();
	});
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
});

test.describe('Compact header', () => {
	test.use({
		viewport: { width: 320, height: 568 },
		isMobile: true,
		hasTouch: true,
		colorScheme: 'dark',
		reducedMotion: 'reduce'
	});
	test('corner actions, cancel, pinch and a single undo across reloadable edits', async ({
		page
	}) => {
		await page.getByRole('button', { name: /^Several pages/ }).tap();
		await button(page, 'Start editing').tap();
		await button(page, 'Profile layout').tap();
		await page.getByRole('radio', { name: 'Compact', exact: true }).tap();
		await page.keyboard.press('Escape');
		await photo(page, 'Change site picture');
		const avatar = page.locator('[data-profile] img');
		await expect(avatar).toBeVisible();
		const source = await avatar.getAttribute('src');
		const crop = button(page, 'Crop image');
		const corner = (await crop.boundingBox())!;
		const replace = (await button(page, 'Change site picture')
			.locator('span')
			.last()
			.boundingBox())!;
		expect((await avatar.boundingBox())!.width).toBeLessThan(60);
		expect(corner.x + corner.width).toBeLessThan(replace.x);
		await expect(crop).toBeInViewport({ ratio: 1 });
		const initial = await avatar.evaluate((el) => getComputedStyle(el).transform);
		await crop.tap();
		const view = button(page, 'Reposition image');
		const zoom = dialog(page).getByRole('slider');
		await expect(view).toBeFocused();
		await expect(dialog(page).locator('img')).toHaveAttribute('src', source!);
		await zoom.fill('250');
		await view.press('ArrowDown');
		await button(page, 'Reset').tap();
		await expect(zoom).toHaveValue('100');
		await zoom.fill('175');
		await zoom.press('Escape');
		await expect(crop).toBeFocused();
		await expect(avatar).toHaveCSS('transform', initial);
		await crop.tap();
		const box = (await view.boundingBox())!;
		expect(box.width).toBeGreaterThan(220);
		await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
		const cdp = await page.context().newCDPSession(page);
		for (const offset of [24, 36, 48])
			await cdp.send('Input.dispatchTouchEvent', {
				type: offset === 24 ? 'touchStart' : 'touchMove',
				touchPoints: [-1, 1].map((sign) => ({
					x: box.x + box.width / 2 + sign * offset,
					y: box.y + box.height / 2
				}))
			});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(zoom).toHaveValue('200');
		await view.press('ArrowRight');
		await button(page, 'Done').tap();
		await expect(avatar).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		await expect(avatar).not.toHaveCSS('object-position', '50% 50%');
		await button(page, 'Undo').tap();
		await expect(avatar).toHaveCSS('transform', initial);
		await expect(avatar).toHaveAttribute('src', source!);
		await button(page, 'Redo').tap();
		await page.setViewportSize({ width: 1280, height: 740 });
		await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
		await page.reload();
		await expect(avatar).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)', { timeout: 60000 });
	});
});

test('link inset uses its own frame, not the card or favicon', async ({ page }) => {
	await button(page, 'Start editing').click();
	await button(page, 'Add a card').click();
	const settings = page.getByRole('dialog');
	await settings.getByRole('button', { name: 'Link', exact: true }).click();
	await settings.getByLabel('URL').fill('example.com');
	await settings.getByLabel('Title').fill('Photos');
	await button(page, 'Add link').click();
	await page.locator('[data-node] [data-settings-button]').click();
	await photo(page, 'Add preview image');
	await page.keyboard.press('Escape');
	const card = page.locator('[data-node][aria-label=Link]');
	const image = card.locator('.link-image img');
	for (let i = 0; i < 5 && !(await image.isVisible()); i++) await card.press('Shift+ArrowDown');
	await expect(image).toBeVisible();
	const box = (await image.boundingBox())!;
	await button(page, 'Crop image').click();
	const view = button(page, 'Reposition image');
	const frame = (await view.boundingBox())!;
	expect(frame.width).toBeGreaterThan(box.width);
	expect(frame.width / frame.height).toBeCloseTo(box.width / box.height, 1);
	await dialog(page).getByRole('slider').fill('175');
	await view.press('ArrowDown');
	await button(page, 'Done').click();
	await expect(image).toHaveCSS('transform', 'matrix(1.75, 0, 0, 1.75, 0, 0)');
	await expect(image).not.toHaveCSS('object-position', '50% 50%');
});

test('small rotated Studio layer keeps its angle, aspect and pose', async ({ page }) => {
	await button(page, 'Start editing').click();
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	const search = page.getByRole('searchbox', { name: 'Search sections' });
	await search.fill('Collage');
	await search.press('Enter');
	await photo(page, 'Photo');
	const layer = button(page, 'photo layer 1');
	await layer.scrollIntoViewIfNeeded();
	await button(page, 'Layer details').click();
	await page.getByLabel('Width (%)').fill('10');
	await page.getByLabel('Angle (°)').fill('90');
	await page.getByLabel('Angle (°)').press('Tab');
	await page.keyboard.press('Escape');
	await expect(layer).toHaveAttribute('style', /rotate\(90deg\)/);
	const pose = await layer.getAttribute('style');
	const image = layer.locator('img');
	const original = (await image.boundingBox())!;
	await button(page, 'Crop image').click();
	await dialog(page).getByRole('slider').fill('200');
	const view = button(page, 'Reposition image');
	const box = (await view.boundingBox())!;
	expect(box.width).toBeGreaterThan(original.width);
	expect(box.width / box.height).toBeCloseTo(original.width / original.height, 1);
	await view.press('ArrowRight');
	await button(page, 'Done').click();
	await expect(layer).toHaveAttribute('style', pose!);
	await expect(image).toHaveCSS('object-position', /^50% (?!50%)/);
	await button(page, 'Undo').click();
	await expect(image).toHaveCSS('transform', 'none');
	await expect(layer).toHaveAttribute('style', pose!);
});
