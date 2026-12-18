import { expect, test } from '@playwright/test';

test.use({
	viewport: { width: 320, height: 568 },
	isMobile: true,
	hasTouch: true,
	colorScheme: 'dark'
});

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== origin || request.method() !== 'GET') return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
});

test('short phones keep Start editing visible while browsing all starting points', async ({
	page
}) => {
	const start = page.getByRole('button', { name: 'Start editing' });
	await expect(start).toBeInViewport({ ratio: 1 });
	await expect(page.getByRole('button', { name: /^Bento/ })).toBeInViewport({ ratio: 1 });
	const last = page.getByRole('button', { name: /^Several pages/ });
	await expect(last).toBeInViewport({ ratio: 1 });
	await page.getByRole('button', { name: 'Templates' }).tap();
	await expect(page.getByRole('button', { name: /^Magazine/ })).toBeInViewport({ ratio: 1 });
	await page.getByRole('button', { name: 'Basics' }).tap();
	await last.tap();
	await expect(last).toHaveAttribute('aria-pressed', 'true');
	await expect(start).toBeInViewport({ ratio: 1 });
	await page.setViewportSize({ width: 375, height: 667 });
	await page.getByRole('button', { name: /^Links/ }).tap();
	await expect(start).toBeInViewport({ ratio: 1 });
	await start.tap();
	await expect(page.getByRole('button', { name: 'Add link', exact: true })).toBeVisible();
});

test('List social icons wrap like Preview and stay editable at phone width', async ({ page }) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await page.getByRole('button', { name: /^Links/ }).tap();
	await button('Start editing').tap();
	await button('Add a card').tap();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Social icons' }).tap();
	await dialog.getByRole('button', { name: 'Row of icons' }).tap();
	const icons = page.locator('[data-social-icons]');
	for (let i = 0; i < 6; i++) {
		if (i) await button('Add another link').tap();
		await dialog.getByLabel('URL').fill(`example.org/${i}`);
		await dialog.getByRole('button', { name: 'Add link' }).tap();
	}
	await icons.getByRole('button', { name: /^Remove icon 1:/ }).tap();
	await expect(icons.locator('[data-icon-index]')).toHaveCount(5);
	await icons.locator('[data-icon-index]').last().tap();
	await button('Move icon left').tap();
	await button('Close dialog').tap();
	const positions = () =>
		icons.evaluate((el) =>
			Array.from(el.querySelectorAll('a, [data-icon-index]'), (icon) => {
				const { left, top, width, height } = icon.getBoundingClientRect();
				return [left, top - el.getBoundingClientRect().top, width, height];
			})
		);
	const editing = await positions();
	await button('Preview').tap();
	await expect(icons.locator('a')).toHaveCount(5);
	await expect(icons.locator('a').nth(3)).toHaveAttribute('href', 'https://example.org/5');
	expect(editing).toEqual(await positions());
});
