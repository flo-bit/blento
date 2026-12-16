import { expect, test, type Page, type Locator } from '@playwright/test';
const b = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
async function center(el: Locator) {
	const r = (await el.boundingBox())!;
	return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}
async function drag(page: Page, el: Locator, x: number, y: number) {
	await el.hover({ trial: true });
	const start = await center(el);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(x, y, { steps: 10 });
	await page.mouse.up();
}
async function open(page: Page) {
	await b(page, 'Add').click();
	await page.locator('[data-choice="sticker"]').click();
	await expect(page.getByLabel('Search stickers')).toBeVisible();
}

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	await page.route('**/api/stickers?*', (route) => route.fulfill({ json: { items: [] } }));
	page.on('request', (req) => {
		if (req.method() === 'POST' && !req.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${req.url()}`);
	});
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
});

test('drag from the picker directly onto the page, with separate handles and one undo', async ({
	page
}) => {
	await b(page, 'Start editing').click();
	await open(page);
	const art = page.locator('[data-artwork]');
	await drag(page, b(page, 'Daisy'), 356, 320);
	await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 512);
	const at = await center(art);
	expect(Math.hypot(at.x - 356, at.y - 320)).toBeLessThan(2);
	await expect(page.locator('[data-sticker-tools]')).toHaveCount(0);
	const remove = await center(b(page, 'Remove sticker'));
	const layer = await center(b(page, 'Send behind content'));
	expect(remove.x).toBeLessThan(at.x);
	expect(layer.x).toBeGreaterThan(at.x);
	expect(Math.max(remove.y, layer.y)).toBeLessThan(at.y);
	const rotate = await center(b(page, 'Rotate sticker'));
	const resize = await center(b(page, 'Resize sticker'));
	expect(rotate.x).toBeCloseTo(at.x, 0);
	expect(rotate.y).toBeLessThan(at.y - 64);
	expect(resize.x).toBeCloseTo(at.x + 64, 0);
	expect(resize.y).toBeCloseTo(at.y + 64, 0);
	await b(page, 'Undo').click();
	await expect(art).toHaveCount(0);
	await open(page);
	await b(page, 'Ribbon').hover({ trial: true });
	const start = await center(b(page, 'Ribbon'));
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(370, 400, { steps: 10 });
	await expect(page.locator('[data-sticker-drag]')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(page.locator('[data-sticker-drag]')).toHaveCount(0);
	await expect(art).toHaveCount(0);
});

test('a Filmstrip pin uses the visible rail instead of the editing controls at 320px', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 800 });
	await b(page, 'Templates').click();
	await b(page, 'Start editing').click();
	await page.getByLabel('Upload images').setInputFiles(
		[1, 2].map((n) => ({
			name: `print-${n}.png`,
			mimeType: 'image/png',
			buffer: Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		}))
	);
	await b(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await page.getByRole('combobox', { name: 'Gallery layout' }).selectOption('Filmstrip');
	await page.keyboard.press('Escape');
	const rail = page.locator('[data-layout=Filmstrip]');
	await expect(rail).toBeVisible();
	await open(page);
	await b(page, 'Daisy').click();
	const art = page.locator('[data-artwork]');
	const mid = await center(rail);
	await drag(page, b(page, 'Move sticker'), mid.x + 45, mid.y - 36);
	await b(page, 'Pin to section').click();
	const offset = async () => (await center(art)).y - (await center(rail)).y;
	const y = await offset();
	await b(page, 'Preview').click();
	await expect.poll(async () => Math.abs((await offset()) - y)).toBeLessThan(2);
});

test('Simple page sticker follows its card in Preview, transforms once per gesture and keeps independent layouts', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await b(page, 'Start editing').click();
	await b(page, 'Add').click();
	await b(page, 'Card').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Link', exact: true }).click();
	await dialog.getByLabel('URL').fill('example.org');
	await dialog.getByLabel('Title').fill('Field notes');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const link = page.locator('[data-sticker-card]');
	await open(page);
	await b(page, 'Butterfly').click();
	const sticker = b(page, 'Move sticker');
	const art = page.locator('[data-artwork]');
	await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 512);
	const pt = await center(link);
	await drag(page, sticker, pt.x, pt.y);
	// Dropped on a card, it stays with that card. Unpin is explicit and survives a nudge.
	await expect(b(page, 'Unpin sticker')).toBeVisible();
	await b(page, 'Unpin sticker').click();
	await expect(b(page, 'Pin to card')).toHaveAttribute('title', 'Move with this card');
	await drag(page, sticker, pt.x + 6, pt.y);
	await expect(b(page, 'Pin to card')).toBeVisible();
	await drag(page, sticker, pt.x, pt.y);
	await b(page, 'Pin to card').click();
	await expect(b(page, 'Unpin sticker')).toBeVisible();
	const initial = await art.getAttribute('style');
	const rotate = b(page, 'Rotate sticker');
	const r = await center(rotate);
	await drag(page, rotate, r.x + 75, r.y + 12);
	await expect(art).not.toHaveAttribute('style', /--angle: 0;/);
	await b(page, 'Undo').click();
	await expect(art).toHaveAttribute('style', initial!);
	await b(page, 'Redo').click();
	await sticker.click();
	const resize = b(page, 'Resize sticker');
	const handle = await center(resize);
	await drag(page, resize, handle.x, handle.y - 28);
	await expect(art).not.toHaveCSS('width', '128px');
	await b(page, 'Send behind content').click();
	await expect(art).toHaveCSS('z-index', '-1');
	await open(page);
	await b(page, 'Select page sticker 1').click();
	await b(page, 'Bring in front').click();
	const desktop = await art.getAttribute('style');
	await page.getByRole('radio', { name: 'Phone' }).click();
	await sticker.click();
	await b(page, 'Unpin sticker').click();
	await sticker.press('Shift+ArrowLeft');
	await page.getByRole('radio', { name: 'Desktop' }).click();
	await expect(art).toHaveAttribute('style', desktop!);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 512, { timeout: 60000 });
	await b(page, 'Preview').click();
	await expect(sticker).toHaveCount(0);
	const live = page.getByRole('link', { name: 'Field notes' });
	await expect
		.poll(async () => {
			const a = await center(art),
				c = await center(live);
			return Math.hypot(a.x - c.x, a.y - c.y);
		})
		.toBeLessThan(3);
	await live.click({ trial: true });
	await b(page, 'Edit').click();
	await sticker.click();
	await b(page, 'Remove sticker').click();
	await expect(art).toHaveCount(0);
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(art).toBeVisible();
});

test('a pinned sticker follows the Zine paper rather than its editing toolbars', async ({
	page
}) => {
	await b(page, 'Templates').click();
	await page.getByRole('button', { name: /^Magazine/ }).click();
	await b(page, 'Start editing').click();
	// Empty sheets are intentionally omitted from the published page.
	await b(page, 'Text').click();
	await page.getByLabel('Layer text').fill('Studio notes');
	await page.getByLabel('Layer text').blur();
	const paper = page.locator('[data-sticker-anchor]');
	await paper.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
	await open(page);
	const r = (await paper.boundingBox())!;
	const x = r.x + r.width * 0.6,
		y = r.y + r.height * 0.46;
	await drag(page, b(page, 'Daisy'), x, y);
	await expect(b(page, 'Pin to section')).toBeEnabled();
	await b(page, 'Pin to section').click();
	await expect(b(page, 'Unpin sticker')).toBeVisible();
	await b(page, 'Preview').click();
	await expect(page.getByRole('region', { name: 'Zine' })).toBeVisible();
	await expect
		.poll(async () => {
			const p = (await paper.boundingBox())!;
			const pos = await center(page.locator('[data-artwork]'));
			return Math.hypot(pos.x - p.x - p.width * 0.6, pos.y - p.y - p.height * 0.46);
		})
		.toBeLessThan(2);
});

test('guest Explore keeps an original reference, without reloading it on every edit', async ({
	page
}) => {
	const did = 'did:plc:abcdefghijklmnopqrstuvwx';
	const type = 'blue.moji.collection.item';
	const uri = `at://${did}/${type}/flower`;
	const cid = `bafyrei${'a'.repeat(52)}`;
	const inline = { cid: `bafkrei${'b'.repeat(52)}`, mimeType: 'image/png' };
	const previewUrl = `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${inline.cid}@webp`;
	let reads = 0,
		changed = false;
	await page.route('**/api/stickers?*', (route) =>
		route.fulfill({
			json: { items: [{ uri, cid, inline, previewUrl, name: 'Paper bloom', alt: 'Paper bloom' }] }
		})
	);
	await page.route('https://plc.directory/**', (route) =>
		route.fulfill({
			json: {
				id: did,
				service: [{ id: '#atproto_pds', serviceEndpoint: 'https://test-pds.invalid' }]
			}
		})
	);
	await page.route('https://test-pds.invalid/xrpc/com.atproto.repo.getRecord?*', (route) => {
		reads++;
		return route.fulfill({
			json: {
				uri,
				cid: changed ? `bafyrei${'c'.repeat(52)}` : cid,
				value: {
					$type: type,
					formats: {
						$type: `${type}#formats_v1`,
						png_128: {
							$type: 'blob',
							mimeType: inline.mimeType,
							size: 68,
							ref: { $link: inline.cid }
						}
					}
				}
			}
		});
	});
	await page.route(previewUrl, (route) =>
		route.fulfill({
			contentType: 'image/png',
			body: Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
				'base64'
			)
		})
	);
	await b(page, 'Start editing').click();
	await open(page);
	await drag(page, b(page, 'Paper bloom'), 440, 284);
	const art = page.locator('[data-artwork]');
	await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 1);
	await b(page, 'Rotate sticker').click();
	await b(page, 'Move sticker').press('ArrowLeft');
	await expect(art).toHaveAttribute('style', /--angle: 15/);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	expect(reads).toBe(1);
	await page.reload();
	await expect(art.locator('img')).toHaveAttribute('src', previewUrl, { timeout: 60000 });
	changed = true;
	await b(page, 'Preview').click();
	await expect.poll(() => reads).toBe(3);
	await expect(art.locator('img')).toHaveCount(0);
	await b(page, 'Edit').click();
	await expect(art).toHaveText('Unavailable');
});

