import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const pointer = 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/social.grain.gallery/album';
const url = 'https://grain.social/profile/alice.example/gallery/other';
const address = (page: Page) => page.getByLabel('Grain gallery URL or at:// link');
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (ws) => ws.close());
	await page.route('**/*', (r) =>
		r.request().method() === 'GET' && new URL(r.request().url()).origin === origin
			? r.continue()
			: r.abort()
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
		test('choose a gallery explicitly, reject invalid links and edit the source', async ({
			page
		}) => {
			if (layout === 'List') await page.getByRole('button', { name: /^Links/ }).click();
			await button(page, 'Start editing').click();
			await button(page, 'Add a card').click();
			const search = page.getByLabel('Search, or paste a link');
			await search.fill('grain');
			await search.press('Enter');
			await expect(
				page.getByText('Sign in to choose from your Grain galleries, or paste a link.')
			).toBeVisible();
			await address(page).fill('https://notgrain.social/profile/alice.example/gallery/other');
			await button(page, 'Link gallery').click();
			await expect(
				page.getByText('Enter a grain.social gallery URL or gallery at:// link.')
			).toBeVisible();
			await expect(page.locator('[data-node]')).toHaveCount(0);
			await address(page).fill(pointer);
			await button(page, 'Link gallery').click();
			const card = page.locator('[data-node]').last();
			await expect(card).toContainText('View on Grain');
			await card.getByRole('button', { name: 'Change source' }).click();
			await address(page).fill(url);
			await button(page, 'Change gallery').click();
			await button(page, 'Preview').click();
			await expect(page.getByRole('link', { name: 'View on Grain' })).toHaveAttribute('href', url);
		});
	});

test('link a Grain album alongside manual photos in Gallery and undo without losing uploads', async ({
	page
}) => {
	await button(page, 'Start editing').click();
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	await page.getByRole('searchbox', { name: 'Search sections' }).fill('Gallery');
	await page.locator('[data-tile]').getByText('Gallery', { exact: true }).first().click();
	const group = page.getByRole('group', { name: 'gallery editor' });
	await group.locator('input[multiple]').setInputFiles('static/home/corgi.webp');
	await expect(group.locator('img[data-photo]')).toHaveCount(1);
	await button(page, 'Add photos or Grain gallery').click();
	await page.getByRole('menuitem', { name: 'Link Grain gallery' }).click();
	await address(page).fill(url);
	await button(page, 'Link gallery').click();
	await expect(group.locator('[data-node]')).toHaveCount(2);
	await button(page, 'Undo').click();
	await expect(group.locator('[data-node]')).toHaveCount(1);
	await expect(group.locator('img[data-photo]')).toHaveCount(1);
	await button(page, 'Redo').click();
	await button(page, 'Preview').click();
	await expect(page.getByRole('link', { name: 'View on Grain' })).toHaveAttribute('href', url);
	await expect(page.locator('[data-preview] img[data-photo]')).toHaveCount(1);
});
