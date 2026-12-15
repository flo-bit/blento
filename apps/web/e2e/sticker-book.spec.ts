import { expect, test, type Locator } from '@playwright/test';

async function center(el: Locator) {
	const r = (await el.boundingBox())!;
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}

test('starter stickers snap to a gallery print and stay on that photo at 320px', async ({
	page,
	baseURL
}, info) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.route('**/api/stickers?*', (route) => route.fulfill({ json: { items: [] } }));
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	const open = async () => {
		await b('Add').click();
		await page.locator('[data-choice=sticker]').click();
	};
	const shot = (name: string) =>
		page.screenshot({ path: info.outputPath(`${name}.png`), animations: 'disabled' });
	const drag = async (el: Locator, x: number, y: number) => {
		await el.hover({ trial: true });
		const start = await center(el);
		await page.mouse.move(start.x, start.y);
		await page.mouse.down();
		await page.mouse.move(x, y, { steps: 10 });
	};
	await page.goto('/edit/try');
	await b('Templates').click({ timeout: 60000 });
	await b('Start editing').click();
	await page.getByLabel('Site name', { exact: true }).fill('Mira’s sketchbook');
	await page
		.getByLabel('Description', { exact: true })
		.fill('Day 06 · Two tiny paintings from the ferry back.');
	const illustrations = await page.evaluate(() =>
		['#f2ba6e', '#f3816d'].map((sky, i) => {
			const canvas = document.createElement('canvas');
			canvas.width = 600;
			canvas.height = 460;
			const c = canvas.getContext('2d')!;
			c.fillStyle = sky;
			c.fillRect(0, 0, 600, 460);
			c.fillStyle = i ? '#ffe4ad' : '#dd4430';
			c.beginPath();
			c.arc(i ? 350 : 173, 130, 74, 0, 2 * Math.PI);
			c.fill();
			c.fillStyle = i ? '#23396a' : '#186ca0';
			c.fillRect(0, 230, 600, 230);
			c.fillStyle = '#ffefbc';
			c.translate(i ? 70 : 360, 120);
			c.fill(
				new Path2D('M90 0 L84 150 7 150Z M102 40 L158 150 101 150Z M0 162 H172 L136 190 H30Z')
			);
			return canvas.toDataURL();
		})
	);
	await page.getByLabel('Upload images').setInputFiles(
		illustrations.map((data, i) => ({
			name: `sea-${i}.png`,
			mimeType: 'image/png',
			buffer: Buffer.from(data.split(',')[1], 'base64')
		}))
	);
	const tiles = page.locator('[data-media-id]');
	await expect(tiles).toHaveCount(2);
	await open();
	await expect(b('Daisy')).toBeVisible();
	await expect(page.getByRole('group', { name: 'Paper and ink' })).toHaveCount(0);
	await shot('book');
	await b('Daisy').click();
	const art = page.locator('[data-artwork]');
	await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 512);
	const photo = tiles.first();
	const r = (await photo.boundingBox())!;
	const sticker = b('Move sticker');
	const originPoint = await center(sticker);
	await page.keyboard.down('Alt');
	await drag(sticker, r.x + r.width / 2 + 3, r.y + 3);
	await expect(page.locator('[data-sticker-guide]:visible')).toHaveCount(0);
	await page.keyboard.up('Alt');
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(page.locator('[data-sticker-guide]')).toHaveCount(0);
	expect(await center(sticker)).toEqual(originPoint);
	await drag(sticker, r.x + r.width / 2 + 3, r.y + 3);
	await expect(page.locator('[data-sticker-guide]:visible')).toHaveCount(2);
	await expect(page.locator('[data-sticker-target]')).toHaveAttribute(
		'data-sticker-target',
		(await photo.getAttribute('data-media-id'))!
	);
	await shot('align');
	await page.mouse.up();
	await expect(page.locator('[data-sticker-guide]')).toHaveCount(0);
	await b('Undo').click();
	expect(await center(sticker)).toEqual(originPoint);
	await b('Redo').click();
	await sticker.click();
	await expect(b('Unpin sticker')).toBeVisible();
	await open();
	await page.getByLabel('Search stickers').fill('wings');
	await expect(b('Daisy')).toHaveCount(0);
	await expect(b('Butterfly')).toBeVisible();
	const second = (await tiles.last().boundingBox())!;
	await drag(b('Butterfly'), second.x + second.width * 0.85, second.y + second.height * 0.24);
	await page.mouse.up();
	await expect(art).toHaveCount(2);
	await expect(b('Unpin sticker')).toBeVisible();
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(art.last().locator('img')).toHaveJSProperty('naturalWidth', 512, { timeout: 60000 });
	await b('Preview').click();
	for (const width of [1280, 320]) {
		await page.setViewportSize({ width, height: 850 });
		await expect
			.poll(async () => {
				const box = (await photo.boundingBox())!;
				const pos = await center(art.first());
				return Math.hypot(pos.x - box.x - box.width / 2, pos.y - box.y);
			})
			.toBeLessThan(2);
		await expect(page.locator('[data-sticker-target],[data-sticker-guide]')).toHaveCount(0);
		await shot(`journal-${width}`);
	}
	await b('Edit').click();
	await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
	await open();
	await expect(b('Sparkling heart')).toBeVisible();
	await expect(b('Paper & ink')).toHaveCount(0);
	await shot('book-phone');
	await b('Sparkling heart').click();
	await expect(art).toHaveCount(3);
	expect(await art.last().evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
});
