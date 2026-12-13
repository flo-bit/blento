import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (request) => {
		if (request.method() === 'POST' && !request.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${request.url()}`);
	});
});

test('remix an example and try both live cards without publishing', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 680 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const site = page.getByRole('region', { name: 'Mina’s example website' });
	for (const [name, href] of Object.entries({
		Bluesky: 'https://bsky.app',
		'atmo.social': 'https://atmo.social',
		'atmo.watch': 'https://atmo.watch',
		Popfeed: 'https://popfeed.social'
	})) {
		await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
	}
	await expect(button('Sign in')).toBeEnabled({ timeout: 60000 });
	await button('Background color 2').click();
	await button('Change typeface').click();
	await button('Add sticker').click();
	await button('Next website').click();
	await expect(button('Add sticker')).toHaveAttribute('aria-pressed', 'false');
	await button('Previous website').click();
	await expect(button('Add sticker')).toHaveAttribute('aria-pressed', 'true');
	await page.getByLabel('Example post').fill('Drawing dogs all day.');
	await button('Try posting').press('Enter');
	await expect(site.getByText('Drawing dogs all day.')).toBeInViewport();
	await button('Rate Night Bus 3 out of 5').click();
	await expect(site.getByText('Night Bus')).toBeInViewport();
	await expect(site.getByText('★★★', { exact: true })).toBeVisible();
	await page.reload();
	await expect(site).not.toContainText('Drawing dogs all day.');
	await expect(site).not.toContainText('Night Bus');
	await button('Sign in').click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Make yours for free' }).first().click();
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60000
	});
});
