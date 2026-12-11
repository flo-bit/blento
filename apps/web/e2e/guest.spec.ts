import { test, expect } from '@playwright/test';

// Fresh contexts only. A guest should never hit an authenticated preview or write endpoint.
test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (request) => {
		if (request.method() === 'POST' && !request.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${request.url()}`);
	});
	await page.goto('/edit/try');
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60000
	});
});

test('guest draft, preview and preferred address survive reload', async ({ page }) => {
	await page.getByRole('button', { name: 'violet' }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('textbox', { name: 'Site name' }).fill('River');
	await page.getByRole('button', { name: 'Write text' }).click();
	const text = page.locator('[contenteditable=true]').first();
	await expect(text).toBeVisible();
	await text.fill('Notes from the coast');
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.getByRole('heading', { name: 'River' })).toBeVisible();
	await expect(page.getByText('Notes from the coast')).toBeVisible();
	await expect(page.locator('[data-free]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByLabel('Preferred address').fill('bad--name');
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeDisabled();
	await page.getByLabel('Preferred address').fill('river-studio');
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Site name' })).toHaveValue('River', {
		timeout: 60000
	});
	await expect(page.getByText('Notes from the coast')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(page.getByLabel('Preferred address')).toHaveValue('river-studio');
});

test.describe('small screen', () => {
	test.use({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true });
	test('links, guide and advanced mode', async ({ page }) => {
		await page.getByRole('button', { name: /^Links/ }).tap();
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await expect(page.getByText('Add a link', { exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Guide', exact: true }).tap();
		await page.getByRole('button', { name: /Organize your page/ }).tap();
		await page.getByRole('radio', { name: 'Advanced' }).tap();
		await expect(page.getByRole('button', { name: 'Add section' })).toBeVisible();
		await page.getByRole('button', { name: 'Add section' }).tap();
		await page.getByRole('button', { name: 'Text', exact: true }).tap();
		await expect(page.locator('[data-section]')).toHaveCount(2);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			375
		);
	});
});
