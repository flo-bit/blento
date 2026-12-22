import { test, expect, type Page } from '@playwright/test';

import { legacySheet } from '../src/lib/page-editor/sticker-sheet.fixture.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = (page: Page) => page.locator('[data-guest-draft="saved"]').waitFor();

async function restoreLegacyPersonal(page: Page) {
	await button(page, 'Templates').click();
	await page.getByRole('button', { name: /^Personal/ }).click();
	await button(page, 'Start editing').click();
	await saved(page);
	await expect(page.locator('[data-section=stickers]')).toHaveCount(0);
	await page.evaluate(
		(sheet) =>
			new Promise<void>((resolve, reject) => {
				const open = indexedDB.open('atmo-page-trial');
				open.onerror = () => reject(open.error);
				open.onsuccess = () => {
					const db = open.result;
					const tx = db.transaction('local', 'readwrite');
					const store = tx.objectStore('local');
					const read = store.get('draft');
					read.onsuccess = () => {
						read.result.doc.pages[0].value.sections.splice(2, 0, sheet);
						store.put(read.result, 'draft');
					};
					tx.oncomplete = () => {
						db.close();
						resolve();
					};
					tx.onabort = () => reject(tx.error);
				};
			}),
		legacySheet
	);
	await page.reload();
	await button(page, 'Add sticker').click();
}

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150000);
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	page.on('request', (req) => {
		if (req.method() === 'POST' && !req.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${req.url()}`);
	});
	await page.goto('/edit/try');
	await expect(page.locator('[data-atmo-first-page][data-ready]')).toBeVisible({ timeout: 60000 });
});

test('an untouched Portfolio explains why Preview shows no sections', async ({ page }) => {
	const b = (name: string) => button(page, name);
	await b('Templates').click();
	await page.getByRole('button', { name: /^Portfolio/ }).click();
	await b('Start editing').click();
	await b('Preview').click();
	await expect(page.getByText('Empty and hidden sections don’t appear in Preview.')).toBeVisible();
});

test('the starter offers redo and standalone writing follows the same history as Preview', async ({
	page
}) => {
	const b = (name: string) => button(page, name);
	await page.getByRole('button', { name: /^Sections/ }).click();
	await b('Start editing').click();
	await b('Undo').click();
	await expect(b('Start editing')).toBeVisible();
	await b('Redo').click();
	await b('Undo').click();
	await expect(b('Start editing')).toBeVisible();
	await page.keyboard.press('ControlOrMeta+Shift+z');
	const text = page.getByRole('textbox', { name: 'Text', exact: true });
	await text.fill('A letter to the coast');
	await text.press('Escape');
	await expect(text).not.toBeFocused();
	await b('Undo').click();
	await expect(text).not.toContainText('coast');
	await b('Redo').click();
	await expect(text).toContainText('A letter to the coast');
	await b('Undo').click();
	await text.click();
	await page.keyboard.type('New edition');
	await b('Preview').click();
	await expect(page.locator('[data-preview]')).toContainText('New edition');
	await expect(page.locator('[data-preview]')).not.toContainText('coast');
});

async function startSections(
	page: Page,
	parts: { kind: string; options?: Record<string, string>; frame?: Record<string, string> }[] = [
		{ kind: 'text' },
		{ kind: 'grid' }
	]
) {
	const layout = Buffer.from(JSON.stringify({ version: 1, parts })).toString('base64url');
	await page.goto(`/edit/try#layout=${layout}`);
	await button(page, 'Use this layout').click();
}

test('Text fills its column up to Normal without narrowing Wide or Full backgrounds', async ({
	page
}) => {
	const parts = ['narrow', 'normal', 'wide', 'full'].map((width) => ({
		kind: 'text',
		frame: { width, surface: 'wash' }
	}));
	await startSections(page, [
		...parts,
		{ kind: 'text' },
		{ kind: 'text', frame: { textMeasure: 'narrow' } }
	]);
	const fields = page.getByRole('textbox', { name: 'Text', exact: true });
	for (let i = 0; i < 6; i++)
		await fields.nth(i).fill('Notes from the coast. ' + 'longword'.repeat(12));
	const paragraphs = page.locator('[data-atmo-site=editor] .text-section .prose p');
	for (const preview of [false, true]) {
		if (preview) {
			await button(page, 'Preview').click();
			await expect(page.locator('[data-preview]')).toBeVisible();
		}
		await expect(paragraphs).toHaveCount(6);
		for (const width of [1440, 800, 390]) {
			await page.setViewportSize({ width, height: 900 });
			const sizes = await paragraphs.evaluateAll((ps) =>
				ps.map((p) => {
					const frame = p.closest('.text-section')!.getBoundingClientRect();
					const text = p.getBoundingClientRect();
					return {
						frame: frame.width,
						width: text.width,
						center: text.left + text.width / 2,
						overflow: p.scrollWidth > p.clientWidth
					};
				})
			);
			const [narrow, normal, wide, full, auto, measured] = sizes;
			const gutter = width === 1440 ? 40 : width === 800 ? 24 : 16;
			for (const box of [narrow, normal, auto]) expect(box.width).toBe(box.frame - 2 * gutter);
			for (const box of [narrow, normal, wide, full, auto]) expect(box.center).toBe(width / 2);
			expect(wide.width).toBe(normal.width);
			expect(full.width).toBe(normal.width);
			expect(sizes.some((s) => s.overflow)).toBe(false);
			if (width === 1440) {
				expect([narrow.frame, normal.frame, wide.frame, full.frame]).toEqual([
					576, 896, 1280, 1440
				]);
				expect(measured.width).toBeLessThan(normal.width);
			}
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
		}
		await page.setViewportSize({ width: 1440, height: 900 });
	}
});

test('Escape from Now card insertion returns to the local trigger', async ({ page }) => {
	await startSections(page, [{ kind: 'now' }]);
	const add = button(page, '+ Card');
	await add.press('Enter');
	await expect(page.getByRole('searchbox')).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(add).toBeFocused();
});

for (const [kind, action] of [
	['Image', 'Edit image'],
	['Clock', 'Change timezone']
]) {
	test(`full-width ${kind} opens its editor over the action without widening the page`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1360, height: 900 });
		await startSections(page, [
			{ kind: 'card', frame: { width: 'full' }, options: { frame: 'bleed', height: 'regular' } },
			{ kind: 'grid' }
		]);
		await button(page, 'Choose content').click();
		const picker = kind === 'Image' ? page.waitForEvent('filechooser') : null;
		await page.getByRole('dialog').getByRole('button', { name: kind, exact: true }).click();
		if (picker) await (await picker).setFiles('static/home/corgi.webp');
		const edit = button(page, action);
		await edit.hover();
		const pill = (await edit.locator('.edit-pill').boundingBox())!;
		expect((await edit.boundingBox())!.width).toBe(1360);
		const width = () => page.evaluate(() => document.documentElement.scrollWidth);
		const before = await width();
		await edit.click();
		const panel = page.getByRole('dialog', { name: action });
		await expect(panel).toBeInViewport({ ratio: 1 });
		await expect
			.poll(async () => {
				const box = (await panel.boundingBox())!;
				return Math.hypot(
					box.x + box.width / 2 - pill.x - pill.width / 2,
					box.y + box.height / 2 - pill.y - pill.height / 2
				);
			})
			.toBeLessThan(2);
		expect(await width()).toBe(before);
		await page.setViewportSize({ width: 820, height: 360 });
		await page.evaluate(() => window.scrollTo(0, 300));
		await expect(panel).toBeInViewport({ ratio: 1 });
		await expect.poll(async () => (await panel.boundingBox())!.y).toBeGreaterThan(56);
		expect(await width()).toBe(820);
		await page.keyboard.press('Escape');
		await expect(panel).toHaveCount(0);
		await expect(page.locator('[data-solo] :focus')).toHaveCount(1);
		await button(page, 'Preview').click();
		await expect(edit).toHaveCount(0);
	});
}

