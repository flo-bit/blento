import { expect, test, type Page } from '@playwright/test';

import { savedSection } from './fixtures/saved-section.ts';

const plus = (page: Page) => page.locator('[data-plus]');
const search = (page: Page) => page.getByLabel('Search, or paste a link');
const sections = (page: Page) => page.locator('[data-section]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function shot(page: Page, name: string) {
	if (process.env.PLACEMENT_SHOTS)
		await page.screenshot({ path: `${process.env.PLACEMENT_SHOTS}/${name}.png` });
}
async function add(page: Page, query: string) {
	if (query === 'Canvas') return savedSection(page, 'canvas');
	await plus(page).click();
	await search(page).fill(query);
	await search(page).press('Enter');
}
const order = (page: Page) =>
	sections(page).evaluateAll((els) => els.map((el) => el.getAttribute('data-section')));
test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page, context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (r) =>
		new URL(r.request().url()).origin === origin && r.request().method() === 'GET'
			? r.continue()
			: r.abort()
	);
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click({ timeout: 90000 });
	await expect(plus(page)).toBeVisible({ timeout: 60000 });
});
for (const phone of [false, true]) {
	const device = phone ? 'phone' : 'desktop';
	test.describe(`Content groups on ${device}`, () => {
		test.use({
			hasTouch: phone,
			isMobile: phone,
			viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 900 }
		});
		test('Photos waits for files and keeps batches and Grain in their destination', async ({
			page
		}) => {
			const open = async () => {
				await plus(page).click();
				await button(page, 'Photos').click();
			};
			const choose = async () => {
				await open();
				const picker = page.waitForEvent('filechooser');
				await button(page, 'Upload photos').click();
				return await picker;
			};
			const files = ['static/home/corgi.webp', 'static/home/lisbon.webp'];
			const cancel = await choose();
			expect(cancel.isMultiple()).toBe(true);
			await cancel.element().dispatchEvent('cancel');
			await expect(sections(page)).toHaveCount(0);
			await (await choose()).setFiles(files);
			const gallery = page.locator('[data-section] [data-layout=Grid]');
			await expect(gallery.locator('img[data-photo]')).toHaveCount(2);
			await open();
			await button(page, 'Grain gallery').click();
			await page
				.getByLabel('Grain gallery link')
				.fill('https://grain.social/profile/river.example/gallery/album');
			await shot(page, `${device}-grain`);
			await button(page, 'Link gallery').click();
			await expect(gallery.locator('[data-node]')).toHaveCount(3);
			await expect(sections(page)).toHaveCount(1);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(gallery.locator('[data-node]')).toHaveCount(2);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(sections(page)).toHaveCount(0);
			await add(page, 'Grid');
			await (await choose()).setFiles(files);
			await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(2);
			await page.getByTitle('Undo', { exact: true }).click();
			await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(0);
		});
		test('browse, return to a lower tile, search and choose media', async ({ page }) => {
			await plus(page).click();
			const choices = page.locator('[data-choices]');
			await expect(choices.getByRole('heading')).toHaveText([
				'Basics',
				'Media',
				'Social',
				'Widgets',
				'Creative',
				'Reading',
				'Developer'
			]);
			for (const group of ['Basics', 'Media']) {
				const rows = await choices
					.locator(`[data-group=${group}] [data-tile]`)
					.evaluateAll((tiles) => tiles.map((t) => (t as HTMLElement).offsetTop));
				const columns = phone ? 3 : 4;
				expect(rows).toEqual(rows.map((_, i) => rows[i < columns ? 0 : columns]));
				expect(rows[columns]).toBeGreaterThan(rows[0]);
			}
			await shot(page, `${device}-top`);
			await choices.evaluate((el) => (el.scrollTop = el.scrollHeight));
			await expect(button(page, 'My Atmosphere')).toBeInViewport();
			await expect(search(page)).toBeInViewport();
			await shot(page, `${device}-lower`);
			await button(page, 'GitHub').click();
			await button(page, 'Back').click();
			await expect(button(page, 'GitHub')).toBeFocused();
			await expect(button(page, 'My Atmosphere')).toBeInViewport();
			await search(page).fill('Semble');
			await expect(page.getByRole('option')).toContainText('Semble collection');
			await shot(page, `${device}-search`);
			await search(page).clear();
			await button(page, 'Video').click();
			await expect(button(page, 'Latest livestream')).toBeVisible();
			await shot(page, `${device}-video`);
			await button(page, 'Back').click();
			await button(page, 'Photos').click();
			await expect(choices.locator('[data-tile]')).toHaveText([
				'Upload photos',
				'Bluesky photos',
				'Grain gallery'
			]);
			await shot(page, `${device}-photos`);
			await button(page, 'Grain gallery').click();
			await expect(page.getByLabel('Grain gallery link')).toBeVisible();
			await button(page, 'Back').click();
			await button(page, 'Back').click();
			await page.getByRole('tab', { name: 'Layouts' }).click();
			await button(page, 'Gallery').click();
			await expect.poll(() => order(page)).toEqual(['gallery']);
		});
	});
}
test('first links, selected collection, clear selection, seam and local picker', async ({
	page
}) => {
	await expect(plus(page)).toHaveText('');
	await add(page, 'https://example.org/one');
	await expect(page.locator('[data-row]')).toHaveCount(1);
	await add(page, 'https://example.org/two');
	await expect(page.locator('[data-row]')).toHaveCount(2);
	await add(page, 'Grid');
	await expect.poll(() => order(page)).toEqual(['links', 'grid']);
	await add(page, 'Clock');
	await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(1);
	await plus(page).click();
	await shot(page, 'selected-grid');
	await page.getByRole('button', { name: /Adding to Grid, clear selection/ }).click();
	await search(page).fill('https://example.org/three');
	await search(page).press('Enter');
	await expect.poll(() => order(page)).toEqual(['links', 'grid', 'card']);
	await page.locator('[data-section=links] [data-seam=after]').focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('tab', { name: 'Layouts' })).toHaveAttribute('aria-selected', 'true');
	await button(page, 'Gallery').click();
	await expect.poll(() => order(page)).toEqual(['links', 'gallery', 'grid', 'card']);
	const gallery = page.locator('[data-section=gallery]');
	await button(page, 'Edit gallery').click();
	await page.getByRole('radio', { name: 'Masonry' }).click();
	await page.keyboard.press('Escape');
	await gallery.getByRole('button', { name: 'Add content' }).click();
	await expect(page.getByRole('tab', { name: 'Layouts' })).toHaveCount(0);
	await expect(button(page, 'Posts')).toBeVisible();
	await expect(button(page, 'Photos')).toBeVisible();
	await shot(page, 'gallery-picker');
	await search(page).fill('https://example.org/accepted');
	await expect(page.locator('[data-choice=link]')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(search(page)).toHaveCount(0);
	await button(page, 'Undo').click();
	await expect(gallery).toBeVisible();
	await button(page, 'Undo').click();
	await expect.poll(() => order(page)).toEqual(['links', 'grid', 'card']);
});
test('search and arrows follow the active picker panel and keep the destination in apps', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await add(page, 'Grid');
	await add(page, 'Clock');
	await plus(page).click();
	await expect(search(page)).toBeFocused();
	await page.keyboard.type('clock');
	await page.keyboard.press('Enter');
	await expect(page.locator('[data-transfer-grid] [data-node]')).toHaveCount(2);
	await plus(page).click();
	for (const [tab, first, second] of [
		['Content', 'Link', 'Text'],
		['Layouts', 'Header', 'Grid'],
		['Content', 'Link', 'Text']
	]) {
		await page.getByRole('tab', { name: tab }).click();
		await search(page).press('ArrowDown');
		const tile = (name: string) => button(page, name).and(page.locator('[data-tile]'));
		await expect(tile(first)).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(tile(second)).toBeFocused();
		await page.keyboard.press('ArrowUp');
		if (tab === 'Layouts') {
			// Header is on its own row above Grid.
			await expect(tile(first)).toBeFocused();
			await page.keyboard.press('ArrowUp');
		}
		await expect(search(page)).toBeFocused();
	}
	await button(page, 'Posts').click();
	await expect(page.locator('[data-integration]')).toBeVisible();
	await expect(page.getByRole('button', { name: /Adding to Grid, clear selection/ })).toBeVisible();
});
test.describe('touch settings', () => {
	test.use({ hasTouch: true, viewport: { width: 320, height: 844 } });
	test('move or copy a List link without dragging and undo', async ({ page }) => {
		await add(page, 'https://example.org/studio');
		await add(page, 'Grid');
		const row = page.locator('[data-row] [data-node]');
		const cells = page.locator('[data-transfer-grid] [data-node]');
		const settings = async () => {
			await row.tap();
			await row.locator('[data-settings-button]').tap();
		};
		await settings();
		await page.keyboard.press('Escape');
		await expect(cells).toHaveCount(0);
		for (const action of ['Move', 'Copy']) {
			await settings();
			await button(page, action).tap();
			await expect(cells).toHaveCount(1);
			await expect(row).toHaveCount(action === 'Move' ? 0 : 1);
			await page.getByTitle('Undo', { exact: true }).tap();
			await expect(cells).toHaveCount(0);
			await expect(row).toHaveCount(1);
		}
	});
	test('Canvas drawing, section settings and delete remain independently reachable', async ({
		page
	}) => {
		await add(page, 'Canvas');
		const section = page.locator('[data-section=canvas]');
		await button(page, 'Draw').tap();
		await expect(button(page, 'Draw')).toHaveAttribute('aria-pressed', 'true');
		await section.locator('[data-settings=canvas]').tap();
		await expect(page.getByRole('dialog')).toBeVisible();
		await page.keyboard.press('Escape');
		await button(page, 'More actions for Canvas').tap();
		await page.getByRole('menuitem', { name: 'Delete section' }).tap();
		await expect(section).toHaveCount(0);
		await page.getByTitle('Undo', { exact: true }).tap();
		await expect(section).toHaveCount(1);
	});
});
test('Structure, keyboard page creation and sticker search stay reachable', async ({ page }) => {
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Pages' }).click();
	await button(page, 'Add page').click();
	await expect(page.getByLabel('Page title', { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	await plus(page).click();
	await expect(button(page, 'New page')).toHaveCount(0);
	await search(page).fill('Sticker');
	await expect(page.getByRole('option').first()).toContainText('Sticker');
	await search(page).fill('Add page');
	await search(page).press('Enter');
	await page.getByLabel('Page title', { exact: true }).fill('Studio');
	await button(page, 'Add page').last().click();
	await expect(page.getByLabel('Page title', { exact: true })).toHaveCount(0);
});
test('RSS is a native updating section and a tile in a grid', async ({ page }) => {
	const url = 'https://example.org/feed.xml';
	await page.route('**/api/article-discovery?*', (route) =>
		route.fulfill({ json: { kind: 'feed', url, feed: url } })
	);
	async function rss() {
		await add(page, url);
		await expect(page.getByLabel('Article, blog, feed or Atmosphere handle')).toHaveValue(url);
		await button(page, 'Recent articles').click();
	}
	await rss();
	await expect.poll(() => order(page)).toEqual(['list']);
	await add(page, 'Grid');
	await rss();
	await expect.poll(() => order(page)).toEqual(['list', 'grid']);
	await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(1);
	await shot(page, 'rss');
});
async function lift(page: Page, name: string, layout = false) {
	await plus(page).click();
	if (layout) await page.getByRole('tab', { name: 'Layouts' }).click();
	const tile = page.getByRole('dialog', { name: 'Add' }).getByRole('button', { name, exact: true });
	await tile.scrollIntoViewIfNeeded();
	const r = (await tile.boundingBox())!;
	await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
	await page.mouse.down();
	await page.mouse.move(r.x + r.width / 2 - 20, r.y + r.height / 2);
	await expect(page.locator('[data-picker-drag]')).toBeVisible();
	await expect(search(page)).toHaveCount(0);
}
test('drag from Add to grid, cancel setup and Escape, then place a layout at a seam', async ({
	page
}) => {
	await page.setViewportSize({ width: 1320, height: 1000 });
	await add(page, 'Grid');
	const grid = page.locator('[data-transfer-grid]');
	const cards = grid.locator('[data-node]');
	const move = async () => {
		const r = (await grid.boundingBox())!;
		await page.mouse.move(r.x + r.width * 0.76, r.y + r.width * 0.18, { steps: 8 });
	};
	await lift(page, 'Photos');
	await move();
	await page.mouse.up();
	await button(page, 'Grain gallery').click();
	await expect(page.getByLabel('Grain gallery link')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(cards).toHaveCount(0);
	await lift(page, 'Music');
	await move();
	await page.mouse.up();
	await expect(page.getByLabel('Song, album or playlist link')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(cards).toHaveCount(0);
	await lift(page, 'Link');
	await move();
	await expect(page.locator('[data-transfer]')).toHaveCount(1);
	await page.mouse.up();
	await button(page, 'Cancel').click();
	await expect(cards).toHaveCount(0);
	await lift(page, 'Text');
	await move();
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(cards).toHaveCount(0);
	await button(page, 'Undo').click();
	await expect(sections(page)).toHaveCount(0);
	await button(page, 'Redo').click();
	await lift(page, 'Clock');
	await move();
	await shot(page, 'drop-grid');
	await page.mouse.up();
	await expect(cards).toHaveCount(1);
	const bounds = (await grid.boundingBox())!;
	expect((await cards.boundingBox())!.x).toBeGreaterThan(bounds.x + bounds.width * 0.45);
	await lift(page, 'Gallery', true);
	const ghost = page.locator('[data-picker-drag] [data-picker-art]');
	await expect(ghost.locator('clipPath[id]')).toHaveCount(5);
	expect(
		await ghost.evaluate((svg) =>
			Array.from(svg.querySelectorAll('[clip-path]')).every((group) => {
				const id = group.getAttribute('clip-path')!.slice(5, -1);
				return (
					svg.contains(document.getElementById(id)) &&
					document.querySelectorAll(`#${CSS.escape(id)}`).length === 1
				);
			})
		)
	).toBe(true);
	const r = (await sections(page).first().boundingBox())!;
	await page.mouse.move(r.x + r.width * 0.35, r.y + 50, { steps: 9 });
	await expect(page.locator('[data-drop-side=before]')).toHaveCount(1);
	await shot(page, 'drop-before');
	await page.mouse.up();
	await expect.poll(() => order(page)).toEqual(['gallery', 'grid']);
	await button(page, 'Undo').click();
	await expect.poll(() => order(page)).toEqual(['grid']);
});
test('drop onto the freeform Canvas and undo the card and host together', async ({ page }) => {
	await page.setViewportSize({ width: 1320, height: 1000 });
	await add(page, 'Canvas');
	const frame = page.locator('.canvas-frame');
	await expect(frame).toBeVisible();
	await lift(page, 'Clock');
	const r = (await frame.boundingBox())!;
	const x = r.x + r.width * 0.73,
		y = r.y + r.height * 0.33;
	await page.mouse.move(x, y, { steps: 10 });
	await expect(page.locator('[data-transfer]')).toHaveCount(1);
	await shot(page, 'canvas-target');
	await page.mouse.up();
	const card = frame.locator('.placement');
	await expect(card).toBeVisible();
	const box = (await card.boundingBox())!;
	expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThan(4);
	expect(Math.abs(box.y + box.height / 2 - y)).toBeLessThan(4);
	await button(page, 'Undo').click();
	await expect(card).toHaveCount(0);
	await expect(frame).toBeVisible();
});
test('a Grid item can move back through Canvas selection settings', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 950 });
	await add(page, 'Canvas');
	await add(page, 'Grid');
	await add(page, 'https://example.org/studio');
	const cell = page.locator('[data-transfer-grid] [data-node]');
	const id = await cell.getAttribute('data-node');
	const host = page.locator(`[data-canvas-editor] [data-node="${id}"]`);
	await cell.press('Shift+F10');
	await button(page, 'Move').press('Enter');
	await expect(host).toHaveCount(1);
	await expect(cell).toHaveCount(0);
	await host.scrollIntoViewIfNeeded();
	await host.click();
	await button(page, 'More').click();
	await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
	await button(page, 'Move').click();
	await expect(cell).toHaveAttribute('data-node', id!);
	await expect(host).toHaveCount(0);
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(host).toHaveCount(1);
});
test('drag an existing link List to Grid and back with identity, undo, redo and reload', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 1120 });
	await add(page, 'https://example.org/studio');
	await add(page, 'Grid');
	const row = page.locator('[data-row]');
	const grid = page.locator('[data-transfer-grid]');
	const id = await row.locator('[data-node]').getAttribute('data-node');
	const tile = grid.locator(`[data-node="${id}"]`);
	const box = (await grid.boundingBox())!;
	await row.locator('> button[aria-hidden]').hover();
	await page.mouse.down();
	await page.mouse.move(box.x + 120, box.y + 120, { steps: 12 });
	await shot(page, 'move-grid');
	await page.mouse.up();
	await expect(tile).toBeVisible();
	await expect(row).toHaveCount(0);
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(row).toHaveCount(1);
	await button(page, 'Redo').click();
	await expect(tile).toBeVisible();
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
	await expect(tile).toBeVisible();
	const list = (await page.locator('[data-list-rows]').boundingBox())!;
	await tile.hover();
	await page.mouse.down();
	await page.mouse.move(list.x + list.width / 2, list.y + list.height / 2, { steps: 15 });
	await shot(page, 'move-back');
	await expect(page.locator('[data-section=links]')).toHaveAttribute(
		'data-transfer',
		'Move to List'
	);
	await page.mouse.up();
	await expect(row.locator(`[data-node="${id}"]`)).toBeVisible();
	await button(page, 'Preview').click();
	await expect(page.locator('a[href="https://example.org/studio"]')).toBeVisible();
});
test('a platform found by name starts its address when clicked or dragged', async ({ page }) => {
	await page.setViewportSize({ width: 1320, height: 1000 });
	await add(page, 'Grid');
	const grid = page.locator('[data-transfer-grid]');
	const url = page.getByRole('dialog').getByLabel('URL');
	for (const name of ['Big social icon', 'Social icons']) {
		const option = page.getByRole('option').filter({ hasText: name });
		// Click.
		await plus(page).click();
		await search(page).fill('instagram');
		await option.click();
		await expect(url).toHaveValue('instagram.com/');
		await button(page, 'Cancel').click();
		// Drag onto the Grid.
		await plus(page).click();
		await search(page).fill('instagram');
		const r = (await option.boundingBox())!;
		await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
		await page.mouse.down();
		await page.mouse.move(r.x + r.width / 2 - 20, r.y + r.height / 2);
		await expect(page.locator('[data-picker-drag]')).toBeVisible();
		const g = (await grid.boundingBox())!;
		await page.mouse.move(g.x + g.width * 0.7, g.y + g.height * 0.3, { steps: 8 });
		await page.mouse.up();
		await expect(url).toHaveValue('instagram.com/');
		await button(page, 'Cancel').click();
		await expect(grid.locator('[data-node]')).toHaveCount(0);
	}
});