test('a pinned original keeps the material its creator published', async ({ page }) => {
	const did = 'did:plc:abcdefghijklmnopqrstuvwx';
	const type = 'blue.moji.collection.item';
	const uri = `at://${did}/${type}/star`;
	const cid = `bafyrei${'a'.repeat(52)}`;
	const inline = { cid: `bafkrei${'b'.repeat(52)}`, mimeType: 'image/png' };
	const previewUrl = `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${inline.cid}@webp`;
	await page.route('**/api/stickers?*', (route) =>
		route.fulfill({
			json: { items: [{ uri, cid, inline, previewUrl, name: 'Gold star', alt: 'Gold star' }] }
		})
	);
	await page.route('https://plc.directory/**', (route) =>
		route.fulfill({
			json: {
				id: did,
				service: [{ id: '#atproto_pds', serviceEndpoint: 'https://test-pds.invalid' }]
			}
		})
	);
	await page.route('https://test-pds.invalid/xrpc/com.atproto.repo.getRecord?*', (route) =>
		route.fulfill({
			json: {
				uri,
				cid,
				value: {
					$type: type,
					material: { finish: 'foil', color: '#e8b44b' },
					formats: {
						$type: `${type}#formats_v1`,
						png_128: { $type: 'blob', mimeType: 'image/png', size: 68, ref: { $link: inline.cid } }
					}
				}
			}
		})
	);
	await page.route(previewUrl, (route) =>
		route.fulfill({
			contentType: 'image/png',
			body: Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
				'base64'
			)
		})
	);
	await b(page, 'Start editing').click();
	await open(page);
	await drag(page, b(page, 'Gold star'), 440, 284);
	await b(page, 'Preview').click();
	const art = page.locator('[data-artwork]');
	// Kit coats the image with a painted canvas; the image keeps alt text and layout.
	await expect(art.locator('canvas[data-sticker-layer][data-painted]')).toHaveCount(1);
	await expect(art.locator('img[alt="Gold star"]')).toHaveCount(1);
	// The editor shows the same material.
	await b(page, 'Edit').click();
	await expect(art.locator('img[alt="Gold star"]')).toHaveCount(1);
	await expect(art.locator('canvas')).toHaveCount(1);
});

