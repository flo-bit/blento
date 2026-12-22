import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';

for (const width of [1360, 390])
	test.describe(`List at ${width}`, () => {
		test.use({
			viewport: { width, height: 844 },
			hasTouch: width === 390,
			isMobile: width === 390,
			reducedMotion: 'reduce'
		});
		test('mixed paste, source editing, order, Undo and draft restore', async ({
			page,
			baseURL
		}) => {
			const requests: string[] = [];
			await page.route('**/*', (route) => {
				const url = new URL(route.request().url());
				if (url.origin === baseURL && route.request().method() === 'GET') return route.continue();
				if (/spotify|music.apple|youtube/.test(url.hostname)) requests.push(url.href);
				return route.abort();
			});
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			const shot = async (name: string) => {
				if (process.env.LIST_SHOTS)
					await page.screenshot({
						path: `${process.env.LIST_SHOTS}/${width}-${name}.png`,
						fullPage: true
					});
			};
			await page.goto('/edit/try');
			await start(page, 'List');
			const list = page.locator('[data-section=links]');
			const rows = list.locator('[data-row] [data-node]');
			await list.getByRole('button', { name: 'Add content', exact: true }).click();
			await button('Clock').click();
			await expect(rows).toHaveCount(1);
			await page.evaluate(() => {
				const clipboardData = new DataTransfer();
				clipboardData.setData(
					'text/plain',
					'https://open.spotify.com/track/abc\nhttps://www.instagram.com/sol.example\nhttps://youtu.be/abcd1234XYZ'
				);
				document.body.dispatchEvent(
					new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })
				);
			});
			await expect(rows).toHaveCount(4);
			await expect(rows.nth(1)).toContainText('Spotify');
			await expect(rows.nth(2)).toHaveAttribute('aria-label', 'Link');
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(rows).toHaveCount(1);
			await button('Redo').click();
			await expect(rows).toHaveCount(4);
			await rows.nth(1).focus();
			const change = button('Change music');
			if (width === 390) await change.tap();
			else await change.click();
			const url = page.getByRole('dialog').locator('input[type=url]');
			await expect(url).toHaveValue('https://open.spotify.com/track/abc');
			await url.fill('https://music.apple.com/us/album/demo/1234?i=5678');
			await url.press('Enter');
			await expect(rows.nth(1)).toContainText('Apple Music');
			await rows.nth(1).press('ArrowDown');
			await expect(rows.nth(2)).toContainText('Apple Music');
			await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
			await page.reload();
			await expect(rows.nth(2)).toContainText('Apple Music');
			await shot('editor');
			await button('Preview').click();
			const preview = page.locator('[data-preview]');
			await expect(preview.locator('a[href*="instagram.com/sol.example"]')).toHaveCount(1);
			await expect(preview.getByRole('button', { name: /Apple Music.*Load player/ })).toBeVisible();
			await expect(preview.locator('iframe')).toHaveCount(0);
			await shot('preview');
			const ratios = await preview
				.locator('[data-solo] > div')
				.evaluateAll((nodes) => nodes.map((el) => el.clientWidth / el.clientHeight));
			expect(ratios).toHaveLength(2);
			// Default Lists are narrow even on desktop.
			expect(ratios[0]).toBeCloseTo(0.9, 1);
			expect(ratios[1]).toBeCloseTo(16 / 9, 1);
			expect(requests).toEqual([]);
		});
		test('Drawing stays contained, with cancel and Undo for replacement', async ({
			page,
			baseURL
		}) => {
			await page.route('**/*', (route) =>
				new URL(route.request().url()).origin === baseURL && route.request().method() === 'GET'
					? route.continue()
					: route.abort()
			);
			await page.goto('/edit/try');
			await start(page, 'List');
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await button('Add content').click();
			await button('Drawing').click();
			const canvas = page.getByRole('img', { name: 'Drawing canvas' });
			await canvas.click({ position: { x: 24, y: 30 } });
			await button('Add drawing').click();
			const image = page.locator('[data-row] [data-solo] img');
			await expect(image).toHaveCSS('object-fit', 'contain');
			const before = await image.getAttribute('src');
			await button('Edit drawing').click();
			await expect(button('Done')).toBeDisabled();
			await button('Cancel').click();
			await expect(image).toHaveAttribute('src', before!);
			await button('Edit drawing').click();
			await canvas.click({ position: { x: 100, y: 105 } });
			await button('Done').click();
			await expect(image).not.toHaveAttribute('src', before!);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(image).toHaveAttribute('src', before!);
			await button('Preview').click();
			const preview = page.locator('[data-preview] [data-solo] img');
			await expect(preview).toHaveAttribute('src', before!);
			await expect(preview).toHaveCSS('object-fit', 'contain');
		});
		test('explicit social icon, map setup and editable label', async ({ page, baseURL }) => {
			await page.route('**/*', (route) => {
				const url = new URL(route.request().url());
				if (url.origin !== baseURL) return route.abort();
				if (url.pathname === '/api/geocoding')
					return route.fulfill({
						json: {
							place: {
								lat: '52.517',
								lon: '13.39',
								zoom: 11,
								name: 'Berlin',
								label: 'Berlin, Germany'
							}
						}
					});
				return route.request().method() === 'GET' ? route.continue() : route.abort();
			});
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await page.goto('/edit/try');
			await start(page, 'List');
			await button('Add content').click();
			await button('Social icons').click();
			await button('One large icon').click();
			const dialog = page.getByRole('dialog');
			await dialog.getByLabel('URL').fill('instagram.com/example');
			await dialog.getByRole('button', { name: 'Add link', exact: true }).click();
			await expect(page.locator('[data-social-look]')).toHaveCount(1);
			await button('Add content').click();
			await button('Map').click();
			await dialog.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
			await button('Find').click();
			await expect(dialog.getByText('Berlin, Germany')).toBeVisible();
			await button('Add map').click();
			const card = page.locator('[data-node][aria-label=Map]');
			await card.getByRole('button', { name: 'Add label' }).click();
			const label = card.getByRole('textbox', { name: 'Label' });
			await label.fill('Home');
			await label.press('Enter');
			await expect(card.getByText('Home', { exact: true })).toHaveCount(1);
			await card.locator('[data-settings-button]').click();
			await expect(dialog.getByRole('radio', { name: 'Watercolor' })).toBeVisible();
			await page.keyboard.press('Escape');
			await button('Preview').click();
			const preview = page.locator('[data-preview]');
			await expect(preview.getByText('Home', { exact: true })).toHaveCount(1);
			await expect(preview.locator('a[href*="instagram.com/example"]')).toHaveCount(1);
		});
	});