test.describe('full-bleed Card section', () => {
	test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });
	test('touch keeps the label and section actions independently reachable', async ({
		page
	}, info) => {
		await startSections(page, [{ kind: 'card', options: { frame: 'bleed' } }]);
		await button(page, 'Choose content').tap();
		await page.getByRole('searchbox').fill('Clock');
		await page.getByRole('option', { name: /^Clock/ }).tap();
		const card = page.locator('[data-solo][data-frame=bleed] [data-node]');
		await expect(card).toHaveAttribute('aria-pressed', 'true');
		// A sized clock puts its own label action in the top left rather than the middle.
		await card.getByRole('button', { name: 'Settings', exact: true }).tap();
		await page.getByRole('radio', { name: 'Analog' }).tap();
		await page.keyboard.press('Escape');
		await button(page, 'Change timezone').tap();
		const sheet = page.getByRole('dialog', { name: 'Change timezone' });
		await expect(sheet.getByText('Timezone', { exact: true })).toBeInViewport({ ratio: 1 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
		await page.keyboard.press('Escape');
		const label = card.getByRole('button', { name: 'Add label' });
		await expect(label).toBeVisible();
		await page.screenshot({ path: info.outputPath('bleed.png'), animations: 'disabled' });
		const bounds = await card.boundingBox();
		const tools = await page.locator('[data-section-handle]').boundingBox();
		expect((await label.boundingBox())!.x).toBeLessThan(bounds!.x + 22);
		expect(tools!.y + tools!.height).toBeLessThanOrEqual(bounds!.y);
		await label.tap({ position: { x: 8, y: 4 } });
		await expect(page.getByRole('textbox', { name: 'Label' })).toBeFocused();
		await page.keyboard.press('Escape');
		await button(page, 'More actions for Clock').tap();
		await expect(page.getByRole('menuitem', { name: 'Delete section' })).toBeVisible();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await button(page, 'Edit section').tap();
		await expect(page.getByRole('radio', { name: 'Full bleed' })).toBeChecked();
	});
});

