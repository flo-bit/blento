import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Guest only');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (url.origin === baseURL) return route.continue();
		if (url.hostname === 'i.ytimg.com') return route.fulfill({ path: 'static/home/arrival.webp' });
		return route.abort();
	});
	await page.goto('/edit/try');
	await start(page, 'Grid');
	await button(page, 'Add content').click();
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
