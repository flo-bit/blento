import { test, expect, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function add(page: Page, name: string) {
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	await page.getByRole('searchbox', { name: 'Search sections' }).fill(name);
	await page
		.getByRole('dialog')
		.locator('[data-tile]')
		.getByText(name, { exact: true })
		.first()
		.click();
}
async function paste(page: Page, text?: string) {
	return page.evaluate((value) => {
		const data = new DataTransfer();
		if (value) data.setData('text/plain', value);
		else {
			const canvas = document.createElement('canvas');
			canvas.width = 360;
			canvas.height = 240;
			const ctx = canvas.getContext('2d')!;
			ctx.fillStyle = '#21334f';
			ctx.fillRect(0, 0, 360, 240);
			ctx.fillStyle = '#e87249';
			ctx.beginPath();
			ctx.arc(180, 120, 88, 0, Math.PI * 2);
			ctx.fill();
			const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), (c) => c.charCodeAt(0));
			data.items.add(new File([bytes], 'moon.png', { type: 'image/png' }));
		}
		return !(document.activeElement || document.body).dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	}, text);
}
async function drag(page: Page, from: Locator, to: Locator) {
	await from.hover();
	const end = (await to.boundingBox())!;
	await page.mouse.down();
	await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 18 });
	await expect(to).toHaveAttribute('data-transfer', /.+/);
}
test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150000);
	await page.route(/^https?:/, (route) =>
		route.request().method() === 'GET' &&
		new URL(route.request().url()).origin === new URL(baseURL!).origin
			? route.continue()
			: route.abort()
	);
	await page.setViewportSize({ width: 1280, height: 1350 });
	await page.goto('/edit/try');
	await button(page, 'Start editing').click({ timeout: 60000 });
});
test('canvas paste, duplicate and private copy across pages with pending uploads', async ({
	page
}) => {
	const cards = page.locator('[data-node][aria-label=Image]');
	expect(await paste(page)).toBe(true);
	await expect(cards).toHaveCount(1);
	await page.keyboard.press('ControlOrMeta+d');
	await expect(cards).toHaveCount(2);
	await page.keyboard.press('ControlOrMeta+z');
	await expect(cards).toHaveCount(1);
	await cards.first().click();
	await cards.first().press('Enter');
	await page.getByText('Image description', { exact: true }).click();
	await page.getByLabel('Alt text', { exact: true }).fill('The rising moon');
	expect(await paste(page, 'https://example.org/field')).toBe(false);
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await cards.first().focus();
	await cards.first().dispatchEvent('compositionstart', { bubbles: true });
	expect(await paste(page, 'https://example.org/composing')).toBe(false);
	await cards.first().dispatchEvent('compositionend', { bubbles: true });
	await page.keyboard.press('ControlOrMeta+c');
	await expect(page.getByText('Card copied. Paste on any page here.')).toBeVisible();
	await button(page, 'Structure').click();
	await button(page, 'Add page').click();
	await page.getByLabel('Page title').fill('Studio');
	await page.getByLabel('Page title').press('Enter');
	await button(page, 'Structure').click();
	await expect(cards).toHaveCount(0);
	await page.keyboard.press('ControlOrMeta+v');
	await expect(cards).toHaveCount(1);
	await expect(cards.locator('img')).toHaveAttribute('src', /^blob:/);
	expect(await paste(page, 'https://name:secret@example.org')).toBe(false);
	expect(await paste(page, 'https://example.org/studio')).toBe(true);
	await expect(page.locator('[data-node][aria-label=Link]')).toHaveCount(1);
	await expect(page.locator('[data-section]')).toHaveCount(1);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(cards).toHaveCount(1, { timeout: 60000 });
	await page.locator('nav[aria-label=Pages]').getByText('Studio', { exact: true }).click();
	await expect(page.locator('[data-node][aria-label=Link]')).toHaveCount(1);
	await expect(cards.locator('img')).toHaveAttribute('src', /^blob:/);
});

test('canvas and chooser paste lists as one edit and keep plain links available', async ({
	page
}) => {
	const cards = page.locator('[data-node][aria-label=Link]');
	const links = 'https://example.org/studio\nhttps://example.org/news';
	expect(await paste(page, `See ${links}`)).toBe(false);
	expect(await paste(page, links)).toBe(true);
	await expect(cards).toHaveCount(2);
	await page.keyboard.press('ControlOrMeta+z');
	await expect(cards).toHaveCount(0);
	await button(page, 'Add a card').click();
	const search = page.getByLabel('Search, or paste a link');
	await search.focus();
	expect(await paste(page, links)).toBe(true);
	await expect(search).toHaveValue(links.replace('\n', ' '));
	await expect(cards).toHaveCount(0);
	await search.press('Enter');
	await expect(cards).toHaveCount(2);
	await page.keyboard.press('ControlOrMeta+z');
	await expect(cards).toHaveCount(0);
	await button(page, 'Add a card').click();
	await search.fill('https://www.youtube.com/watch?v=abcdefghijk');
	await expect(page.getByText('Add as YouTube', { exact: true })).toBeVisible();
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(cards).toHaveCount(1);
});