test('section tools stay at the edge and empty grids still offer direct insertion', async ({
	page
}) => {
	await startSections(page);
	const grid = page.locator('[data-grid-canvas]');
	const tools = grid.locator('[data-section-handle]');
	await grid.hover({ position: { x: 10, y: 12 } });
	await expect(tools).toHaveCSS('opacity', '1');
	await button(page, 'Edit grid').hover();
	await expect(tools).toHaveCSS('opacity', '1');
	const add = grid.getByRole('button', { name: 'Add content', exact: true });
	await add.hover();
	await expect(tools).toHaveCSS('opacity', '0');
	await add.click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await button(page, 'More actions for Grid').press('Enter');
	await page.getByRole('menuitem', { name: 'Duplicate section' }).click();
	await expect(page.locator('[data-section]')).toHaveCount(3);
	await page.locator('header').getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
});

test('insert between sections, style, resize, delete, reorder and undo', async ({ page }) => {
	const b = (name: string) => button(page, name);
	await startSections(page);
	await b('New section after Text').click();
	await b('Quote').click();
	const quote = page.getByRole('textbox', { name: 'Quote', exact: true });
	await quote.fill('Make a small thing.');
	const ids = () =>
		page
			.locator('[data-section]')
			.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-section')));
	expect(await ids()).toEqual(['section-1', 'quote', 'section-2']);
	const edit = b('Edit quote');
	await edit.focus();
	await expect(page.locator('[data-section=quote] [data-section-handle] button')).toHaveCount(2);
	await edit.press('Enter');
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('Serif')).toBeVisible();
	await expect(
		dialog.getByText(/Section style|Section name|Duplicate section|Hide on site|Delete section/)
	).toHaveCount(0);
	await expect(dialog.getByText('Background', { exact: true })).toBeVisible();
	await dialog.getByRole('radio', { name: 'Gradient' }).click();
	await page.keyboard.press('Escape');
	await expect(edit).toBeFocused();
	await b('Resize Quote section from right').press('ArrowRight');
	const more = b('More actions for Quote');
	await more.press('Enter');
	await expect(page.getByRole('menuitem', { name: 'Duplicate section' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(more).toBeFocused();
	await more.press('Enter');
	await page.getByRole('menuitem', { name: 'Delete section' }).click();
	await expect(quote).toHaveCount(0);
	await page.locator('header').getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(quote).toBeVisible();
	await edit.press('ArrowUp');
	expect((await ids())[0]).toBe('quote');
	await page.locator('header').getByRole('button', { name: 'Undo', exact: true }).click();
	expect((await ids())[0]).toBe('section-1');
	await b('Preview').click();
	await expect(page.locator('blockquote')).toHaveCount(1);
	await expect(page.locator('[data-section-handle]')).toHaveCount(0);
	await expect(page.locator('[data-width="wide"][data-surface="gradient"] blockquote')).toHaveText(
		'Make a small thing.'
	);
});

test('a guest can search and place local stickers without a catalog', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.route('**/api/stickers?*', (route) => route.fulfill({ status: 503 }));
	const b = (name: string) => button(page, name);
	await restoreLegacyPersonal(page);
	const picker = page.locator('[data-slot="sticker-picker"]');
	await expect(picker.locator('img')).toHaveCount(20);
	await picker.getByLabel('Search stickers').fill('butterfly');
	await expect(picker.locator('img')).toHaveCount(1);
	await b('Butterfly').click();
	await expect(picker).toHaveCount(0);
	await saved(page);
	await page.reload();
	await expect(page.locator('[data-section="stickers"] img')).toHaveJSProperty('naturalWidth', 512);
});

test('a guest can upload stickers and keep the sheet across reload and Preview', async ({
	page
}) => {
	const b = (name: string) => button(page, name);
	await restoreLegacyPersonal(page);
	const chooser = page.waitForEvent('filechooser');
	await b('Upload sticker').click();
	const file = {
		name: 'cutout.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAD0lEQVR4nGP4HxX1nwEIABGOArM2ixpuAAAAAElFTkSuQmCC',
			'base64'
		)
	};
	await (await chooser).setFiles([file, file]);
	await expect(page.locator('[data-section="stickers"] img')).toHaveCount(2);
	await b('Move sticker right').click();
	await saved(page);
	await page.reload();
	await expect(b('Sticker 2')).toBeVisible();
	await b('Preview').click();
	await expect(page.locator('#stickers img')).toHaveCount(2);
	await expect
		.poll(() =>
			page
				.locator('#stickers img')
				.evaluateAll((imgs) => imgs.every((el) => (el as HTMLImageElement).naturalWidth === 2))
		)
		.toBe(true);
});

