import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';

// MAP_SHOTS opts into a real, user-initiated rendering of each style. Otherwise
// exercise the whole WebGL capture and local draft path with an offline source.
const shots = process.env.MAP_SHOTS;
const berlin = { lat: '52.517', lon: '13.39', zoom: 11, label: 'Berlin, Germany', name: 'Berlin' };
const offline = {
	version: 8,
	sources: {
		test: {
			type: 'geojson',
			data: {
				type: 'Feature',
				properties: {},
				geometry: {
					type: 'LineString',
					coordinates: [
						[13.25, 52.46],
						[13.55, 52.59]
					]
				}
			}
		}
	},
	layers: [
		{ id: 'paper', type: 'background', paint: { 'background-color': '#eee' } },
		{ id: 'road', type: 'line', source: 'test', paint: { 'line-color': '#333', 'line-width': 12 } }
	]
};

test.use({ hasTouch: true, reducedMotion: 'reduce' });

test('hydrates the server image in place without workers, tiles or a map canvas', async ({
	page,
	baseURL
}) => {
	const { settings, body } = JSON.parse(
		readFileSync('src/lib/page-editor/__snapshots__/map-hydrate.snap', 'utf8')
	);
	const tiles: string[] = [];
	const warnings: string[] = [];
	page.on('pageerror', (error) => warnings.push(error.stack ?? error.message));
	page.on('console', (message) => {
		if (/hydration/i.test(message.text())) warnings.push(message.text());
	});
	await page.route('**/*', (route) => {
		const url = new URL(route.request().url());
		if (url.hostname === 'cdn.example')
			return route.fulfill({
				contentType: 'image/png',
				body: Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
					'base64'
				)
			});
		if (url.hostname === 'tiles.openfreemap.org') tiles.push(url.pathname);
		if (url.origin !== new URL(baseURL!).origin) return route.abort();
		if (url.pathname === '/map-hydration')
			return route.fulfill({
				contentType: 'text/html',
				body: `<main data-settings='${JSON.stringify(settings)}'>${body}</main><script type="module" src="/e2e/fixtures/map-hydrate.ts"></script>`
			});
		return route.continue();
	});
	// The standalone fixture does not need Vite's live reload socket.
	await page.routeWebSocket('**/*', () => {});
	await page.goto('/map-hydration');
	expect(warnings).toEqual([]);
	await expect(page.locator('main')).toHaveAttribute('data-hydrated', 'true');
	await expect(page.locator('img[data-map-snapshot]')).toHaveCount(1);
	await expect(page.locator('canvas')).toHaveCount(0);
	expect(page.workers()).toHaveLength(0);
	expect(tiles).toEqual([]);
	expect(warnings).toEqual([]);
});
for (const look of shots ? ['Standard', 'Watercolor'] : ['Standard']) {
	test(`${look} snapshot persists and only opens WebGL on demand`, async ({ page, baseURL }) => {
		const origin = new URL(baseURL!).origin;
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const tiles: string[] = [];
		await page.route('**/*', (route) => {
			const request = route.request();
			const url = new URL(request.url());
			if (url.origin === origin && url.pathname === '/api/geocoding')
				return route.fulfill({ json: { place: berlin } });
			if (request.method() !== 'GET') return route.abort();
			if (url.origin === origin) return route.continue();
			if (url.origin === 'https://tiles.openfreemap.org') {
				tiles.push(url.pathname);
				if (shots) return route.continue();
				if (url.pathname === '/styles/liberty') return route.fulfill({ json: offline });
			}
			return route.abort();
		});
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const image = page.locator('img[data-map-snapshot]');
		const canvas = page.locator('canvas.maplibregl-canvas');
		await page.setViewportSize({ width: 390, height: 844 });
		await page.goto('/edit/try');
		await start(page, 'Grid');
		await page.locator('[data-plus]').tap();
		await b('Map').tap();
		await page.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
		await b('Find').tap();
		await page.getByRole('radio', { name: look, exact: true }).tap();
		// With the live service, let the picker actually show the chosen place first.
		if (shots)
			await expect
				.poll(
					async () =>
						(await page.locator(`[data-pin-preview="${look.toLowerCase()}"] canvas`).screenshot())
							.length
				)
				.toBeGreaterThan(30000);
		await b('Add map').tap();
		await expect(image).toBeVisible();
		await expect
			.poll(() => image.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]))
			.toEqual([1440, 1120]);
		if (!shots) {
			// Changed camera, same node. The image follows the history entry and
			// cannot survive under a different location or zoom.
			const first = await image.getAttribute('src');
			await b('Edit location').tap();
			await b('Zoom in').tap();
			await expect(image).toHaveCount(0);
			await b('Done').tap();
			await expect(image).toBeVisible();
			const next = await image.getAttribute('src');
			expect(next).not.toBe(first);
			await b('Undo').tap();
			await expect(image).toHaveAttribute('src', first!);
			await b('Redo').tap();
			await expect(image).toHaveAttribute('src', next!);
		}
		await page.locator('[data-guest-draft=saved]').waitFor();
		await expect(canvas).toHaveCount(0);
		tiles.length = 0;
		await page.reload();
		await expect(image).toBeVisible();
		await expect(b('Expand map')).toHaveCount(0);
		await b('Preview').tap();
		await expect(image).toBeVisible();
		await expect(page.getByText('Berlin', { exact: true })).toHaveCount(1);
		await expect(canvas).toHaveCount(0);
		expect(tiles).toEqual([]);
		const expand = b('Expand map');
		if (shots) await page.screenshot({ path: `${shots}/${look}-phone.png` });
		await expand.tap();
		const dialog = page.getByRole('dialog', { name: 'Berlin' });
		await expect(dialog.locator('canvas')).toBeVisible();
		await expect(dialog.locator('[data-map-credits]')).toHaveCount(1);
		if (shots) {
			await expect
				.poll(async () => {
					const shot = await dialog.locator('canvas').screenshot();
					return shot.length;
				})
				.toBeGreaterThan(50000);
			await page.screenshot({ path: `${shots}/${look}-expanded.png` });
		}
		await page.keyboard.press('Escape');
		await expect(expand).toBeFocused();
		await expect(canvas).toHaveCount(0);
		await page.setViewportSize({ width: 1360, height: 940 });
		await expect(image).toBeVisible();
		if (shots) await page.screenshot({ path: `${shots}/${look}-desktop.png` });
		await expand.press('Enter');
		await expect(dialog.locator('canvas')).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(expand).toBeFocused();
		await image.dispatchEvent('error', { bubbles: false });
		await expect(canvas).toBeVisible();
		await expect(image).toHaveCount(0);
		expect(errors).toEqual([]);
	});
}
