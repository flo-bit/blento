import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
});

test('a layout gift takes precedence over selecting a new starter', async ({ page }) => {
	const code = Buffer.from(JSON.stringify({ version: 1, parts: [{ kind: 'links' }] })).toString(
		'base64url'
	);
	await page.goto(`/edit/try#layout=${code}`);
	await page.getByRole('button', { name: 'Use this layout' }).click({ timeout: 45000 });
	await expect(page.locator('[data-section]')).toHaveCount(1);
	await expect(page.locator('#switcher-layout')).toHaveCount(0);
	await expect(page).toHaveURL(/\/edit\/try$/);
});

test('a gallery starter keeps real images through guest reload', async ({ page }) => {
	await page.goto('/edit/try?layout=gallery');
	await page.getByRole('button', { name: 'Start editing: Gallery' }).click({ timeout: 45000 });
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
	const image = page.locator('[data-section] img[src^="blob:"]').first();
	await expect(image).toBeVisible();
	await expect
		.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
		.toBeGreaterThan(0);
});

for (const first of ['url', 'picker'])
	test(`first link via ${first} creates one native list and normal Add appends`, async ({
		page
	}) => {
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		const sections = page.locator('[data-section]');
		const add = () => page.locator('[data-plus]').click();
		async function link(method: string, slug: string) {
			await add();
			if (method === 'picker') {
				await button('Link').and(page.locator('[data-tile]')).click();
				const dialog = page.getByRole('dialog');
				await dialog.getByLabel('URL', { exact: true }).fill(`https://example.org/${slug}`);
				await dialog.getByPlaceholder('My portfolio').fill('Studio');
				await dialog.getByRole('button', { name: 'Add link', exact: true }).click();
			} else {
				const field = page.getByLabel('Search, or paste a link');
				await field.fill(`https://example.org/${slug}`);
				await field.press('Enter');
			}
		}
		await page.goto('/edit/try?layout=blank');
		await button('Start editing: Blank').click({ timeout: 45000 });
		await link(first, 'a');
		await expect(sections).toHaveAttribute('data-section', 'links');
		await button('Undo').click();
		await expect(sections).toHaveCount(0);
		await button('Redo').click();
		await link(first === 'picker' ? 'url' : 'picker', 'b');
		await expect(sections).toHaveCount(1);
		await expect(sections.locator('[data-node]')).toHaveCount(2);
		await expect(sections).toContainText('Studio');
		await page.waitForTimeout(1000);
		await page.reload();
		await expect(sections.locator('[data-node]')).toHaveCount(2);
		await link('url', 'c');
		await expect(sections.locator('[data-node]')).toHaveCount(3);
		await expect(sections).toHaveCount(1);
		await button('New section after List').click();
		const field = page.getByLabel('Search, or paste a link');
		await field.fill('https://example.org/separate');
		await field.press('Enter');
		await expect(sections.nth(1)).toHaveAttribute('data-section', 'card');
	});

for (const width of [1280, 390])
	test(`one picker places content inside and below a group at ${width}px`, async ({ page }) => {
		await page.setViewportSize({ width, height: 844 });
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		const sections = page.locator('[data-section]');
		const add = () => page.locator('[data-plus]').click();
		const tile = (name: string) => button(name).and(page.locator('[data-tile]')).click();
		await page.goto('/edit/try?layout=blank');
		await button('Start editing: Blank').click({ timeout: 45000 });
		await expect(sections).toHaveCount(0);
		await add();
		await button('Layouts').click();
		await tile('List');
		await add();
		await expect(button('In List')).toHaveAttribute('aria-pressed', 'true');
		await tile('Clock');
		await expect(sections).toHaveCount(1);
		await expect(sections.first()).toContainText('Berlin');
		await button('Edit list').click();
		await page.getByRole('radio', { name: 'Grid', exact: true }).click();
		await expect(sections.first()).toHaveAttribute('data-grid-canvas', 'true');
		await expect(
			sections.first().getByRole('button', { name: 'Clock', exact: true })
		).toBeVisible();
		await page.keyboard.press('Escape');
		await button('Undo').click();
		await expect(sections.first()).not.toHaveAttribute('data-grid-canvas', 'true');
		await expect(sections.first()).toContainText('Berlin');
		await add();
		await button('Below List').click();
		await tile('Clock');
		await expect(sections).toHaveCount(2);
		await expect(sections.last().getByRole('button', { name: 'Clock', exact: true })).toBeVisible();
		await button('Undo').click();
		await expect(sections).toHaveCount(1);
		await button('Redo').click();
		await expect(sections).toHaveCount(2);
		await button('New section after List').click();
		await page.getByLabel('Search, or paste a link').fill('faq');
		await page.getByRole('option', { name: /Accordion/ }).click();
		await expect(sections.nth(1)).toHaveAttribute('data-section', 'accordion');
		await add();
		await button('New page').click();
		await page.getByLabel('Page title').fill('Work');
		await expect(button('Projects')).toHaveCount(1);
		await expect(button('Blog')).toHaveCount(1);
		await expect(button('Blank')).toHaveCount(0);
		await button('Bento').press('ArrowRight');
		await button('Music').press('ArrowRight');
		await expect(page.locator('[data-page-sample]')).toContainText('App directory');
		await button('Add page').click();
		await expect(sections).toHaveCount(1);
		await expect(sections.first()).toContainText('App directory');
		await page.waitForTimeout(1000);
		await page.reload();
		await expect(sections.nth(1)).toHaveAttribute('data-section', 'accordion');
		await expect(sections.last().getByRole('button', { name: 'Clock', exact: true })).toBeVisible();
		await page.getByText('Work', { exact: true }).first().click();
		await expect(sections.first()).toContainText('App directory');
	});
