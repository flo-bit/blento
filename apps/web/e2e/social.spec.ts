import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) =>
		new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Add a card', exact: true }).click();
});

test('paste preserves the dedicated profile and offers both social destinations', async ({
	page
}) => {
	const query = page.getByRole('searchbox');
	await query.fill('github.com/sol-example');
	await expect(page.getByRole('option', { name: 'Add as GitHub profile' })).toBeVisible();
	await expect(page.getByRole('option', { name: /Add as Social icons/ })).toBeVisible();
	await page.getByRole('button', { name: /Add as Big social icon/ }).click();
	const cell = page.locator('[data-node][aria-label="Big social icon"]');
	await cell.hover();
	await cell.getByRole('button', { name: 'Settings' }).click();
	await page.getByRole('radio', { name: 'Profile', exact: true }).click();
	await page.getByLabel('Display name or handle').fill('@sol-example');
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const profile = page.locator('[data-social-look=profile]');
	await expect(profile.getByText('@sol-example', { exact: true })).toBeVisible();
	await expect(profile.locator('a')).toHaveAttribute('href', 'https://github.com/sol-example');
});

test('one batch, one undo step, every destination accessible after resize and reload', async ({
	page
}) => {
	const urls = Array.from({ length: 12 }, (_, i) =>
		i < 2 ? 'https://github.com/sol-example' : `https://example.org/${i}`
	);
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const query = page.getByRole('searchbox');
	await query.fill(urls.join(' '));
	await page.getByRole('button', { name: /Add 12 links as Social icons/ }).click();
	const group = page.locator('[data-social-icons]');
	await expect(group).toHaveCount(1);
	await button('Undo').click();
	await expect(group).toHaveCount(0);
	await button('Redo').click();
	const cell = page.locator('[data-node][aria-label="Social icons"]');
	await cell.press('Shift+ArrowRight');
	await cell.press('Shift+ArrowRight');
	await expect(group.locator('[data-icon-index]')).toHaveCount(12);
	await cell.press('Shift+ArrowLeft');
	await cell.press('Shift+ArrowLeft');
	await expect(group.getByRole('button', { name: 'Edit all 12 links' })).toBeVisible();
	await cell.click({ position: { x: 6, y: 90 } });
	await cell.getByRole('button', { name: 'Settings' }).click();
	await page.getByRole('radio', { name: 'Soft square' }).click();
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
	await page.reload();
	await button('Preview').click();
	await expect(group.locator('a.soft-square').first()).toBeVisible();
	const more = group.getByRole('button', { name: /Show all 12 links/ });
	await more.press('Enter');
	const dialog = page.getByRole('dialog', { name: 'Social links' });
	await expect(dialog.getByRole('button', { name: 'Close social links' })).toBeFocused();
	expect(
		await dialog.locator('a').evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')))
	).toEqual(urls);
	await page.keyboard.press('Escape');
	await expect(more).toBeFocused();
	await page.setViewportSize({ width: 320, height: 680 });
	await expect(more).toBeVisible();
	expect(
		await group
			.locator('a.soft-square')
			.first()
			.evaluate((el) => [el.clientWidth, el.clientHeight])
	).toEqual([44, 44]);
	await more.click();
	await expect(dialog.getByRole('link')).toHaveCount(12);
});
