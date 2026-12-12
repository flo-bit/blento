import { expect, test, type Page, type Locator } from '@playwright/test';
import type { Site } from './showcase/catalog.ts';

const button = (root: Page | Locator, name: string) =>
	root.getByRole('button', { name, exact: true });
const device = (page: Page, name: 'Phone' | 'Desktop') =>
	page.getByRole('radio', { name, exact: true }).click();

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(100000);
	const origin = new URL(baseURL!).origin;
	await page.context().routeWebSocket(/.*/, () => {});
	await page.context().route(/^https?:/, (route) => {
		const url = new URL(route.request().url());
		if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
		if (url.pathname === '/art-init')
			return route.fulfill({
				contentType: 'text/html',
				body: '<!doctype html><title>Local draft</title>'
			});
		return route.continue();
	});
});
async function open(page: Page, key: Site) {
	await page.goto('/art-init');
	await page.evaluate(async (key) => {
		const path = '/e2e/showcase/drafts.ts';
		await (await import(path)).prepare(key);
	}, key);
	const response = await page.goto('/edit/try');
	expect(response?.status()).toBe(200);
	await expect(page.locator('[data-atmo-site=editor]')).toBeVisible({ timeout: 45000 });
}

test('hero: opt into a phone position by tap or drag, reset, undo and preview without changing desktop', async ({
	page
}) => {
	await open(page, 'tide');
	const hero = page.locator('[data-story=hero]');
	const img = hero.locator('img');
	await expect(img).toHaveCSS('object-position', '50% 50%');
	await device(page, 'Phone');
	await expect(img).toHaveCSS('object-position', '66% 50%');
	const handle = button(hero, 'Phone text position');
	await handle.click();
	await button(hero, 'Top right').click();
	const feature = hero.locator('.story-feature');
	await expect(feature).toHaveAttribute('data-placement', 'start');
	await expect(hero.locator('.copy')).toHaveCSS('text-align', 'right');
	await handle.click();
	await button(hero, 'Use shared').click();
	await expect(feature).toHaveAttribute('data-placement', 'end');
	await handle.scrollIntoViewIfNeeded();
	const box = (await feature.boundingBox())!;
	await handle.hover();
	await page.mouse.down();
	await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 5 });
	await page.mouse.up();
	await expect(feature).toHaveAttribute('data-phone-position', '4');
	await button(page, 'Undo').click();
	await expect(feature).not.toHaveAttribute('data-phone-position', /.+/);
	await button(page, 'Redo').click();
	await expect(feature).toHaveAttribute('data-phone-position', '4');
	await button(hero, 'Crop image').click();
	await expect(button(hero, 'Phone only')).toHaveAttribute('aria-pressed', 'true');
	await button(hero, 'Reposition image').press('ArrowLeft');
	await expect(img).not.toHaveCSS('object-position', '66% 50%');
	await button(hero, 'Done').click();
	await button(page, 'Saved in this browser').waitFor();
	await page.reload();
	await button(page, 'Preview').click({ timeout: 45000 });
	await expect(img).toHaveCSS('object-position', '50% 50%');
	await expect(feature).toHaveAttribute('data-placement', 'end');
	await device(page, 'Phone');
	await expect(feature).toHaveAttribute('data-placement', 'center');
	await expect(img).not.toHaveCSS('object-position', '50% 50%');
	await expect(hero.getByRole('button')).toHaveCount(0);
});

test('split: shared by default, independent crop and replacement with Undo', async ({ page }) => {
	await open(page, 'court');
	const split = page.locator('[data-story=split]');
	const img = split.locator('img');
	await expect(split.locator('.media')).toHaveCSS('border-radius', '0px');
	await device(page, 'Phone');
	await button(split, 'Crop image').click();
	const zoom = split.getByRole('slider', { name: 'Zoom' });
	const toggle = button(split, 'Phone only');
	await expect(toggle).toHaveAttribute('aria-pressed', 'false');
	await zoom.fill('145');
	await toggle.click();
	await zoom.fill('200');
	await expect(img).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await toggle.click();
	await expect(zoom).toHaveValue('145');
	await button(page, 'Undo').click();
	await expect(zoom).toHaveValue('200');
	await zoom.press('Escape');
	await expect(zoom).toHaveCount(0);
	await device(page, 'Desktop');
	await expect(img).toHaveCSS('transform', 'matrix(1.45, 0, 0, 1.45, 0, 0)');
	await device(page, 'Phone');
	const dialog = page.waitForEvent('filechooser');
	await button(split, 'Replace photo').click();
	await (
		await dialog
	).setFiles({
		name: 'new.svg',
		mimeType: 'image/svg+xml',
		buffer: Buffer.from(
			'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="50"/></svg>'
		)
	});
	await expect(img).toHaveCSS('transform', 'none');
	await button(page, 'Undo').click();
	await expect(img).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await button(page, 'Preview').click();
	await expect(split.locator('.media')).toHaveCSS('border-radius', '0px');
});

test('explicit section corners also clip each gallery picture', async ({ page }) => {
	await open(page, 'court');
	const image = page.locator('.picture').first();
	await expect(image).toHaveCSS('border-radius', '0px');
	await button(page, 'Gallery, section settings').click();
	const style = page
		.getByRole('dialog')
		.locator('details')
		.filter({ hasText: 'Section style' })
		.first();
	await style.locator('summary').first().click();
	await style.getByLabel('Background', { exact: true }).selectOption('plain');
	const corners = style.getByText('Rounded corners', { exact: true });
	await corners.click();
	await expect(image).toHaveCSS('border-radius', '12px');
	await corners.click();
	await expect(image).toHaveCSS('border-radius', '0px');
	await page.keyboard.press('Escape');
	await button(page, 'Undo').click();
	await button(page, 'Preview').click();
	await expect(image).toHaveCSS('border-radius', '12px');
});

test('320px: small collage lettering is flagged without moving tools', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 780 });
	await open(page, 'port');
	const tools = page.locator('[data-layer-tools]');
	const height = await tools.evaluate((el) => el.clientHeight);
	await page.getByRole('combobox', { name: 'Select layer' }).selectOption({ index: 1 });
	await expect(tools.getByRole('status')).toContainText('Small on phone');
	expect(await tools.evaluate((el) => el.clientHeight)).toBe(height);
});
test('320px: reduced motion marquee is keyboard scrollable', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 780 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, 'pear');
	await button(page, 'Preview').click();
	const belt = page.getByRole('region', { name: 'Marquee, scroll horizontally' });
	await expect(belt).toBeVisible();
	await belt.focus();
	await belt.press('End');
	await expect.poll(() => belt.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
	await expect(page.locator('.marquee .repeat')).toHaveCount(1);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
