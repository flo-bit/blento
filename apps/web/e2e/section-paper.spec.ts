import { test, expect } from '@playwright/test';
for (const width of [1200, 320]) {
	test.describe(`paper at ${width}`, () => {
		test.use({
			viewport: { width, height: 760 },
			hasTouch: width === 320,
			colorScheme: width === 320 ? 'dark' : 'light'
		});
		test('upload, shade and crop the actual section paper without adding a content row', async ({
			page,
			baseURL
		}, info) => {
			test.setTimeout(110000);
			const origin = new URL(baseURL!).origin;
			await page.route('**/*', (route) =>
				new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
					? route.continue()
					: route.abort()
			);
			await page.routeWebSocket('**/*', (socket) => socket.close());
			await page.goto('/edit/try');
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await button('Templates').click({ timeout: 40000 });
			await page.getByRole('button', { name: /^Product/ }).click();
			await button('Start editing').click();
			const split = page.locator('[data-story=split]');
			await split.getByRole('textbox', { name: 'Split title' }).fill('Match the stars');
			await split
				.getByRole('textbox', { name: 'Description' })
				.fill('A field guide to the night sky.');
			const style = button('Style Split background');
			await style.click();
			const sheet = page.getByRole('dialog');
			const file = page.waitForEvent('filechooser');
			await button('Add background photo').click();
			const sky = await page.evaluate(() => {
				const canvas = document.createElement('canvas');
				canvas.width = 800;
				canvas.height = 400;
				const context = canvas.getContext('2d')!;
				const fill = context.createLinearGradient(0, 0, 800, 400);
				fill.addColorStop(0, '#2d1268');
				fill.addColorStop(1, '#d03087');
				context.fillStyle = fill;
				context.fillRect(0, 0, 800, 400);
				context.fillStyle = 'white';
				for (let i = 1; i < 110; i++) context.fillRect((i * 127) % 800, (i * i * 17) % 400, 2, 2);
				return canvas.toDataURL();
			});
			await (
				await file
			).setFiles({
				name: 'sky.png',
				mimeType: 'image/png',
				buffer: Buffer.from(sky.split(',')[1], 'base64')
			});
			await sheet.getByRole('slider', { name: 'Background overlay' }).fill('41');
			await page.keyboard.press('Escape');
			await expect(sheet).toHaveCount(0);
			const paper = page.locator('[data-section-photo]');
			await expect(paper).toHaveCSS('--shade', '0.41');
			const crop = paper.getByRole('button', { name: 'Crop image' });
			await crop.click();
			await paper.getByRole('slider', { name: 'Zoom' }).fill('165');
			await paper.getByRole('button', { name: 'Done' }).click();
			await expect(paper.locator('img')).toHaveCSS('--crop-scale', '1.65');
			await expect(page.locator('[data-section]')).toHaveCount(3);
			await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached();
			await page.reload();
			await expect(page.locator('[data-atmo-site=editor]')).toBeVisible({ timeout: 60000 });
			await expect(paper.locator('img')).toHaveCSS('--crop-scale', '1.65');
			await button('Preview').click();
			await expect(paper.locator('img')).toHaveCSS('--crop-scale', '1.65');
			await expect(paper).toHaveCSS('--shade', '0.41');
			await expect(crop).toHaveCount(0);
			await split.scrollIntoViewIfNeeded();
			await page.screenshot({ path: info.outputPath('preview.png'), animations: 'disabled' });
			await button('Edit').click();
			await style.click();
			await button('Remove background photo').click();
			await expect(paper).toHaveCount(0);
			await page.keyboard.press('Escape');
			await page.locator('header').getByRole('button', { name: 'Undo', exact: true }).click();
			await expect(paper.locator('img')).toHaveCSS('--crop-scale', '1.65');
		});
	});
}
