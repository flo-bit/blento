import { expect, test } from '@playwright/test';

const publication = 'at://did:plc:abcdefghijklmnopqrstuvwx/site.standard.publication/press';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET' || url.origin !== origin) return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Posts/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: /Edit feed/ }).click();
});

test('combine posts, events, RSS and a publication with individual and overall limits', async ({
	page
}) => {
	const sheet = page.getByRole('dialog');
	const addSource = sheet.getByRole('button', { name: 'Add source' });
	const add = sheet.getByRole('button', { name: 'Add', exact: true });
	await sheet.getByLabel('Shows').selectOption('posts');
	await sheet.getByLabel('Limit', { exact: true }).selectOption('5');
	await addSource.click();
	await sheet.getByLabel('Source 2', { exact: true }).selectOption('events');
	await sheet.getByLabel('Limit for source 2').selectOption('5');
	await add.click();
	await expect(sheet.getByLabel('Total limit')).toHaveValue('10');
	await addSource.click();
	await sheet.getByLabel('Source 3', { exact: true }).selectOption('rss');
	await sheet.getByLabel('RSS feed URL').fill('https://example.org/studio.xml');
	await sheet.getByLabel('Limit for source 3').selectOption('3');
	await add.click();
	await addSource.click();
	await sheet.getByLabel('Source 4', { exact: true }).selectOption('blog');
	await sheet.getByLabel('Publication 4').selectOption('other');
	await sheet.getByLabel('Publication URI').fill(publication);
	await add.click();
	await sheet.getByLabel('Total limit').selectOption('10');
	await expect(sheet.getByText('Newest first')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Saved in this browser' })).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: /Edit feed/ }).click();
	await expect(sheet.getByLabel('Shows')).toHaveValue('posts');
	await expect(sheet.getByLabel('Source 2', { exact: true })).toHaveValue('events');
	await expect(sheet.getByLabel('RSS feed URL')).toHaveValue('https://example.org/studio.xml');
	await expect(sheet.getByLabel('Limit for source 3')).toHaveValue('3');
	await expect(sheet.getByLabel('Publication URI')).toHaveValue(publication);
	await expect(sheet.getByLabel('Total limit')).toHaveValue('10');
	await sheet.getByRole('button', { name: 'Remove source 2' }).click();
	await expect(sheet.getByLabel('Source 2', { exact: true })).toHaveValue('rss');
	await expect(sheet.getByLabel('Publication URI')).toHaveValue(publication);
});

test('invalid, duplicate or cancelled sources never replace the original', async ({ page }) => {
	const sheet = page.getByRole('dialog');
	const shows = sheet.getByLabel('Shows');
	await shows.selectOption('events');
	await shows.selectOption('rss');
	await sheet.getByLabel('RSS feed URL').fill('not a feed');
	await sheet.getByRole('button', { name: 'Apply' }).click();
	await expect(sheet.getByRole('alert')).toContainText('feed URL');
	await sheet.getByRole('button', { name: 'Cancel' }).click();
	await expect(shows).toHaveValue('events');
	await sheet.getByRole('button', { name: 'Add source' }).click();
	const second = sheet.getByLabel('Source 2', { exact: true });
	await expect(second.locator('option[value=events]')).toBeDisabled();
	await second.selectOption('rss');
	await sheet.getByLabel('RSS feed URL').fill('https://example.org/rss');
	const add = sheet.getByRole('button', { name: 'Add', exact: true });
	await add.click();
	await sheet.getByRole('button', { name: 'Add source' }).click();
	const third = sheet.getByLabel('Source 3', { exact: true });
	await third.selectOption('rss');
	await sheet.getByLabel('RSS feed URL').last().fill('https://EXAMPLE.org/rss#top');
	await add.click();
	await expect(sheet.getByRole('alert')).toContainText('already');
	await third.selectOption('blog');
	await sheet.getByLabel('Publication 3').selectOption('other');
	await sheet
		.getByLabel('Publication URI')
		.fill('at://example.org/site.standard.publication/press');
	await add.click();
	await expect(sheet.getByRole('alert')).toContainText('did:');
	await sheet.getByRole('button', { name: 'Cancel' }).click();
	await expect(third).toHaveCount(0);
	await expect(shows).toHaveValue('events');
});

test.describe('narrow feed settings', () => {
	test.use({ viewport: { width: 320, height: 680 }, hasTouch: true, isMobile: true });
	test('two publication addresses fit the sheet and survive reopening', async ({ page }) => {
		const sheet = page.getByRole('dialog');
		await sheet.getByLabel('Shows').selectOption('blog');
		await sheet.getByLabel('Publication 1').selectOption('other');
		await sheet.getByLabel('Publication URI').fill(publication);
		await sheet.getByRole('button', { name: 'Apply' }).click();
		await sheet.getByRole('button', { name: 'Add source' }).click();
		await sheet.getByLabel('Source 2', { exact: true }).selectOption('blog');
		await sheet.getByLabel('Publication 2').selectOption('other');
		await sheet.getByLabel('Publication URI').last().fill(`${publication}-notes`);
		await sheet.getByRole('button', { name: 'Add', exact: true }).click();
		await page.keyboard.press('Escape');
		await page.getByRole('button', { name: /Edit feed/ }).click();
		await expect(sheet.getByLabel('Publication URI')).toHaveCount(2);
		expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		await expect(sheet.getByRole('button', { name: 'Remove source 2' })).toBeInViewport();
	});
});
