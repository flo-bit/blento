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

test('guest draft survives reload and publishing asks only for sign-in', async ({ page }) => {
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
	await expect(page.getByRole('dialog').getByRole('textbox')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Site name' })).toHaveValue('River', {
		timeout: 60000
	});
	await expect(page.getByText('Notes from the coast')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
});

test('List adds a real link, then switches card layout without renaming it', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Add link', exact: true }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('URL').fill('not a link');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await expect(dialog.getByRole('alert')).toBeVisible();
	await expect(page.locator('[data-node]')).toHaveCount(0);
	await dialog.getByLabel('URL').fill('example.org/work');
	await dialog.getByLabel('Title').fill('Portfolio');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Link');
	await page.getByRole('button', { name: 'Structure' }).click();
	await expect(page.getByRole('tab')).toHaveText(['Pages', 'Site', 'Sections']);
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(page.getByText('Card layout')).toBeVisible();
	await page.getByRole('radio', { name: 'Grid' }).click();
	await expect(page.getByText('Card layout')).toBeVisible();
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.locator('a[href="https://example.org/work"]').first()).toBeVisible();
});

test('images from a grid shortcut and the card picker survive reload', async ({ page }) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	const picture = {
		name: 'pixel.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
			'base64'
		)
	};
	for (const name of ['Add image', 'Image']) {
		if (name === 'Image') {
			await page.getByRole('button', { name: 'Add', exact: true }).click();
			await page.getByRole('button', { name: 'Card', exact: true }).click();
		}
		const picker = page.waitForEvent('filechooser');
		const surface = name === 'Image' ? page.getByRole('dialog') : page;
		await surface.getByRole('button', { name, exact: true }).click();
		await (await picker).setFiles(picture);
		await expect(page.getByRole('button', { name: 'Saved in this browser' })).toBeVisible();
	}
	const images = page.locator('[data-node][aria-label="Image"]');
	await expect(images).toHaveCount(2);
	await page.reload();
	await expect(images).toHaveCount(2, { timeout: 60000 });
	await expect
		.poll(() =>
			images
				.locator('img')
				.evaluateAll(
					(nodes) => nodes.filter((n) => (n as HTMLImageElement).naturalWidth === 1).length
				)
		)
		.toBe(2);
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
