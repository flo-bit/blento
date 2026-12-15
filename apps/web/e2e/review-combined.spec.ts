import { expect, test, type Page } from '@playwright/test';

// The editor polish branches and the Card section, used together.
const b = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const url = new URL(route.request().url());
		if (url.origin !== origin) return route.abort();
		if (url.pathname === '/api/geocoding')
			return route.fulfill({
				json: {
					place: { lat: '52.517', lon: '13.39', zoom: 11, label: 'Berlin, Germany', name: 'Berlin' }
				}
			});
		return route.request().method() === 'GET' ? route.continue() : route.abort();
	});
	await page.goto('/edit/try');
	await b(page, 'Sections Mix layouts on one page.').click();
	await b(page, 'Start editing').click();
});
const sections = (page: Page) => page.locator('[data-section]');
async function pickCard(page: Page) {
	await page
		.getByRole('button', { name: /^New section after/ })
		.last()
		.click();
	await page.locator('[data-section-browser]').getByRole('button', { name: 'Card' }).click();
	const dialog = page.getByRole('dialog', { name: 'Choose a card' });
	await expect(dialog).toBeVisible();
	return dialog.getByRole('searchbox');
}

test('a Card section takes one card from the Add search and keeps Looks, the map picker and one-step heights', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	const dialog = page.getByRole('dialog');
	const radio = (name: string) => dialog.getByRole('radio', { name, exact: true });
	const undo = b(page, 'Undo');
	// A reloaded draft starts with an empty history.
	await page.reload();
	await expect(undo).toBeDisabled();
	const before = await sections(page).count();

	// The Add search recognises several links, and the Card section refuses them in place.
	let search = await pickCard(page);
	await search.fill('https://a.example, https://b.example');
	await expect(dialog.getByRole('status')).toHaveText(
		'A Card section holds one card. Paste one link.'
	);
	await expect(b(page, 'Show all cards')).toHaveCount(0);
	await search.fill('zzzz');
	await expect(dialog.getByRole('status')).toHaveText('No cards match “zzzz”.');
	await b(page, 'Show all cards').click();
	await expect(search).toHaveValue('');
	await expect(search).toBeFocused();
	// Cancelling the picker, or the card's own dialog, leaves no section and no history.
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	search = await pickCard(page);
	await search.fill('map');
	await search.press('Enter');
	await expect(dialog.getByRole('group', { name: 'Map style' })).toHaveCount(0);
	await b(page, 'Cancel').click();
	await expect(sections(page)).toHaveCount(before);
	await expect(undo).toBeDisabled();

	// Map: the compact picker, then the inherited Look shown as the selection.
	search = await pickCard(page);
	await search.fill('map');
	await search.press('Enter');
	await dialog.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
	await b(page, 'Find').click();
	await expect(radio('Watercolor')).toBeChecked();
	await expect(dialog.getByText(/default/i)).toHaveCount(0);
	await b(page, 'Add map').click();
	await expect(sections(page)).toHaveCount(before + 1);
	const section = sections(page).last();
	const map = section.locator('[data-node][aria-label=Map]');
	await expect(map).toHaveAttribute('aria-pressed', 'true');
	await section.locator('[data-settings-button]').click();
	await expect(radio('Watercolor')).toBeChecked();
	await expect(b(page, 'Reset')).toBeHidden();
	await expect(dialog.getByText('Size', { exact: true })).toHaveCount(0);
	await radio('Standard').click();
	await expect(b(page, 'Set as page default')).toBeVisible();
	await b(page, 'Reset').click();
	await expect(b(page, 'Reset')).toBeHidden();
	await expect(radio('Watercolor')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await undo.click();
	await undo.click();

	// Height: arrow keys commit a step each, a pointer drag one step, Escape none.
	const pill = section.getByRole('slider', { name: 'Height' });
	const solo = section.locator('[data-solo]');
	const height = async () => Math.round((await solo.boundingBox())!.height);
	const natural = await height();
	await pill.focus();
	await page.keyboard.press('ArrowDown');
	await expect.poll(height).toBe(natural + 1);
	await undo.click();
	await expect.poll(height).toBe(natural);
	const at = async () => {
		const box = (await pill.boundingBox())!;
		return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	};
	let from = await at();
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x, from.y + 60, { steps: 6 });
	await expect.poll(height).toBeGreaterThan(natural + 40);
	await page.keyboard.press('Escape');
	await expect.poll(height).toBe(natural);
	await page.mouse.up();
	await expect(b(page, 'Redo')).toBeEnabled(); // still the undone key step, nothing new
	from = await at();
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x, from.y + 60, { steps: 6 });
	await page.mouse.up();
	await expect.poll(height).toBeGreaterThan(natural + 40);
	await expect(b(page, 'Redo')).toBeDisabled();
	await undo.click();
	await expect.poll(height).toBe(natural);

	// Text keeps its Looks without a grid; a guestbook is paged, never scrolled.
	search = await pickCard(page);
	await search.fill('text');
	await search.press('Enter');
	const text = page.locator('[data-node][aria-label=Text]').last();
	await expect(text.getByRole('textbox', { name: 'Text', exact: true })).toBeFocused();
	await page.keyboard.type('Alone');
	await expect(text).toContainText('Alone');
	await page.keyboard.press('Escape');
	await expect(text).toBeFocused();
	await page.keyboard.press('Space');
	await expect(radio('Paragraph')).toBeChecked();
	await radio('Note').click();
	await expect(b(page, 'Reset')).toBeVisible();
	await page.keyboard.press('Escape');
	search = await pickCard(page);
	await search.fill('guestbook');
	await search.press('Enter');
	await b(page, 'Use existing post').click();
	await dialog
		.getByRole('textbox', { name: 'Bluesky post URL' })
		.fill('https://bsky.app/profile/alice.example/post/3kabc2defgh2a');
	await b(page, 'Create').click();
	await expect(sections(page)).toHaveCount(before + 3);
	const book = sections(page).last();
	await expect(book.getByRole('link', { name: /Reply on Bluesky/ })).toBeVisible();
	expect(
		await book.evaluate((el) =>
			[...el.querySelectorAll('*')].some(
				(node) =>
					/auto|scroll/.test(getComputedStyle(node).overflowY) &&
					node.scrollHeight > node.clientHeight + 1
			)
		)
	).toBe(false);

	// The draft and the published view keep all three.
	await page.reload();
	await expect(sections(page)).toHaveCount(before + 3);
	await b(page, 'Preview').click();
	await expect(page.getByText('Alone')).toBeVisible();
	await expect(page.getByRole('link', { name: /Reply on Bluesky/ })).toBeVisible();
});

