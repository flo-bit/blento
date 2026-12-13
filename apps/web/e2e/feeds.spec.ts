import { expect, test, type Page } from '@playwright/test';

const publication = 'at://did:plc:abcdefghijklmnopqrstuvwx/site.standard.publication/press';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET' || url.origin !== origin) return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Posts/ }).click({ timeout: 45000 });
	await button(page, 'Start editing').click();
	await page.getByRole('button', { name: /Edit feed/ }).click();
	await add(page, 'Bluesky posts');
	await button(page, 'Remove source 1').click();
	await button(page, 'Save changes').click();
	await page.getByRole('button', { name: /Edit feed/ }).click();
});

async function add(page: Page, name: string) {
	const sheet = page.getByRole('dialog');
	const more = sheet.getByText('More sources', { exact: true });
	if (!(await more.evaluate((el) => el.parentElement?.hasAttribute('open')))) await more.click();
	await sheet.getByRole('button', { name, exact: true }).click();
}

test('combine posts, events, RSS and a publication with individual and overall limits', async ({
	page
}) => {
	const sheet = page.getByRole('dialog');
	await sheet.getByLabel('Limit for source 1').selectOption('5');
	await add(page, 'Upcoming events');
	await expect(sheet.getByLabel('Total limit')).toHaveValue('10');
	await add(page, 'RSS feed');
	await sheet.getByLabel('RSS feed URL').fill('https://example.org/studio.xml');
	await sheet.getByLabel('Limit for source 3').selectOption('3');
	await add(page, 'Blog posts');
	await sheet.getByLabel('Publication 4').selectOption('other');
	await sheet.getByLabel('Publication URI').fill(publication);
	await sheet.getByLabel('Total limit').selectOption('10');
	await expect(sheet.getByText(/Newest first/)).toBeVisible();
	await button(page, 'Save changes').click();
	await expect(page.getByRole('button', { name: /Edit feed/ })).toContainText('RSS feed');
	await page.reload();
	await page.getByRole('button', { name: /Edit feed/ }).click();
	await expect(sheet.getByRole('heading', { name: 'Bluesky posts' })).toBeVisible();
	await expect(sheet.getByRole('heading', { name: 'Upcoming events' })).toBeVisible();
	await expect(sheet.getByLabel('RSS feed URL')).toHaveValue('https://example.org/studio.xml');
	await expect(sheet.getByLabel('Limit for source 3')).toHaveValue('3');
	await expect(sheet.getByLabel('Publication URI')).toHaveValue(publication);
	await expect(sheet.getByLabel('Total limit')).toHaveValue('10');
	await button(page, 'Remove source 2').click();
	await expect(sheet.getByLabel('Limit for source 2')).toHaveValue('3');
	await expect(sheet.getByLabel('Publication URI')).toHaveValue(publication);
});

test('invalid, duplicate or cancelled sources never replace the original', async ({ page }) => {
	const sheet = page.getByRole('dialog');
	const save = button(page, 'Save changes');
	await add(page, 'RSS feed');
	await sheet.getByLabel('RSS feed URL').fill('not a feed');
	await save.click();
	await expect(sheet.getByRole('alert')).toContainText('feed URL');
	await sheet.getByLabel('RSS feed URL').fill('https://example.org/rss');
	await button(page, 'Add RSS').click();
	await sheet.getByLabel('RSS feed URL').last().fill('https://EXAMPLE.org/rss#top');
	await save.click();
	await expect(sheet.getByRole('alert')).toContainText('only once');
	await button(page, 'Remove source 3').click();
	await add(page, 'Blog posts');
	await sheet.getByLabel('Publication 3').selectOption('other');
	await sheet
		.getByLabel('Publication URI')
		.fill('at://example.org/site.standard.publication/press');
	await save.click();
	await expect(sheet.getByRole('alert')).toContainText('DID');
	await button(page, 'Cancel').click();
	await page.getByRole('button', { name: /Edit feed/ }).click();
	await expect(sheet.getByLabel('Limit for source 2')).toHaveCount(0);
	await expect(sheet.getByRole('heading', { name: 'Bluesky posts' })).toBeVisible();
});

test.describe('narrow feed settings', () => {
	test.use({
		viewport: { width: 320, height: 680 },
		hasTouch: true,
		isMobile: true,
		colorScheme: 'dark'
	});
	test('two publication addresses fit the sheet and survive reopening', async ({ page }) => {
		const sheet = page.getByRole('dialog');
		await add(page, 'Blog posts');
		await button(page, 'Remove source 1').click();
		await sheet.getByLabel('Publication 1').selectOption('other');
		await sheet.getByLabel('Publication URI').fill(publication);
		await button(page, 'Add publication').click();
		await sheet.getByLabel('Publication 2').selectOption('other');
		await sheet.getByLabel('Publication URI').last().fill(`${publication}-notes`);
		await button(page, 'Save changes').click();
		await page.getByRole('button', { name: /Edit feed/ }).click();
		await expect(sheet.getByLabel('Publication URI')).toHaveCount(2);
		expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		await expect(button(page, 'Remove source 2')).toBeInViewport();
	});
});
