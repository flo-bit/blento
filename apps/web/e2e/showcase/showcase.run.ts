import { test, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalog, type Site } from './catalog.ts';
import { gallery } from './gallery.ts';
const origin = 'http://127.0.0.1:5199';
const directory = resolve('../../../../planning/editor-showcase-2026-12-12');
const edit = process.env.SHOWCASE_EDIT;
const sites = Object.keys(catalog) as Site[];
if (edit && !sites.includes(edit as Site)) throw Error(`Choose ${sites.join(', ')}`);
for (const key of sites) {
	if (edit && key !== edit) continue;
	test(`guest: ${key}`, async ({ browser }) => {
		test.setTimeout(edit ? 0 : 100000);
		await mkdir(directory, { recursive: true });
		const context = await browser.newContext({
			viewport: { width: 1360, height: 940 },
			reducedMotion: 'reduce',
			serviceWorkers: 'block'
		});
		try {
			// Never connect a live-reload socket: a concurrent save can reset Preview.
			await context.routeWebSocket(/.*/, () => {});
			await context.route(/^https?:/, async (route) => {
				const req = route.request(),
					url = new URL(req.url());
				if (url.origin !== origin || req.method() !== 'GET') return route.abort();
				if (url.pathname === '/showcase-init')
					return route.fulfill({
						contentType: 'text/html',
						body: '<!doctype html><title>Preparing isolated guest</title>'
					});
				if (key === 'press' && url.pathname === '/src/routes/edit/try/+page.svelte')
					return route.fulfill({
						contentType: 'text/javascript',
						body: `export {default} from '/e2e/showcase/Journal.svelte'`
					});
				return route.continue();
			});
			const page = await context.newPage();
			const errors: string[] = [];
			page.on('pageerror', (e) => {
				errors.push(e.message);
				console.error(e.message);
			});
			page.on('response', (response) => {
				if (response.status() >= 400) console.warn(response.status(), response.url());
			});
			await page.goto(origin + '/showcase-init');
			const draft = await page.evaluate(async (key) => {
				const path = '/e2e/showcase/drafts.ts';
				return (await import(path)).prepare(key);
			}, key);
			const response = await page.goto(origin + '/edit/try');
			expect(response?.status(), 'Guest server GET /edit/try').toBe(200);
			await expect(page.locator('[data-atmo-site=editor]')).toBeVisible({ timeout: 45000 });
			await expect(page.locator('[data-section]')).toHaveCount(draft.sections);
			if (edit) {
				console.log('This is a disposable guest. Close the tab to finish.');
				await page.waitForEvent('close', { timeout: 0 });
				return;
			}
			await page.getByRole('button', { name: 'Preview', exact: true }).click();
			const preview = page.locator('[data-preview]');
			await expect(preview).toBeVisible();
			if (key === 'press') await expect(preview.locator('article')).toHaveCount(4);
			await expect(preview.locator('img[src^="blob:"]')).toHaveCount(draft.files);
			for (const width of [1360, 390, 320]) {
				await page.setViewportSize({ width, height: width === 1360 ? 940 : 800 });
				await page.mouse.move(0, 0);
				await page.evaluate(async () => {
					window.scrollTo(0, 0);
					await document.fonts.ready;
				});
				// Let the responsive editor switch devices, then load any lazy gallery rows.
				await page.waitForTimeout(380);
				await preview.evaluate(async (root) => {
					for (const image of root.querySelectorAll('img')) {
						image.scrollIntoView({ block: 'center' });
						await image.decode();
					}
					window.scrollTo(0, 0);
					await document.fonts.ready;
				});
				await page.waitForTimeout(170);
				await expect
					.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
					.toBeLessThanOrEqual(width);
				await page.screenshot({
					path: `${directory}/${key}-${width}.png`,
					fullPage: true,
					animations: 'disabled'
				});
			}
			await page.getByRole('button', { name: 'Edit', exact: true }).click();
			await expect(page.locator('[data-section]')).toHaveCount(draft.sections);
			if (key === 'tide') {
				const title = page.getByRole('textbox', { name: 'Hero title', exact: true });
				await title.fill('High water');
				await title.blur();
				await page.getByRole('button', { name: 'Undo', exact: true }).click();
				await expect(title).toHaveValue('Salt air');
			}
			expect(errors).toEqual([]);
		} finally {
			await context.close();
		}
	});
}
if (!edit)
	test('review gallery', async ({ page }) => {
		await page.context().route(/^https?:/, (route) => route.abort());
		const index = `${directory}/index.html`;
		await writeFile(index, gallery());
		await page.goto(pathToFileURL(index).href);
		await page.evaluate(async () =>
			Promise.all([...document.images].map((image) => image.decode()))
		);
		await page.getByRole('button', { name: '320 px' }).click();
		await page.locator('.open').first().click();
		await expect(page.getByRole('dialog')).toHaveAccessibleName(catalog.tide[0]);
		await page.keyboard.press('ArrowLeft');
		await expect(page.getByRole('dialog')).toHaveAccessibleName(catalog.press[0]);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toHaveCount(0);
	});
