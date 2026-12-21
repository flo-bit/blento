import { test, expect } from '@playwright/test';

for (const width of [390, 1360])
	test(`guest can review and edit a page event at ${width}`, async ({ page, baseURL }) => {
		await page.setViewportSize({ width, height: 844 });
		let imports = 0;
		await page.route('**/*', (route) => {
			const request = route.request();
			const url = new URL(request.url());
			if (url.origin !== new URL(baseURL!).origin || request.method() !== 'GET')
				return route.abort();
			if (url.pathname === '/api/event-import')
				return route.fulfill({
					json: {
						name: ++imports === 1 ? 'Friday music' : 'New title',
						startsAt: '2028-04-04T18:00:00.000Z',
						timezone: 'Europe/Berlin',
						location: imports === 1 ? 'Hall' : 'Studio'
					}
				});
			return route.continue();
		});
		expect((await page.goto('/edit/try'))?.status()).toBe(200);
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		await page.getByRole('button', { name: /Start editing/ }).click();
		await button('Add content').click();

		await page.getByLabel('Search, or paste a link').fill('Events');
		await page
			.getByRole('option', { name: /Events/ })
			.first()
			.click();
		const link = page.getByLabel('Event link', { exact: true });
		await link.fill('https://lu.ma/sample?tk=secret');
		await button('Review').click();
		await expect(page.getByRole('alert')).toContainText('public event link');
		await link.fill('https://lu.ma/sample');
		expect(imports).toBe(0);
		await button('Review').click();
		await expect(page.getByLabel('Event name')).toHaveValue('Friday music');
		await page.getByLabel('Event name').fill('Quartet');
		await expect(page.getByLabel('Starts', { exact: true })).toHaveValue('2028-04-04T20:00');
		await button('Add event').click();
		await expect(page.locator('[data-node]').first()).toContainText('Quartet');
		await button('Edit event').click();
		await button('Refresh from link').click();
		await button('Use Studio').click();
		await expect(page.getByLabel('Event name')).toHaveValue('Quartet');
		await button('Save changes').click();
		await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
		await page.reload();
		await button('Preview').click();
		const card = page.locator('a[href="https://lu.ma/sample"]').first();
		await expect(card).toContainText('Quartet');
		await expect(card).toContainText('Studio');
		expect(imports).toBe(2);
	});

test('guests can make a page-only event without a link', async ({ page, baseURL }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.route('**/*', (route) =>
		new URL(route.request().url()).origin === new URL(baseURL!).origin &&
		route.request().method() === 'GET'
			? route.continue()
			: route.abort()
	);
	// Exercise WebKit's UTC-inclusive list even when the suite runs in Chromium.
	await page.addInitScript(() => {
		const supported = Intl.supportedValuesOf;
		Intl.supportedValuesOf = (key) => {
			const values = supported(key);
			return key === 'timeZone' && !values.includes('UTC') ? [...values, 'UTC'] : values;
		};
	});
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /Start editing/ }).click();
	await page.getByRole('button', { name: 'Add content', exact: true }).click();
	await page.getByLabel('Search, or paste a link').fill('Events');
	await page
		.getByRole('option', { name: /Events/ })
		.first()
		.click();
	await page.getByRole('button', { name: /Create event/ }).click();
	await expect(page.locator('datalist option[value="UTC"]')).toHaveCount(1);
	await page.getByLabel('Event name').fill('Workshop');
	await page.getByLabel('Starts', { exact: true }).fill('2028-04-04T20:00');
	await page.getByRole('button', { name: 'Add event', exact: true }).click();
	await expect(page.locator('[data-node]').first()).toContainText('Workshop');
	await expect(page.locator('[data-node] a[href]')).toHaveCount(0);
});
