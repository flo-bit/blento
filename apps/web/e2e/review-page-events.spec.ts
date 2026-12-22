import { test as base, expect, type Page } from '@playwright/test';

// WebKit private contexts abort IndexedDB transactions containing Blobs. Use a
// fresh temporary profile there, so reload exercises real local image storage.
const test = base.extend({
	context: async (
		{ browserName, playwright, context, baseURL, viewport, hasTouch, timezoneId },
		use
	) => {
		if (browserName !== 'webkit') return use(context);
		const profile = await playwright.webkit.launchPersistentContext('', {
			baseURL,
			viewport,
			hasTouch,
			timezoneId,
			serviceWorkers: 'block'
		});
		try {
			await use(profile);
		} finally {
			await profile.close();
		}
	}
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByRole('textbox', { name: 'Event name' });
const card = (page: Page) => page.locator('[data-node]').first();
const shots = process.env.EVENT_SHOTS;
async function shot(page: Page, name: string) {
	if (shots)
		await page.screenshot({
			path: `${shots}/${test.info().project.use.browserName}-${page.viewportSize()!.width}-${name}.png`
		});
}

async function openEvents(page: Page) {
	expect((await page.goto('/edit/try'))?.status()).toBe(200);
	await page.getByRole('button', { name: /Start editing/ }).click();
	await button(page, 'Add content').click();
	await page.getByLabel('Search, or paste a link').fill('Events');
	await page
		.getByRole('option', { name: /Events/ })
		.first()
		.click();
	await expect(page.getByLabel('Event link', { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: /Create event/ })).toHaveCount(0);
}

test.beforeEach(async ({ page, baseURL }) => {
	await page.route('**/*', (route) => {
		const request = route.request();
		if (
			new URL(request.url()).origin !== new URL(baseURL!).origin ||
			request.method() !== 'GET' ||
			new URL(request.url()).pathname === '/api/event-import'
		)
			return route.abort();
		return route.continue();
	});
});

for (const width of [390, 1360]) {
	test.describe(`page events at ${width}`, () => {
		test.use({ viewport: { width, height: 844 }, hasTouch: width === 390, timezoneId: 'UTC' });

		test('review an import and selectively refresh dates and location', async ({ page }) => {
			let imports = 0;
			await page.route('**/api/event-import?*', (route) =>
				route.fulfill({
					json:
						++imports === 1
							? {
									name: 'Friday music',
									startsAt: '2028-04-04T18:00:42.000Z',
									timezone: 'Europe/Berlin',
									location: 'Hall'
								}
							: {
									name: 'New title',
									startsAt: '2028-05-04T18:00:11.123Z',
									endsAt: '2028-05-04T20:00:37.123Z',
									timezone: 'Asia/Tokyo',
									location: 'Studio',
									tickets: 'https://tickets.example/show'
								}
				})
			);
			await openEvents(page);
			const link = page.getByLabel('Event link', { exact: true });
			await link.fill('https://lu.ma/sample?tk=secret');
			await button(page, 'Review').click();
			await expect(page.getByRole('alert')).toContainText('public event link');
			await link.fill('https://lu.ma/sample');
			expect(imports).toBe(0);
			await button(page, 'Review').click();
			await expect(title(page)).toHaveValue('Friday music');
			await title(page).fill('Quartet');
			await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Berlin');
			await expect(page.getByLabel('Starts', { exact: true })).toHaveValue('2028-04-04T20:00');
			await expect(page.getByLabel('Public event link')).not.toBeEditable();
			await button(page, 'Add event').click();
			await expect(card(page)).toContainText('Quartet');
			await button(page, 'Edit event').click();
			await button(page, 'Refresh from link').click();
			await button(page, 'Use Studio').click();
			await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Berlin');
			await shot(page, 'refresh');
			await page.getByRole('button', { name: /^Use 2028-05-05 03:00/ }).click();
			await button(page, 'Done reviewing').click();
			await expect(page.getByLabel('Time zone')).toHaveValue('Asia/Tokyo');
			await expect(page.getByLabel('Ends', { exact: true })).toHaveValue('2028-05-05T05:00');
			await expect(title(page)).toHaveValue('Quartet');
			await expect(page.getByLabel('Ticket link')).toHaveValue('');
			await button(page, 'Save changes').click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await page.reload();
			await button(page, 'Preview').click();
			const preview = page.locator('a[href="https://lu.ma/sample"]').first();
			await expect(preview).toContainText('Quartet');
			await expect(preview).toContainText('Studio');
			await expect(preview).toContainText('May');
			await expect(preview.locator('time')).toHaveAttribute('datetime', '2028-05-04T18:00:11.123Z');
			expect(imports).toBe(2);
		});

		test('failed imports cannot create a blank event', async ({ page }) => {
			await page.route('**/api/event-import?*', (route) => route.fulfill({ status: 404 }));
			await openEvents(page);
			await page.getByLabel('Event link', { exact: true }).fill('https://lu.ma/sample');
			await button(page, 'Review').click();
			await expect(page.getByRole('alert')).toContainText('Couldn’t read');
			await expect(button(page, 'Add event')).toBeDisabled();
			await expect(title(page)).toHaveCount(0);
			await button(page, 'Cancel').click();
			await expect(page.getByLabel('Event link', { exact: true })).toBeVisible();
			await expect(page.locator('[data-node]')).toHaveCount(0);
		});

		test('edit a saved page-only event without losing its pending artwork', async ({ page }) => {
			// Also exercise WebKit's UTC-inclusive list in Chromium.
			await page.addInitScript(() => {
				const supported = Intl.supportedValuesOf;
				Intl.supportedValuesOf = (key) => {
					const values = supported(key);
					return key === 'timeZone' && !values.includes('UTC') ? [...values, 'UTC'] : values;
				};
			});
			await page.route('**/api/event-import?*', (route) =>
				route.fulfill({
					json: {
						name: 'Workshop',
						startsAt: '2028-04-04T18:00:42.000Z',
						timezone: 'UTC'
					}
				})
			);
			await openEvents(page);
			await page.getByLabel('Event link', { exact: true }).fill('https://lu.ma/sample');
			await button(page, 'Review').click();
			await expect(title(page)).toHaveValue('Workshop');
			await expect(page.locator('datalist option[value="UTC"]')).toHaveCount(1);
			const file = page.getByLabel('Cover', { exact: true });
			await file.setInputFiles('static/og-default.svg');
			await expect(page.getByRole('alert')).toContainText('raster image');
			await file.setInputFiles('static/home/corgi.webp');
			const cover = page.getByAltText('Event cover');
			await expect(cover).toBeVisible();
			await button(page, 'Add event').click();
			await expect(card(page)).toContainText('Workshop');
			// Detach the source on an existing card to exercise a saved manual snapshot.
			await button(page, 'Edit event').click();
			await page.getByLabel('Public event link').clear();
			await button(page, 'Save changes').click();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await page.reload();
			await expect(card(page)).toContainText('Workshop');
			await card(page).click({ position: { x: 45, y: 45 } });
			await button(page, 'Edit event').click();
			await expect(page.getByLabel('Public event link')).toHaveValue('');
			await expect(button(page, 'Refresh from link')).toHaveCount(0);
			await expect(cover).toBeVisible();
			await button(page, 'Remove cover').click();
			await title(page).fill('Discard me');
			await button(page, 'Cancel').click();
			await button(page, 'Edit event').click();
			await expect(title(page)).toHaveValue('Workshop');
			await expect(cover).toBeVisible();
			await title(page).fill('Garden workshop');
			await button(page, 'Save changes').click();
			await expect(card(page)).toContainText('Garden workshop');
			await button(page, 'Undo').click();
			await expect(card(page)).toContainText('Workshop');
			await button(page, 'Redo').click();
			await expect(card(page)).toContainText('Garden workshop');
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await page.reload();
			await expect(card(page)).toContainText('Garden workshop');
			// Avoid the centered Edit action, which can already be visible on hover.
			await card(page).click({ position: { x: 45, y: 45 } });
			await button(page, 'Edit event').click();
			await expect(cover).toBeVisible();
			await expect
				.poll(() =>
					cover.evaluate(async (img: HTMLImageElement) =>
						(await fetch(img.src)).headers.get('content-type')
					)
				)
				.toBe('image/webp');
			await expect(page.getByLabel('Ends', { exact: true })).toHaveValue('');
			await expect(page.getByLabel('Public event link')).toHaveValue('');
			await shot(page, 'manual');
		});
	});
}
