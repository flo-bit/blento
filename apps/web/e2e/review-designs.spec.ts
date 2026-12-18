import { expect, test } from '@playwright/test';

// Optional visual contact sheet source: THEME_SHOTS=/tmp/themes, guest Playwright config.
test.beforeEach(async ({ page, baseURL }) => {
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, (route) => {
		const url = new URL(route.request().url());
		if (url.origin !== baseURL || route.request().method() !== 'GET') return route.abort();
		if (url.pathname === '/src/routes/dev/cards/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/ThemeSite.svelte'`
			});
		return route.continue();
	});
});

test('keyboard opens the stack, advances, zooms and returns focus', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/dev/cards?design=Wobbly');
	const first = page.getByRole('button', { name: /Open photo 1 of 3/ });
	await first.focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('[data-lightbox-photo][tabindex="0"]')).toHaveAccessibleName(/lisbon/);
	await page.keyboard.press('ArrowRight');
	await expect(page.locator('[data-lightbox-photo][tabindex="0"]')).toHaveAccessibleName(/corgi/);
	const zoom = page.getByRole('button', { name: 'Double size' });
	await zoom.click();
	await expect(zoom).toHaveAttribute('aria-pressed', 'true');
	await page.keyboard.press('Escape');
	await expect(first).toBeFocused();
});

test('compare a populated page across designs', async ({ page }) => {
	const dir = process.env.THEME_SHOTS;
	test.skip(!dir, 'Set THEME_SHOTS to capture local comparisons');
	test.setTimeout(180_000);
	await page.goto('/dev/cards');
	const site = page.locator('[data-designs]');
	const names = (await site.getAttribute('data-designs'))!.split(',');
	for (const design of [...names, 'Wobbly&dark', 'Wobbly&custom', 'Wobbly&custom&dark']) {
		const selection = `design=${design}`;
		await page.evaluate((value) => {
			location.hash = value;
		}, selection);
		await expect(site).toHaveAttribute('data-selection', selection);
		await expect(site.locator('.card')).toHaveCount(4);
		for (const width of [1160, 390]) {
			await page.setViewportSize({ width, height: 1080 });
			await page.evaluate(async () => {
				for (const img of document.images) img.loading = 'eager';
				await Promise.all([
					document.fonts.ready,
					...Array.from(document.images, (img) => img.decode())
				]);
			});
			await expect(page.locator('button.picture').first()).toBeVisible();
			await page.screenshot({
				path: `${dir}/${design}-${width}.png`,
				fullPage: true,
				animations: 'disabled'
			});
		}
	}
});
