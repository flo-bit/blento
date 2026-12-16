import { expect, test } from '@playwright/test';

test.use({ colorScheme: 'dark', hasTouch: true, serviceWorkers: 'block' });

const links = '/home-preview?layout=links&theme=Wobbly&colors=Riviera';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin && request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

for (const fallback of [false, true]) {
	test(`Links fits the profile column ${fallback ? 'without web fonts' : 'with web fonts'}`, async ({
		page
	}) => {
		if (fallback) {
			await page.route('**/*', (route) =>
				route.request().resourceType() === 'font' ? route.abort() : route.fallback()
			);
		}
		await page.goto(links);
		const name = page.locator('.profile-name');
		await expect(name).toHaveText('atmo.page');
		await page.evaluate(() => document.fonts.ready);
		const rows = page.locator('a.row-card');
		await expect(rows).toHaveCount(4);
		// The wrapper grows while the centered profile gets narrower, until 1024px.
		for (const width of [320, 704, 779, 830, 960, 1023, 1024, 1440]) {
			await page.setViewportSize({ width, height: width === 320 ? 568 : 672 });
			const fits = await name.evaluate((el) => {
				const range = document.createRange();
				range.selectNodeContents(el);
				const column = el.closest('[data-profile]')!.getBoundingClientRect();
				const text = range.getBoundingClientRect();
				return (
					range.getClientRects().length === 1 &&
					text.left >= column.left &&
					text.right <= column.right
				);
			});
			expect(fits, `name at ${width}px`).toBe(true);
			const last = (await rows.last().boundingBox())!;
			const dock = (await page.getByRole('group', { name: 'Page style' }).boundingBox())!;
			expect(last.y + last.height).toBeLessThan(dock.y);
		}
	});
}

test('Links keeps the name editable and wraps a longer name in the copy and Preview', async ({
	page
}) => {
	await page.setViewportSize({ width: 779, height: 672 });
	// The dock is server-rendered, but making a local copy needs the client handler.
	await page.goto(links, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit a copy of Links' }).tap();
	const field = page.getByRole('textbox', { name: 'Site name' });
	await expect(field).toHaveValue('atmo.page');
	await page.evaluate(() => document.fonts.ready);
	await field.tap();
	await expect(field).toBeFocused();
	const line = await field.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
	expect((await field.boundingBox())!.height).toBeLessThan(line + 1);
	const longer = 'Alexandra Fern and the Extraordinary Orchestra';
	await field.fill(longer);
	expect((await field.boundingBox())!.height).toBeGreaterThan(line * 1.5);
	await page.getByRole('button', { name: 'Preview', exact: true }).tap();
	const heading = page.getByRole('heading', { name: longer });
	await expect(heading).toBeVisible();
	expect((await heading.boundingBox())!.height).toBeGreaterThan(line * 1.5);
	expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
