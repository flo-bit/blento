import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ viewport: { width: 1200, height: 760 } });

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET' || url.origin !== origin) return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
});

async function addHeading(page: Page, heading: string) {
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Card', exact: true }).click();
	await page.getByRole('button', { name: 'Heading', exact: true }).click();
	const field = page.getByRole('textbox', { name: 'Heading' });
	await expect(field).toBeFocused();
	await field.fill(heading);
	await field.press('Enter');
}

async function lines(text: Locator) {
	return text.evaluate(
		(el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)
	);
}

for (const mode of ['Desktop', 'Phone']) {
	test(`${mode} wraps the site name while typing and preserves its height in Preview`, async ({
		page
	}) => {
		await page.getByRole('button', { name: 'Start editing' }).click();
		await page.getByRole('radio', { name: mode }).click();
		const field = page.getByRole('textbox', { name: 'Site name' });
		await field.fill('North Pier\nPrint Collective');
		await expect(field).toHaveValue('North Pier Print Collective');
		await field.press('Enter');
		await expect(field).toHaveValue('North Pier Print Collective');
		await expect.poll(() => lines(field)).toBeGreaterThan(1);
		const height = await lines(field);
		await field.blur();
		expect(await lines(field)).toBe(height);
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		const name = page.getByRole('heading', { name: 'North Pier Print Collective' });
		await expect(name).toBeVisible();
		expect(await lines(name)).toBe(height);
	});

	test(`${mode} Grid headings show only complete lines in the editor and Preview`, async ({
		page
	}) => {
		await page.getByRole('button', { name: 'Start editing' }).click();
		await addHeading(
			page,
			'Events at North Pier Print Studio and upcoming exhibitions from the archive'
		);
		await page.getByRole('radio', { name: mode }).click();
		const heading = page.locator('.section-card > span');
		const count = mode === 'Phone' ? 1 : 2;
		await expect.poll(() => lines(heading)).toBe(count);
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
		await expect.poll(() => lines(heading)).toBe(count);
		await expect(heading).toHaveCSS('-webkit-line-clamp', String(count));
	});
}

test('List headings still flow onto multiple lines in Phone Preview', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	const title = 'Events at North Pier Print Studio';
	await addHeading(page, title);
	await page.getByRole('radio', { name: 'Phone' }).click();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const heading = page.getByRole('heading', { name: title });
	await expect.poll(() => lines(heading)).toBeGreaterThan(1);
});
