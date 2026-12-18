import { test, expect } from '@playwright/test';

for (const width of [1280, 320]) {
	test(`site pictures, favicons and link previews are independent at ${width}px`, async ({
		page,
		baseURL
	}) => {
		await page.routeWebSocket(/.*/, () => {});
		await page.route(/^https?:/, (route) =>
			route.request().method() === 'GET' &&
			new URL(route.request().url()).origin === new URL(baseURL!).origin
				? route.continue()
				: route.abort()
		);
		await page.setViewportSize({ width, height: 760 });
		await page.emulateMedia({
			colorScheme: width === 320 ? 'dark' : 'light',
			reducedMotion: 'reduce'
		});
		await page.goto('/edit/try');
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const panel = page.getByRole('dialog', { name: 'Site settings' });
		const saved = page.locator('[data-guest-draft="saved"]');
		async function upload(name: string, w: number, h: number, color: string) {
			const png = await page.evaluate(
				({ w, h, color }) => {
					const canvas = document.createElement('canvas');
					canvas.width = w;
					canvas.height = h;
					const ctx = canvas.getContext('2d')!;
					ctx.fillStyle = color;
					ctx.fillRect(0, 0, w, h);
					ctx.fillStyle = '#ffe2a8';
					ctx.beginPath();
					ctx.arc(w / 2, h / 2, h / 3, 0, Math.PI * 2);
					ctx.fill();
					return canvas.toDataURL().split(',')[1];
				},
				{ w, h, color }
			);
			const chooser = page.waitForEvent('filechooser');
			await b(name).click();
			await (
				await chooser
			).setFiles({ name: 'art.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
		}
		async function open() {
			await b('Site settings').click();
			await panel.getByRole('tab', { name: 'Sharing' }).click();
		}
		const icon = panel.getByAltText('Favicon preview');
		const og = panel.getByAltText('Open Graph preview');
		const avatar = page.locator('[data-profile] img').first();
		const head = page.locator('head link[rel=icon]').last();
		await b('Start editing').click();
		await upload('Change site picture', 80, 80, '#ad5cde');
		await expect(avatar).toHaveJSProperty('naturalWidth', 80);
		await open();
		await expect(icon).toHaveAttribute('src', (await avatar.getAttribute('src'))!);
		await expect(panel.getByText('Published sites get a preview')).toBeVisible();
		await upload('Choose Favicon', 64, 64, '#e73873');
		await expect(icon).toHaveJSProperty('naturalWidth', 64);
		await expect(head).toHaveAttribute('href', (await icon.getAttribute('src'))!);
		expect(
			await icon.evaluate(
				async (el) => (await (await fetch((el as HTMLImageElement).src)).blob()).type
			)
		).toBe('image/png');
		await upload('Choose Open Graph image', 1200, 630, '#203c84');
		await expect(og).toHaveJSProperty('naturalWidth', 1200);
		await expect(avatar).toHaveJSProperty('naturalWidth', 80);
		await saved.waitFor();
		await page.reload();
		await open();
		await expect(icon).toHaveJSProperty('naturalWidth', 64);
		await expect(og).toHaveJSProperty('naturalWidth', 1200);
		expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
		await page.screenshot({ path: test.info().outputPath('sharing.png') });
		await b('Use profile picture').click();
		await expect(icon).toHaveJSProperty('naturalWidth', 80);
		await expect(head).toHaveAttribute('href', (await avatar.getAttribute('src'))!);
		await expect(og).toHaveJSProperty('naturalWidth', 1200);
		await b('Use a layout').click();
		await expect(og).toHaveCount(0);
		await page.keyboard.press('Escape');
		await b('Undo').click();
		await open();
		await expect(og).toHaveJSProperty('naturalWidth', 1200);
		await expect(icon).toHaveJSProperty('naturalWidth', 80);
	});
}