// The dashed footprint drawn in a Grid while something is held over it, in page pixels.
const footprint = (page: Page) =>
	page.locator('section[data-transfer] [data-transfer-grid]').evaluate((grid) => {
		const box = grid.getBoundingClientRect();
		const mark = getComputedStyle(grid, '::after');
		const scale = box.width / (grid as HTMLElement).offsetWidth;
		return [
			box.x + parseFloat(mark.left) * scale,
			// Capture scroll in the same frame as the footprint, even during edge autoscroll.
			box.y + scrollY + parseFloat(mark.top) * scale,
			parseFloat(mark.width) * scale,
			parseFloat(mark.height) * scale
		].map(Math.round);
	});
const boxes = (page: Page) =>
	page.locator('[data-transfer-grid] > [data-node]').evaluateAll((els) =>
		Object.fromEntries(
			els.map((el) => {
				const r = el.getBoundingClientRect();
				return [
					el.getAttribute('data-node')!,
					[r.x, r.y + scrollY, r.width, r.height].map(Math.round)
				];
			})
		)
	);
const settled = async (page: Page) => {
	let last = '';
	await expect
		.poll(async () => {
			const now = JSON.stringify(await boxes(page));
			const same = now === last;
			last = now;
			return same;
		})
		.toBe(true);
	return boxes(page);
};
/** Holds a tile from Add over the Grid, at fractions of the grid's width from its corner. */
async function hold(page: Page, name: string, fx: number, fy: number) {
	await lift(page, name);
	const r = (await page.locator('[data-transfer-grid]').boundingBox())!;
	await page.mouse.move(r.x + r.width * fx, r.y + r.width * fy, { steps: 8 });
	await expect(page.locator('section[data-transfer]')).toHaveCount(1);
	const ghost = (await page.locator('[data-picker-drag]').boundingBox())!;
	// The copy of the tile is held under the pointer, large enough to see.
	expect(ghost.width).toBeGreaterThan(60);
	expect(ghost.height).toBeGreaterThan(40);
	return footprint(page);
}
for (const device of ['Desktop', 'Phone']) {
	test(`a card from Add lands on the footprint shown, in the ${device} layout`, async ({
		page
	}) => {
		await page.setViewportSize({ width: 1320, height: 950 });
		await add(page, 'Grid');
		if (device === 'Phone') await page.getByRole('radio', { name: 'Phone' }).click();
		const cards = page.locator('[data-transfer-grid] > [data-node]');
		const drop = async (fx: number, fy: number, count: number, name = 'Clock') => {
			const before = await settled(page);
			const shown = await hold(page, name, fx, fy);
			await shot(page, `footprint-${device}-${count}`);
			await page.mouse.up();
			await expect(cards).toHaveCount(count);
			const after = await settled(page);
			const id = Object.keys(after).find((key) => !(key in before))!;
			// Released where it was shown, and nothing else moved.
			expect(after[id]).toEqual(shown);
			for (const key of Object.keys(before)) expect(after[key]).toEqual(before[key]);
			return shown;
		};
		// Free space: the place under the pointer, not the first free one.
		const first = await drop(0.75, 0.12, 1);
		const grid = (await page.locator('[data-transfer-grid]').boundingBox())!;
		if (device === 'Desktop') expect(first[0]).toBeGreaterThan(grid.x + grid.width * 0.45);
		// Released over that card: the nearest free place, straight below it.
		const second = await drop(0.75, 0.16, 2);
		expect(second[0]).toBe(first[0]);
		expect(second[1]).toBeGreaterThan(first[1]);
		// One undo step each, and the same place again on redo.
		const placed = await settled(page);
		await button(page, 'Undo').click();
		await expect(cards).toHaveCount(1);
		await button(page, 'Redo').click();
		await expect(cards).toHaveCount(2);
		expect(await settled(page)).toEqual(placed);
		// Scrolled, with a setup dialog between the release and the card.
		await drop(0.25, 0.9, 3);
		await page.evaluate(() => window.scrollTo(0, 260));
		await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
		const before = await settled(page);
		const shown = await hold(page, 'Link', 0.8, device === 'Desktop' ? 0.85 : 1.6);
		await page.mouse.up();
		const url = page.getByRole('dialog').getByLabel('URL');
		await url.fill('https://example.org/studio');
		await url.press('Enter');
		await expect(cards).toHaveCount(4);
		const after = await settled(page);
		const id = Object.keys(after).find((key) => !(key in before))!;
		expect(after[id]).toEqual(shown);
		for (const key of Object.keys(before)) expect(after[key]).toEqual(before[key]);
		// Escape while holding adds nothing; a plain click still adds to the first free place.
		await hold(page, 'Clock', 0.5, 0.3);
		await page.keyboard.press('Escape');
		await page.mouse.up();
		await expect(page.locator('[data-picker-drag]')).toHaveCount(0);
		await expect(cards).toHaveCount(4);
		await plus(page).click();
		await page.getByRole('dialog', { name: 'Add' }).getByRole('button', { name: 'Clock' }).click();
		await expect(cards).toHaveCount(5);
	});
}
test('a drop beside a List row or below the last section lands at the nearest place', async ({
	page
}) => {
	await page.setViewportSize({ width: 1320, height: 950 });
	await add(page, 'https://example.org/one');
	await add(page, 'https://example.org/two');
	await add(page, 'Grid');
	const rows = page.locator('[data-row] [data-node]');
	const ids = () => rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-node')));
	const [one, two] = await ids();
	await plus(page).click();
	await search(page).fill('https://example.org/three');
	const option = (await page.getByRole('option').first().boundingBox())!;
	await page.mouse.move(option.x + option.width / 2, option.y + option.height / 2);
	await page.mouse.down();
	await page.mouse.move(option.x + option.width / 2 - 20, option.y + option.height / 2);
	// In the gap just above the second row, not on a row.
	const second = (await rows.nth(1).boundingBox())!;
	await page.mouse.move(second.x + second.width / 2, second.y - 4, { steps: 8 });
	await expect(page.locator('[data-insert]')).toHaveCount(1);
	await shot(page, 'list-between');
	await page.mouse.up();
	await expect(rows).toHaveCount(3);
	const now = await ids();
	expect([now[0], now[2]]).toEqual([one, two]);
	await button(page, 'Undo').click();
	await expect(rows).toHaveCount(2);
	// Below the last section: still into the Grid, under the pointer's columns.
	const cards = page.locator('[data-transfer-grid] > [data-node]');
	await lift(page, 'Clock');
	const grid = (await page.locator('[data-transfer-grid]').boundingBox())!;
	await page.mouse.move(grid.x + grid.width * 0.8, grid.y + grid.height + 140, { steps: 8 });
	await expect(page.locator('section[data-transfer]')).toHaveCount(1);
	const shown = await footprint(page);
	await page.mouse.up();
	await expect(cards).toHaveCount(1);
	const placed = Object.values(await settled(page))[0];
	expect(placed).toEqual(shown);
	expect(placed[0]).toBeGreaterThan(grid.x + grid.width * 0.45);
});
test('a card dragged out of its Grid is followed by a copy and returns on Escape', async ({
	page
}) => {
	await page.setViewportSize({ width: 1320, height: 950 });
	await add(page, 'https://example.org/one');
	await add(page, 'Grid');
	await add(page, 'Clock');
	const card = page.locator('[data-transfer-grid] > [data-node]');
	const before = await settled(page);
	const from = (await card.boundingBox())!;
	const row = (await page.locator('[data-row]').boundingBox())!;
	await page.mouse.move(from.x + 40, from.y + 40);
	await page.mouse.down();
	await page.mouse.move(from.x + 70, from.y + 70, { steps: 4 });
	await expect(page.locator('[data-picker-drag]')).toHaveCount(0);
	await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2, { steps: 10 });
	const ghost = page.locator('[data-picker-drag]');
	await expect(ghost).toBeVisible();
	const held = (await ghost.boundingBox())!;
	expect(held.y).toBeLessThan(row.y + row.height);
	await expect(page.locator('[data-section=links]')).toHaveAttribute(
		'data-transfer',
		'Move to List'
	);
	await shot(page, 'move-ghost');
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(ghost).toHaveCount(0);
	expect(await settled(page)).toEqual(before);
	await expect(page.locator('[data-row]')).toHaveCount(1);
});
test('deleting a Grid card raises the cards under it in one undo step that survives a reload', async ({
	page
}) => {
	await page.setViewportSize({ width: 1320, height: 950 });
	await add(page, 'Grid');
	const cards = page.locator('[data-transfer-grid] > [data-node]');
	// Two columns: three cards on the left, and on the right two with an empty row between.
	for (const [i, [fx, fy]] of [
		[0.25, 0.1],
		[0.25, 0.37],
		[0.25, 0.62],
		[0.75, 0.1],
		[0.75, 0.62]
	].entries()) {
		await hold(page, 'Clock', fx, fy);
		await page.mouse.up();
		await expect(cards).toHaveCount(i + 1);
	}
	const before = await settled(page);
	const [a, b, c, d, e] = Object.keys(before);
	expect(before[e][1]).toBe(before[c][1]);
	await shot(page, 'delete-before');
	await cards.first().click({ position: { x: 12, y: 100 } });
	await cards.first().locator('[data-remove]').click();
	await expect(cards).toHaveCount(4);
	const after = await settled(page);
	await shot(page, 'delete-after');
	// The cards under it take its place and the one after. The other column keeps its gap.
	expect(after).toEqual({ [b]: before[a], [c]: before[b], [d]: before[d], [e]: before[e] });
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(cards).toHaveCount(5);
	expect(await settled(page)).toEqual(before);
	await button(page, 'Redo').click();
	await expect(cards).toHaveCount(4);
	expect(await settled(page)).toEqual(after);
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
	await expect(cards).toHaveCount(4);
	expect(await settled(page)).toEqual(after);
	// The phone arrangement is closed too: no gap at the top and no overlaps.
	await page.getByRole('radio', { name: 'Phone' }).click();
	await expect.poll(async () => Object.values(await boxes(page))[0][2]).toBeLessThan(400);
	const phone = Object.values(await settled(page)).sort((x, y) => x[1] - y[1]);
	const grid = (await page.locator('[data-transfer-grid]').boundingBox())!;
	expect(phone[0][1] - grid.y).toBeLessThan(20);
	for (const [i, card] of phone.slice(1).entries())
		expect(card[1]).toBeGreaterThanOrEqual(phone[i][1] + phone[i][3]);
	expect(phone[3][1] - phone[0][1]).toBeLessThan(phone[0][3] * 3 + 80);
});