test.describe('phone sticker', () => {
	test.use({
		viewport: { width: 320, height: 760 },
		isMobile: true,
		hasTouch: true,
		colorScheme: 'dark'
	});
	test('lift sideways on touch, then drag onto the page behind the picker', async ({ page }) => {
		await b(page, 'Start editing').tap();
		await open(page);
		const daisy = b(page, 'Daisy');
		await daisy.tap({ trial: true });
		const start = await center(daisy);
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: start.x - 40, y: start.y }]
		});
		await expect(page.locator('[data-sticker-drag]')).toBeVisible();
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: 56, y: 220 }]
		});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		const art = page.locator('[data-artwork]');
		await expect(art).toHaveCount(1);
		await expect
			.poll(async () => {
				const p = await center(art);
				return Math.hypot(p.x - 56, p.y - 220);
			})
			.toBeLessThan(2);
	});
	test('places a manual upload on a blank page without creating a section', async ({ page }) => {
		await b(page, 'Start editing').tap();
		await open(page);
		const chooser = page.waitForEvent('filechooser');
		await b(page, 'Upload sticker').tap();
		await (
			await chooser
		).setFiles({
			name: 'one.png',
			mimeType: 'image/png',
			buffer: Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		});
		const art = page.locator('[data-artwork]');
		await expect(art.locator('img')).toHaveJSProperty('naturalWidth', 1);
		await expect(page.locator('[data-section]')).toHaveCount(0);
		await b(page, 'Rotate sticker').tap();
		await expect(art).toHaveAttribute('style', /--angle: 15/);
		await b(page, 'Resize sticker').tap();
		await expect(art).toHaveCSS('width', '104px');
		const cdp = await page.context().newCDPSession(page);
		const start = await center(art);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: 28, y: 200 }]
		});
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect.poll(async () => (await center(art)).x).toBeLessThan(32);
		const positions = [];
		for (const name of [
			'Rotate sticker',
			'Resize sticker',
			'Remove sticker',
			'Send behind content'
		]) {
			const handle = b(page, name);
			const box = (await handle.boundingBox())!;
			expect(box.x).toBeGreaterThanOrEqual(0);
			expect(box.x + box.width).toBeLessThanOrEqual(320);
			expect(box.y).toBeGreaterThanOrEqual(56);
			const point = await center(handle);
			for (const p of positions)
				expect(Math.hypot(point.x - p.x, point.y - p.y)).toBeGreaterThan(32);
			positions.push(point);
		}
		await expect(b(page, 'Pin to section')).toHaveCount(0);
		await page.screenshot({ path: test.info().outputPath('edge.png') });
		await b(page, 'Preview').tap();
		await expect(page.locator('[data-sticker-tools]')).toHaveCount(0);
		await expect(art).toBeVisible();
	});
});
