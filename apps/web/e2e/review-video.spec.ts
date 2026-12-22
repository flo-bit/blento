import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

const channelId = 'UCabcdefghijklmnopqrstuv';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Guest only');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (url.pathname === '/api/youtube-channel')
			return route.fulfill(
				url.searchParams.get('handle') === 'Example'
					? { json: { id: channelId } }
					: { status: 404, json: {} }
			);
		if (url.pathname.endsWith('tools.atmo.api.getRssFeed'))
			return route.fulfill({
				json: {
					feed: { url: `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}` },
					items: [
						{
							title: 'Short movie',
							link: 'https://www.youtube.com/shorts/abcd1234XYZ',
							publishedAt: '2026-03-01T00:00:00Z'
						},
						{
							title: 'Older video',
							link: 'https://www.youtube.com/watch?v=abcd1234AAA',
							publishedAt: '2026-02-01T00:00:00Z'
						}
					]
				}
			});
		if (url.origin === baseURL) return route.continue();
		if (url.hostname === 'i.ytimg.com') return route.fulfill({ path: 'static/home/arrival.webp' });
		return route.abort();
	});
	await page.goto('/edit/try');
	await start(page, 'Grid');
	await button(page, 'Add content').click();
});
test('Canvas paste offers a channel without adding until a layout is chosen', async ({ page }) => {
	await page.keyboard.press('Escape');
	await expect(page.getByLabel('Search, or paste a link')).toHaveCount(0);
	await page.evaluate((id) => {
		const data = new DataTransfer();
		data.setData('text/plain', `https://www.youtube.com/channel/${id}`);
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	}, channelId);
	await expect(button(page, 'Latest video')).toBeVisible();
	await expect(page.locator('[data-node]')).toHaveCount(0);
	await button(page, 'Latest video').click();
	await expect(page.locator('[data-node] img[src*="abcd1234XYZ"]')).toBeVisible();
	await expect(page.getByText('Older video')).toHaveCount(0);
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(page.locator('[data-node]')).toHaveCount(0);
});
for (const phone of [false, true])
	test.describe(phone ? 'phone' : 'desktop', () => {
		if (phone)
			test.use({
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				colorScheme: 'dark'
			});
		test('Channel from Add: deliberate lookup, fallback, thumbnails and reload', async ({
			page
		}) => {
			let lookups = 0;
			page.on('request', (request) => {
				if (request.url().includes('/api/youtube-channel?')) lookups++;
			});
			await page.getByLabel('Search, or paste a link').fill('https://youtube.com/@Missing');
			await page.locator('[data-choice="channel"]').click();
			await expect(button(page, 'Latest video')).toBeVisible();
			expect(lookups).toBe(0);
			await button(page, 'Latest video').click();
			await expect(page.getByText(/Couldn’t find this channel/)).toBeVisible();
			await page.getByLabel('Public video link').fill('youtube.com/@Example/videos');
			await button(page, phone ? 'Carousel' : 'Grid').click();
			const thumb = page.locator('[data-node] img[src*="abcd1234XYZ"]');
			await expect(thumb).toBeVisible();
			expect(lookups).toBe(2);
			await page.reload();
			await expect(thumb).toBeVisible();
			await button(page, 'Preview').click();
			await expect(page.getByRole('link', { name: 'Short movie' })).toHaveAttribute(
				'href',
				'https://www.youtube.com/watch?v=abcd1234XYZ'
			);
			expect(lookups).toBe(2);
			await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);
		});
		test('Video: add, cancel, change, undo and reload without starting playback', async ({
			page
		}) => {
			await page.locator('[data-tile="video"]').click();
			const field = page.getByLabel('Public video link');
			await expect(page.getByText('Sign in to upload a video.')).toBeVisible();
			await field.fill('https://vimeo.com/1234/secret');
			await button(page, 'Add video').click();
			await expect(page.getByText(/Enter a public YouTube/)).toBeVisible();
			await field.fill('https://youtube.com/shorts/abcd1234XYZ?si=secret');
			await button(page, 'Add video').click();
			const poster = page.locator('[data-node] img[src*="abcd1234XYZ"]');
			await expect(poster).toBeVisible();
			const change = page.locator('[data-node] button[aria-label="Change video"]');
			await change.click();
			await field.fill(`https://youtube.com/channel/${channelId}`);
			await expect(button(page, 'Latest video')).toHaveCount(0);
			await expect(page.getByText(/Use Add to show a channel/)).toBeVisible();
			await field.fill('https://vimeo.com/1234');
			await page.keyboard.press('Escape');
			await expect(field).toBeHidden();
			await expect(poster).toBeVisible();
			await change.click();
			await field.fill('https://vimeo.com/1234');
			await page
				.locator('form')
				.filter({ has: field })
				.getByRole('button', { name: 'Change video' })
				.click();
			await expect(page.getByText('Watch on Vimeo').first()).toBeVisible();
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(poster).toBeVisible();
			await page.reload();
			await expect(poster).toBeVisible();
			await button(page, 'Preview').click();
			await expect(button(page, 'Play YouTube video')).toBeVisible();
			await expect(page.locator('iframe[src*="youtube"]')).toHaveCount(0);
		});
	});
