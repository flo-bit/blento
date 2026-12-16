import { expect, test } from '@playwright/test';
import { FIXTURES } from './fixtures/corners/cards.ts';

// The card showcase (/dev/cards): every fixture renders offline, the controls live in the URL.
test('dev card showcase renders every card offline, with URL state', async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	const outside: string[] = [];
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, (route) => {
		const url = route.request().url();
		if (new URL(url).origin === origin) return route.continue();
		outside.push(url);
		return route.abort();
	});
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));

	await page.goto('/dev/cards?theme=dark&view=mobile&size=small');
	const frame = page.frameLocator('iframe[title="Cards"]');
	await expect(frame.locator('[data-atmo-site] .card').first()).toBeVisible({ timeout: 60_000 });
	expect(await frame.locator('[data-atmo-site] .card').count()).toBe(FIXTURES.length);
	await expect(page.locator('iframe[title="Cards"]')).toHaveAttribute('style', /width: 390px/);
	await expect(frame.locator('[data-atmo-site]')).toHaveClass(/dark/);

	await page.getByRole('combobox', { name: 'Card' }).selectOption('clock');
	await expect(page).toHaveURL(/card=clock/);
	await expect(frame.locator('[data-atmo-site] .card')).toHaveCount(
		FIXTURES.filter((card) => card.type === 'clock').length
	);
	await page.getByRole('radio', { name: 'Light' }).click();
	await expect(page).not.toHaveURL(/theme=/);

	// The design is chosen apart from light, dark and accent.
	await page.getByRole('combobox', { name: 'Design' }).selectOption('mono-1');
	await expect(page).toHaveURL(/design=mono-1/);
	await expect(frame.locator('[data-atmo-site]')).toHaveAttribute('data-preset', 'mono-1');
	await expect(frame.locator('[data-atmo-site] .card').first()).toHaveCSS('border-radius', '0px');
	await page.getByRole('radio', { name: 'Dark' }).click();
	await expect(page).toHaveURL(/design=mono-1/);
	await expect(frame.locator('[data-atmo-site]')).toHaveClass(/dark/);
	await expect(frame.locator('[data-atmo-site]')).toHaveAttribute('data-preset', 'mono-1');
	await page.goto('/dev/cards?design=playful-1&theme=accent&card=clock');
	await expect(frame.locator('[data-atmo-site]')).toHaveAttribute('data-preset', 'playful-1');
	await expect(frame.locator('[data-atmo-site] .card').first()).toHaveAttribute(
		'data-card-surface',
		'accent'
	);
	expect(errors).toEqual([]);
	console.log('blocked outside requests:', outside.length);
});
