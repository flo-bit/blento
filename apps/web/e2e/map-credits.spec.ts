import { expect, test, type Locator, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

// Map credits: one small notice per card that opens to the full list, on both looks, in the
// editor and in preview. External tiles are blocked, so only the credits are under test.
test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

const FULL = [
	['OpenFreeMap', 'https://openfreemap.org/'],
	['© OpenMapTiles', 'https://openmaptiles.org/'],
	['© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright'],
	['Natural Earth', 'https://www.naturalearthdata.com/'],
	['Liberty', '/licenses/osm-liberty.md'],
	['Mapbox', '/licenses/mapbox-open-styles.md']
] as const;

/** The nearest ancestor with a box: the editor wraps card bodies in `display: contents`. */
const cardBox = (credits: Locator) =>
	credits.evaluate((el) => {
		let node = el.parentElement!;
		while (getComputedStyle(node).display === 'contents') node = node.parentElement!;
		const { x, y, width, height } = node.getBoundingClientRect();
		return { x, y, width, height };
	});

async function addMap(page: Page, look: 'Watercolor' | 'Standard', link = false) {
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	await page.locator('[data-plus]').tap();
	await b('Map').tap();
	await page.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
	await b('Find').tap();
	await page.getByRole('radio', { name: look, exact: true }).tap();
	if (link) await page.getByRole('checkbox', { name: 'Link to Google Maps' }).tap();
	await b('Add map').tap();
	// The picker also has a credit notice while the snapshot is rendering.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(b('Edit location')).toBeVisible();
}

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const url = new URL(route.request().url());
		if (url.href === 'https://tiles.openfreemap.org/styles/liberty')
			return route.fulfill({ json: { version: 8, sources: {}, layers: [] } });
		if (url.origin !== origin) return route.abort();
		if (url.pathname === '/api/geocoding')
			return route.fulfill({
				json: {
					place: { lat: '52.517', lon: '13.39', zoom: 11, label: 'Berlin, Germany', name: 'Berlin' }
				}
			});
		return route.request().method() === 'GET' ? route.continue() : route.abort();
	});
	await page.goto('/edit/try');
	await start(page, 'Grid');
});

for (const look of ['Watercolor', 'Standard'] as const) {
	test(`${look} map shows one small credit that expands by touch and keyboard`, async ({
		page
	}) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await addMap(page, look);
		const credits = page.locator('[data-map-credits]');
		for (const preview of [false, true]) {
			if (preview) await page.getByRole('button', { name: 'Preview', exact: true }).tap();
			await expect(credits).toHaveCount(1);
			await expect(credits).toHaveAttribute('data-map-credits', 'closed');
			await expect(page.locator('.maplibregl-ctrl-attrib')).toHaveCount(0);
			const osm = credits.getByRole('link', { name: '© OpenStreetMap', exact: true });
			await expect(osm).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
			await expect(osm).toHaveAttribute('target', '_blank');
			// Small: one line, at most an eighth of the card's area.
			const box = (await credits.boundingBox())!;
			const area = await cardBox(credits);
			expect(box.height).toBeLessThanOrEqual(20);
			expect(box.width * box.height).toBeLessThan((area.width * area.height) / 8);
			expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height);

			const show = credits.getByRole('button', { name: 'Show all map credits' });
			await expect(show).toHaveAttribute('aria-expanded', 'false');
			await show.tap();
			const hide = credits.getByRole('button', { name: 'Hide map credits' });
			await expect(hide).toHaveAttribute('aria-expanded', 'true');
			await expect(credits).toHaveAttribute('data-map-credits', 'open');
			for (const [name, href] of FULL)
				await expect(credits.getByRole('link', { name, exact: true })).toHaveAttribute(
					'href',
					href
				);
			// Opening the credits does not expand the map or select anything else.
			await expect(page.getByRole('dialog')).toHaveCount(0);
			const open = (await credits.boundingBox())!;
			// Playwright may have scrolled the new card into view for the tap.
			const after = await cardBox(credits);
			expect(open.y + open.height).toBeLessThanOrEqual(after.y + after.height + 1);
			expect(open.x).toBeGreaterThanOrEqual(after.x - 1);
			await page.screenshot({
				path: test.info().outputPath(`${look}-${preview ? 'preview' : 'editor'}-open.png`)
			});

			await hide.focus();
			await page.keyboard.press('Escape');
			await expect(credits).toHaveAttribute('data-map-credits', 'closed');
			await expect(show).toBeFocused();
			await page.keyboard.press('Enter');
			await expect(credits).toHaveAttribute('data-map-credits', 'open');
			await page.keyboard.press('Enter');
			await expect(credits).toHaveAttribute('data-map-credits', 'closed');
			await page.screenshot({
				path: test.info().outputPath(`${look}-${preview ? 'preview' : 'editor'}-closed.png`)
			});
		}
		expect(errors).toEqual([]);
	});
}

test('credits stay reachable above a Google Maps link and the expand button', async ({ page }) => {
	await addMap(page, 'Watercolor', true);
	await page.getByRole('button', { name: 'Preview', exact: true }).tap();
	const credits = page.locator('[data-map-credits]');
	await expect(credits).toHaveCount(1);
	const show = credits.getByRole('button', { name: 'Show all map credits' });
	await show.tap();
	await expect(credits).toHaveAttribute('data-map-credits', 'open');
	// The tap landed on the credits, not the link: nothing opened.
	expect(page.context().pages()).toHaveLength(1);
	await expect(page.locator('a[href^="https://maps.google.com/"]')).toHaveCount(1);
});

test('expanded watercolor map keeps one credit notice', async ({ page }) => {
	await addMap(page, 'Watercolor');
	await page.getByRole('button', { name: 'Preview', exact: true }).tap();
	await page.getByRole('button', { name: 'Expand map' }).tap();
	const dialog = page.getByRole('dialog');
	await expect(dialog.locator('[data-map-credits]')).toHaveCount(1);
	await dialog.getByRole('button', { name: 'Show all map credits' }).tap();
	await expect(dialog.getByRole('link', { name: 'Natural Earth' })).toBeVisible();
	await expect(dialog).toBeVisible();
	await page.screenshot({ path: test.info().outputPath('expanded-dialog.png') });
});