test.describe('phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	test('a Card section card stays above its sheet with reachable handles', async ({ page }) => {
		const dialog = page.getByRole('dialog');
		await page
			.getByRole('button', { name: /^New section after/ })
			.last()
			.tap();
		await page.locator('[data-section-browser]').getByRole('button', { name: 'Card' }).tap();
		// A map is drawn as a sized card, with the grid card's handles.
		await dialog.getByRole('button', { name: 'Map', exact: true }).tap();
		await dialog.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
		await b(page, 'Find').tap();
		await b(page, 'Add map').tap();
		const section = sections(page).last();
		const card = section.locator('[data-node][aria-label=Map]');
		await expect(card).toHaveAttribute('aria-pressed', 'true');
		const settings = section.locator('[data-settings-button]');
		// The finger reaches past the 32px that is drawn, outwards only.
		// Measured and hit-tested together: the page may still be scrolling to the new card.
		const above = () =>
			settings.evaluate((el) => {
				const box = el.getBoundingClientRect();
				const x = box.x + box.width / 2;
				const y = box.y - 4;
				return { x, y, hit: document.elementFromPoint(x, y) === el };
			});
		await expect.poll(async () => (await above()).hit).toBe(true);
		const point = await above();
		expect(point.hit).toBe(true);
		await page.touchscreen.tap(point.x, point.y);
		await expect(dialog).toBeVisible();
		await expect(dialog.getByRole('radio', { name: 'Watercolor', exact: true })).toBeChecked();
		await expect
			.poll(async () => {
				const sheet = (await dialog.boundingBox())!;
				const shown = (await card.boundingBox())!;
				return shown.y >= 56 && shown.y + shown.height <= sheet.y;
			})
			.toBe(true);
		await dialog.getByRole('button', { name: /^Close/ }).tap();
		await expect(dialog).toHaveCount(0);
		await expect(card).toBeFocused();
		expect(await page.evaluate(() => document.documentElement.style.paddingBottom)).toBe('');
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	});
});
