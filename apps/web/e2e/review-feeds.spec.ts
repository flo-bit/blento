import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await expect(button(page, 'Start editing')).toBeVisible({ timeout: 45000 });
});

for (const layout of ['Grid', 'List'])
	test.describe(layout, () => {
		if (layout === 'List')
			test.use({
				viewport: { width: 320, height: 680 },
				hasTouch: true,
				isMobile: true,
				colorScheme: 'dark'
			});
		test('live cards are configured before insertion, editable and shown in Preview', async ({
			page
		}) => {
			if (layout === 'List') await page.getByRole('button', { name: /^Links/ }).click();
			await button(page, 'Start editing').click();
			const dialog = page.getByRole('dialog');
			await button(page, 'Add a card').click();
			await dialog.getByRole('button', { name: 'Live', exact: true }).click();
			for (const name of ['Blog posts', 'Bluesky posts', 'Upcoming events', 'RSS feed'])
				await expect(button(page, name)).toBeVisible();
			await button(page, 'Blog posts').click();
			await button(page, 'Add RSS').click();
			await dialog.getByLabel('RSS feed URL').fill('https://example.org/feed');
			await button(page, 'Add card').click();
			const card = page.locator('[data-node]').filter({ hasText: 'Blog posts' }).last();
			await expect(card).toContainText('Edit feed');
			await expect(card).not.toContainText('Loading');
			await card.locator('[data-settings-button]').click();
			await dialog.getByRole('button', { name: 'Edit feed', exact: true }).click();
			await expect(dialog.getByLabel('RSS feed URL')).toHaveValue('https://example.org/feed');
			await dialog.getByLabel('Limit for source 1').selectOption('10');
			await button(page, 'Save changes').click();
			await button(page, 'Undo').click();
			await card.getByRole('button', { name: /Edit feed/ }).click();
			await expect(dialog.getByLabel('Limit for source 1')).toHaveValue('5');
			await button(page, 'Cancel').click();
			await button(page, 'Preview').click();
			await expect(page.locator('[data-preview]')).toContainText('Blog posts · RSS feed');
			await expect(page.locator('[data-preview]')).toContainText(
				'Sign in to preview live content.'
			);
		});
	});

test('keyboard search, pin a single event and cancel a new RSS card', async ({ page }) => {
	await button(page, 'Start editing').click();
	const dialog = page.getByRole('dialog');
	const search = page.getByLabel('Search, or paste a link');
	await button(page, 'Add a card').click();
	await search.fill('rss');
	await search.press('Enter');
	await button(page, 'Cancel').click();
	await expect(page.locator('[data-node]')).toHaveCount(0);
	await button(page, 'Add a card').click();
	await search.fill('upcoming');
	await search.press('Enter');
	await button(page, 'Pin an event').click();
	const uri = 'at://did:plc:abcdefghijklmnopqrstuvwx/community.lexicon.calendar.event/k1';
	await dialog.getByLabel('Pinned event URI 1').fill(uri);
	await button(page, 'Add card').click();
	await page.locator('[data-node]').press('Enter');
	await expect(dialog.getByLabel('Pinned event URI 1')).toHaveValue(uri);
});
