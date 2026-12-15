import { expect, test, type Page } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) =>
		new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
});

const cards = (page: Page) => page.locator('[data-node]');
const search = (page: Page) => page.getByLabel('Search, or paste a link');
async function start(page: Page, kind?: string) {
	if (kind) await page.getByRole('button', { name: new RegExp(`^${kind}`) }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
}

test('typed addresses, contacts and lists become cards from the keyboard', async ({ page }) => {
	await start(page);
	const plus = page.getByRole('button', { name: 'Add', exact: true });
	await plus.focus();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Enter');
	await expect(search(page)).toBeFocused();

	// An address without a scheme is a link; Enter adds it.
	await search(page).fill('example.com');
	await expect(page.getByRole('option')).toHaveText(['Add as Link']);
	await page.keyboard.press('Enter');
	await expect(cards(page)).toHaveCount(1);
	await expect(cards(page).first()).toBeFocused();

	// A mailbox becomes a button, never https://user@host.
	await plus.click();
	await page.getByRole('button', { name: 'Card', exact: true }).click();
	await search(page).fill('hello@example.com');
	await expect(page.getByRole('option')).toHaveText([/Add as Button\s*Email/]);
	await page.keyboard.press('Enter');
	await expect(cards(page)).toHaveCount(2);

	// A name that is also an address keeps its cards first and the link reachable.
	await plus.click();
	await page.getByRole('button', { name: 'Card', exact: true }).click();
	await search(page).fill('plyr.fm');
	await expect(page.getByRole('option')).toHaveText([
		/plyr\.fm song/,
		/plyr\.fm playlist/,
		'Add as Link'
	]);

	// A comma-separated list in a sentence is one batch and one undo step.
	await search(page).fill('mine: https://a.example, https://b.example/x.');
	await expect(page.getByRole('option').first()).toHaveText(/Add 2 cards\s*2 × Link/);
	await page.keyboard.press('Enter');
	await expect(cards(page)).toHaveCount(4);
	const note = page.getByRole('status').filter({ hasText: 'Added 2 cards.' });
	await note.getByRole('button', { name: 'Undo' }).click();
	await expect(cards(page)).toHaveCount(2);
	await expect(plus).toBeFocused();
	await page.getByRole('button', { name: 'Redo', exact: true }).click();
	await expect(cards(page)).toHaveCount(4);
	await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	for (const href of [
		'https://example.com/',
		'mailto:hello@example.com',
		'https://a.example/',
		'https://b.example/x'
	])
		await expect(page.locator(`a[href="${href}"]`).first()).toBeAttached();
});

test('an empty search recovers in place and cancelling adds nothing', async ({ page }) => {
	await start(page);
	await page.getByRole('button', { name: 'Add a card', exact: true }).click();
	const top = async () => (await search(page).boundingBox())!.y;
	const before = await top();
	await search(page).fill('musik');
	await expect(page.getByText('No cards match “musik”.')).toBeVisible();
	expect(await top()).toBe(before);
	await page.keyboard.press('Enter');
	await expect(cards(page)).toHaveCount(0);
	await page.getByRole('button', { name: 'Show all cards' }).click();
	await expect(search(page)).toBeFocused();
	await expect(search(page)).toHaveValue('');
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('button', { name: 'Link', exact: true })).toBeVisible();
	expect(await top()).toBe(before);

	// Arrow into the tiles, type to go on searching.
	await page.keyboard.press('ArrowDown');
	await expect(dialog.getByRole('button', { name: 'Link', exact: true })).toBeFocused();
	await page.keyboard.type('twi');
	await expect(search(page)).toHaveValue('twi');
	await expect(page.getByRole('option')).toHaveText([/Big social icon/, /Social icons/]);

	// The link dialog refuses a mailbox instead of storing a broken web address.
	await search(page).fill('link');
	await page.keyboard.press('Enter');
	const link = page.getByRole('dialog', { name: 'Add a link' });
	await link.getByLabel('URL').fill('hello@example.com');
	await expect(link.getByRole('alert')).toHaveText(
		'Add a Button for an email address or phone number.'
	);
	await page.keyboard.press('Enter');
	await expect(link).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(link).toBeHidden();
	await expect(cards(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeFocused();
});

test('the section browser recovers from an empty search', async ({ page }) => {
	await start(page, 'Sections');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Sections', exact: true }).click();
	const field = page.getByLabel('Search sections');
	const top = async () => (await field.boundingBox())!.y;
	const before = await top();
	await field.fill('zzz');
	await expect(page.getByText('No sections match “zzz”.')).toBeVisible();
	expect(await top()).toBe(before);
	await page.getByRole('button', { name: 'Show all sections' }).click();
	await expect(field).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowUp');
	await expect(field).toBeFocused();
	const sections = page.locator('[data-section]');
	const count = await sections.count();
	await field.fill('faq');
	await page.keyboard.press('Enter');
	await expect(sections).toHaveCount(count + 1);
});

test('double-clicking a starting point starts with it', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).dblclick();
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
	await expect(page.locator('[data-free]').filter({ hasText: 'Add a link' })).toBeVisible();
});

test.describe('phone', () => {
	test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
	test('a pasted list is added and undone from the notice', async ({ page }) => {
		await start(page);
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		await search(page).fill('https://a.example https://b.example');
		await page.getByRole('button', { name: /Add 2 cards/ }).tap();
		await expect(cards(page)).toHaveCount(2);
		await page.getByRole('status').getByRole('button', { name: 'Undo' }).tap();
		await expect(cards(page)).toHaveCount(0);
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		await search(page).fill('musik');
		await page.getByRole('button', { name: 'Show all cards' }).tap();
		await expect(
			page.getByRole('dialog').getByRole('button', { name: 'Link', exact: true })
		).toBeVisible();
	});
});