test('the sheet only tilts pinned originals while Tilt stickers is on', async ({ page }) => {
	const did = 'did:plc:abcdefghijklmnopqrstuvwx';
	const type = 'blue.moji.collection.item';
	const uri = `at://${did}/${type}/star`;
	const cid = `bafyrei${'a'.repeat(52)}`;
	const inline = { cid: `bafkrei${'b'.repeat(52)}`, mimeType: 'image/png' };
	const previewUrl = `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${inline.cid}@webp`;
	await page.route('**/api/stickers?*', (route) =>
		route.fulfill({
			json: { items: [{ uri, cid, inline, previewUrl, name: 'Star', alt: 'Star' }] }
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
	const b = (name: string) => button(page, name);
	await restoreLegacyPersonal(page);
	await page.locator('[data-slot="sticker-picker"]').getByRole('button', { name: 'Star' }).click();
	await saved(page);
	// Pointer over the published sticker: Kit turns the image toward it, or leaves it flat.
	async function turned() {
		await b('Preview').click();
		const art = page.locator('#stickers img[alt="Star"]');
		await expect(art).toHaveJSProperty('complete', true);
		const r = (await art.boundingBox())!;
		await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
		await page.mouse.move(r.x + r.width * 0.9, r.y + r.height * 0.2, { steps: 4 });
		await page.waitForTimeout(400);
		const transform = await art.evaluate((el) => (el as HTMLElement).style.transform);
		await b('Edit').click();
		return transform;
	}
	expect(await turned()).toContain('rotate');
	const sheet = page.locator('[data-section=stickers]');
	await sheet.hover();
	await sheet.getByRole('button', { name: 'Edit stickers', exact: true }).click();
	await page.getByRole('checkbox', { name: 'Tilt stickers' }).uncheck();
	await page.keyboard.press('Escape');
	await saved(page);
	expect(await turned()).toBe('');
});

test('a layout link is optional, opens with consent and never replaces an existing draft', async ({
	page
}) => {
	page.setDefaultTimeout(12000);
	const b = (name: string) => button(page, name);
	await page.evaluate(() =>
		Object.defineProperty(navigator, 'clipboard', {
			value: {
				writeText: async (value: string) => {
					document.body.dataset.clip = value;
				}
			}
		})
	);
	if ((await b('Templates: Blank').getAttribute('aria-expanded')) !== 'true')
		await b('Templates: Blank').click();
	await b('Links').click();
	await b('Start editing: Links').click();
	const original = await page.locator('[data-section]').first().getAttribute('data-section');
	await b('Site settings').click();
	await page.getByLabel('Site name', { exact: true }).fill('Secret sender');
	await page.getByText('Share this page’s layout').click();
	const share = page.getByRole('checkbox', { name: /Build a page like this/ });
	await expect(share).not.toBeChecked();
	await share.check();
	await b('Copy layout link').click();
	const url = await page.locator('body').getAttribute('data-clip');
	expect(url).toContain('/edit/try#layout=');
	const hash = new URL(url!).hash;
	expect(Buffer.from(hash.slice(8), 'base64url').toString()).not.toMatch(
		/Secret sender|App directory|atmo.tools|https?:/
	);
	await page.keyboard.press('Escape');
	await saved(page);
	await page.reload();
	await b('Site settings').click();
	await page.getByText('Share this page’s layout').click();
	await expect(share).toBeChecked();
	await page.keyboard.press('Escape');
	await page.goto('about:blank');
	await page.goto(`/edit/try${hash}`);
	await b('Not now').click();
	await expect(page).toHaveURL(/\/edit\/try$/);
	await page.goto('about:blank');
	await page.goto(`/edit/try${hash}`);
	await b('Add as new page').click();
	await expect(page.locator('[data-section="section-1"]')).toBeVisible();
	await b('Undo').click();
	await expect(page.locator(`[data-section="${original}"]`)).toBeVisible();
	await expect(page.getByText('App directory', { exact: true })).toBeVisible();
	await b('Site settings').click();
	await expect(page.getByLabel('Site name', { exact: true })).toHaveValue('Secret sender');
});

test('a layout can start a guest draft at 320px without importing the sender', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 680 });
	const code = Buffer.from(
		JSON.stringify({ version: 1, parts: [{ kind: 'hero' }, { kind: 'quote' }], name: 'Not mine' })
	).toString('base64url');
	await page.goto('about:blank');
	await page.goto(`/edit/try#layout=${code}`);
	await button(page, 'Use this layout').click({ timeout: 15000 });
	await expect(page.locator('[data-section]')).toHaveCount(2);
	await expect(page.getByText('Not mine')).toHaveCount(0);
	await expect(page).toHaveURL(/\/edit\/try$/);
	await saved(page);
	await page.reload();
	await expect(page.locator('[data-section]')).toHaveCount(2);
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('heading and body fonts work independently through Undo, a draft and phone Preview', async ({
	page
}) => {
	page.setDefaultTimeout(14000);
	await page.setViewportSize({ width: 320, height: 680 });
	const b = (name: string) => button(page, name);
	await b('Start editing: Blank').click();
	const title = page.getByRole('textbox', { name: 'Site name' });
	await title.fill('North');
	const body = page.locator('[data-profile]').getByRole('textbox', { name: 'Description' });
	await body.fill('Evening edition');
	await b('Design').click();
	await page.getByRole('button', { name: /^Customize/ }).click();
	const font = (name: string) => page.getByRole('combobox', { name, exact: true });
	await font('Headings').selectOption('source-serif-4');
	await font('Body text').selectOption('nunito');
	await b('Done').click();
	await expect(title).toHaveCSS('font-family', /Source Serif/);
	await expect(body).toHaveCSS('font-family', /Nunito/);
	await b('Undo').click();
	await expect(body).toHaveCSS('font-family', /Geist/);
	await b('Redo').click();
	await saved(page);
	await page.reload();
	await b('Preview').click();
	await expect(page.getByRole('heading', { name: 'North' })).toHaveCSS(
		'font-family',
		/Source Serif/
	);
	await expect(page.getByText('Evening edition', { exact: true })).toHaveCSS(
		'font-family',
		/Nunito/
	);
});

test('Gallery and Carousel share a single scrolling layout row in Structure at 320px', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 680 });
	await startSections(page, [{ kind: 'gallery' }]);
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	const change = page.getByRole('group', { name: 'Layout', exact: true });
	await expect(change).toHaveCount(0);
	await page.locator('[data-order-row] button[aria-expanded=false]').click();
	await expect(change.getByRole('radio', { name: 'Gallery' })).toBeChecked();
	expect(await change.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
	const tops = await change
		.getByRole('radio')
		.evaluateAll((buttons) => buttons.map((el) => el.offsetTop));
	expect(new Set(tops).size).toBe(1);
	await expect(change.getByRole('radio', { name: 'Carousel' })).toHaveCount(0);
	const carousel = page
		.getByRole('group', { name: 'Gallery presentation' })
		.getByRole('radio', { name: 'Carousel' });
	await carousel.click();
	await expect(carousel).toBeChecked();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