test('a card Look follows history, the phone layout, draft and preview', async ({ page }) => {
	await button(page, 'Add a card').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Link', exact: true }).click();
	await dialog.getByLabel('URL').fill('example.org/roof');
	await dialog.getByLabel('Title').fill('Roof garden');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const card = page.locator('[data-node][aria-label=Link]');
	async function settings() {
		await card.hover();
		await card.locator('[data-settings-button]').click();
	}
	await settings();
	await dialog.getByText('Minimal', { exact: true }).click();
	await expect(card.locator('strong')).toHaveText('Roof garden');
	await page.keyboard.press('Escape');
	await button(page, 'Undo').click();
	await expect(card.locator('strong')).toHaveCount(0);
	await button(page, 'Redo').click();
	await page.getByRole('radio', { name: 'Phone' }).click();
	await settings();
	await expect(card.locator('strong')).toHaveText('Roof garden');
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await button(page, 'Preview').click();
	await expect(page.locator('strong').filter({ hasText: 'Roof garden' })).toBeVisible();
});

test('drag between Grid, Gallery, List and Carousel with cancel and one Undo', async ({ page }) => {
	await paste(page);
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
	await add(page, 'Gallery');
	const grid = page.locator('[data-section]').filter({ has: page.locator('[data-transfer-grid]') });
	const gallery = page.locator('[data-section=gallery]');
	const photo = grid.locator('[data-node]');
	await drag(page, photo, gallery);
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(photo).toHaveCount(1);
	await drag(page, photo, gallery);
	await page.screenshot({ path: test.info().outputPath('drag.png') });
	await page.mouse.up();
	await expect(gallery.locator('[data-media-id]')).toHaveCount(1);
	await button(page, 'Undo').first().click();
	await expect(photo).toHaveCount(1);
	await button(page, 'Redo').click();
	await add(page, 'List');
	const list = page.locator('[data-section=links]');
	await drag(page, gallery.locator('[data-node]'), list);
	await page.mouse.up();
	await expect(list.locator('[data-node] img')).toHaveCount(1);
	await add(page, 'Carousel');
	const carousel = page.locator('[data-section=carousel]');
	await drag(page, list.locator('[data-row] > button[aria-hidden=true]'), carousel);
	await page.mouse.up();
	await expect(carousel.locator('[data-media-id]')).toHaveCount(1);
	await page.keyboard.press('ControlOrMeta+d');
	await expect(carousel.locator('[data-media-id]')).toHaveCount(2);
	await drag(page, carousel.locator('[aria-pressed=true] .grip'), grid);
	await page.mouse.up();
	await expect(photo).toHaveCount(1);
	await expect(carousel.locator('[data-media-id]')).toHaveCount(1);
	await page.setViewportSize({ width: 320, height: 780 });
	await photo.click();
	await photo.locator('[data-settings-button]').click({ button: 'right' });
	const select = page.getByLabel('Destination section');
	await expect(select).toBeVisible();
	await button(page, 'Copy').scrollIntoViewIfNeeded();
	await page.screenshot({ path: test.info().outputPath('phone.png') });
	await button(page, 'Copy').click();
	await expect(gallery.locator('[data-media-id]')).toHaveCount(1);
	await expect(photo).toHaveCount(1);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await gallery.locator('[data-node]').press('Shift+F10');
	await select.selectOption({ label: '3. List' });
	await button(page, 'Move').click();
	await expect(list.locator('[data-node] img')).toHaveCount(1);
	await expect(gallery.locator('[data-media-id]')).toHaveCount(0);
});

test.describe('touch', () => {
	test.use({ hasTouch: true, isMobile: true });
	test('Simple mode duplicates in place without adding another section', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 720 });
		expect(await paste(page)).toBe(true);
		const cards = page.locator('[data-node][aria-label=Image]');
		await cards.first().locator('[data-settings-button]').tap();
		await button(page, 'Duplicate card').tap();
		await expect(cards).toHaveCount(2);
		await expect(page.locator('[data-section]')).toHaveCount(1);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await page.screenshot({ path: test.info().outputPath('simple.png') });
	});
});
