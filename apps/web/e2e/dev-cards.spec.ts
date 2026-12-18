import { expect, test } from '@playwright/test';

// The card playground (/dev/cards): the gallery and one card's comparison render offline from
// saved examples, and the controls live in the URL.
test('dev card playground: gallery, comparison and URL state', async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, (route) =>
		new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
	);
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));

	await page.goto('/dev/cards');
	await expect(page.locator('[data-card-entry]').first()).toBeVisible({ timeout: 60_000 });
	// The saved example has a repository but no cached contributors. Never leave a blank card.
	await expect(page.locator('[data-card-entry="githubContributors"]')).toContainText(
		'Contributors unavailable'
	);
	// Typed key by key: the field keeps its focus and every letter.
	const search = page.getByRole('textbox', { name: 'Search cards' });
	await search.click();
	await page.keyboard.type('clock', { delay: 80 });
	await expect(search).toBeFocused();
	await expect(search).toHaveValue('clock');
	await expect(page).toHaveURL(/q=clock/);
	await page.locator('[data-card-entry="clock"]').click();
	await expect(page).toHaveURL(/card=clock/);
	// Every Look of the card, at every size the editor offers.
	await expect(page.locator('[data-look]')).toHaveCount(3);
	await expect(page.locator('figure')).toHaveCount(6);
	await page.getByRole('radio', { name: 'Dark' }).click();
	await expect(page).toHaveURL(/scheme=dark/);
	await expect(page.locator('[data-atmo-site="gallery"]')).toHaveClass(/dark/);

	await page.goto('/dev/cards?card=latestPost');
	await expect(page.locator('[data-source="saved"]')).toBeVisible();
	// A pasted address that does not fit stays on the card and says why.
	await page.goto('/dev/cards?card=blueskyPost&input=nope');
	await expect(page.locator('[data-notice]')).toBeVisible();
	await expect(page.locator('[data-card-entry]')).toHaveCount(0);
	await page.goto('/dev/cards?card=clock&view=mobile');
	await expect(page.locator('figcaption').first()).toHaveText('Wide · 8×4');
	await expect(page.locator('figure').first()).toContainText('Wide');
	expect(errors).toEqual([]);
});
