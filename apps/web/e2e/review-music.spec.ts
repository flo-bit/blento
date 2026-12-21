import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';

test.skip(!!process.env.E2E_PDS, 'Local writes-off guest tests only.');
for (const width of [1360, 390])
	test.describe(`Music at ${width}`, () => {
		test.use({ viewport: { width, height: 900 }, hasTouch: width === 390 });
		test('change music across providers, cancel, undo and reload', async ({ page, baseURL }) => {
			const origin = new URL(baseURL!).origin;
			const requests: string[] = [];
			await page.route(/^https?:/, (route) => {
				const url = new URL(route.request().url());
				if (url.origin === origin) return route.continue();
				if (/spotify|music.apple|plyr\.fm/.test(url.hostname)) requests.push(url.href);
				return route.abort();
			});
			await page.goto('/edit/try');
			await start(page, 'Grid');
			const spotify = 'https://open.spotify.com/intl-de/track/abc?si=123';
			await page.evaluate((href) => {
				const clipboardData = new DataTransfer();
				clipboardData.setData('text/plain', href);
				document.body.dispatchEvent(
					new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })
				);
			}, spotify);
			const node = page.locator('[data-node]').filter({ hasText: 'Spotify' }).last();
			await expect(node).toBeVisible();
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(node).toHaveCount(0);
			await page.locator('[data-plus]').click();
			const search = page.getByLabel('Search, or paste a link');
			await search.fill(spotify);
			await expect(page.getByRole('option').first()).toHaveText(/Add as Spotify/);
			await search.fill('Music');
			await page.getByRole('option', { name: 'Music', exact: true }).click();
			const field = page.getByLabel('Song, album or playlist link');
			await field.fill(spotify);
			await expect(page.getByRole('option')).toHaveText(['Add as Spotify', 'Add as Link']);
			await field.press('Enter');
			const change = page.getByRole('button', { name: 'Change music' });
			await expect(node).toBeVisible();
			if (width === 390) await change.tap();
			else await change.click();
			const url = page.getByRole('dialog').locator('input[type=url]');
			await expect(url).toHaveValue('https://open.spotify.com/track/abc');
			await url.fill('https://plyr.fm/track/');
			await url.press('Enter');
			await expect(page.getByRole('alert')).toContainText('Enter a song');
			const apple = 'https://music.apple.com/us/album/demo/1234?i=5678';
			await url.fill(apple);
			await page.getByRole('button', { name: 'Cancel', exact: true }).click();
			await expect(node).toBeVisible();
			await change.click();
			await expect(url).toHaveValue('https://open.spotify.com/track/abc');
			await url.fill(apple);
			if (width === 390)
				await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).tap();
			else await url.press('Enter');
			const song = page.locator('[data-node]').filter({ hasText: 'Apple Music' }).last();
			await expect(song).toBeVisible();
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(node).toBeVisible();
			await page.getByTitle('Redo', { exact: true }).click();
			await expect(song).toBeVisible();
			await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
			await page.reload();
			await expect(song).toBeVisible();
			await page.getByRole('button', { name: 'Preview', exact: true }).click();
			const load = page.getByRole('button', { name: /Apple Music.*Load player/ });
			await expect(load).toBeVisible();
			expect(requests).toEqual([]);
			await load.click();
			await expect(page.locator('iframe[title="Apple Music song"]')).toHaveAttribute(
				'src',
				'https://embed.music.apple.com/us/song/5678'
			);
		});
	});
