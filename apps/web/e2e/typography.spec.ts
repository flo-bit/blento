import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ viewport: { width: 1200, height: 760 } });

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET' || url.origin !== origin) return route.abort();
		if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
		return route.continue();
	});
	await page.goto('/edit/try');
});

test('long Grid text scrolls only during editing and opens a reader in Preview', async ({
	page
}) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await button('Start editing').click();
	await button('Add a card').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Text', exact: true }).click();
	const field = page.locator('.text-card [contenteditable=true]');
	await expect(field).toBeFocused();
	const text = 'We mix the inks by hand. '.repeat(60) + 'Last line.';
	await page.keyboard.insertText(text);
	await expect(page.locator('.text-card')).toHaveCSS('overflow-y', 'auto');
	await page.keyboard.press('Escape');
	const trigger = button('Read full text');
	await expect(trigger).toHaveCount(0);
	await button('Preview').click();
	await expect(page.locator('.text-card')).toHaveCSS('overflow-y', 'clip');
	await trigger.press('Enter');
	const reader = page.getByRole('dialog', { name: 'Full text' });
	await expect(reader).toContainText(text);
	await page.keyboard.press('Escape');
	await expect(reader).toHaveCount(0);
	await expect(trigger).toBeFocused();
});

async function addHeading(page: Page, heading: string) {
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Card', exact: true }).click();
	await page.getByRole('button', { name: 'Heading', exact: true }).click();
	const field = page.getByRole('textbox', { name: 'Heading' });
	await expect(field).toBeFocused();
	await field.fill(heading);
	await field.press('Enter');
}

async function lines(text: Locator) {
	return text.evaluate(
		(el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)
	);
}

for (const mode of ['Desktop', 'Phone']) {
	test(`${mode} wraps the site name while typing and preserves its height in Preview`, async ({
		page
	}) => {
		await page.getByRole('button', { name: 'Start editing' }).click();
		await page.getByRole('radio', { name: mode }).click();
		const field = page.getByRole('textbox', { name: 'Site name' });
		await field.fill('North Pier\nPrint Collective');
		await expect(field).toHaveValue('North Pier Print Collective');
		await field.press('Enter');
		await expect(field).toHaveValue('North Pier Print Collective');
		await expect.poll(() => lines(field)).toBeGreaterThan(1);
		const height = await lines(field);
		await field.blur();
		expect(await lines(field)).toBe(height);
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		const name = page.getByRole('heading', { name: 'North Pier Print Collective' });
		await expect(name).toBeVisible();
		expect(await lines(name)).toBe(height);
	});

	test(`${mode} Grid headings show only complete lines in the editor and Preview`, async ({
		page
	}) => {
		await page.getByRole('button', { name: 'Start editing' }).click();
		await addHeading(
			page,
			'Events at North Pier Print Studio and upcoming exhibitions from the archive'
		);
		await page.getByRole('radio', { name: mode }).click();
		const heading = page.locator('.section-card > span');
		const count = mode === 'Phone' ? 1 : 2;
		await expect.poll(() => lines(heading)).toBe(count);
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
		await expect.poll(() => lines(heading)).toBe(count);
		await expect(heading).toHaveCSS('-webkit-line-clamp', String(count));
	});
}

test('dragging a Grid heading size previews on the original text, cancels and commits in one step', async ({
	page
}, info) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await button('Start editing').click();
	await addHeading(page, 'Seasons');
	const size = page.getByRole('slider', { name: 'Text size' });
	const title = page.locator('.section-card > span');
	await expect(title).toHaveCSS('font-size', '24px');
	async function resize() {
		const box = (await size.boundingBox())!;
		await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(box.x + box.width / 2, box.y - 32, { steps: 10 });
		await expect(title).toHaveCSS('font-size', '48px');
	}
	await resize();
	await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(title).toHaveCSS('font-size', '24px');
	await resize();
	await page.mouse.up();
	await expect(title).toHaveCSS('font-size', '48px');
	await page.screenshot({ path: info.outputPath('type.png') });
	await button('Undo').click();
	await expect(title).toHaveCSS('font-size', '24px');
	await button('Redo').click();
	await expect(title).toHaveCSS('font-size', '48px');
	await button('Preview').click();
	await expect(size).toHaveCount(0);
	await expect(title).toHaveCSS('font-size', '48px');
});

test.describe('narrow phone', () => {
	test.use({ viewport: { width: 320, height: 680 }, hasTouch: true, isMobile: true });
	test('tap and keyboard adjust the real List text on a narrow phone', async ({ page }) => {
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		await page.getByRole('button', { name: /^Links/ }).tap();
		await button('Start editing').tap();
		await button('Add a card').tap();
		await page.getByRole('dialog').getByRole('button', { name: 'Text', exact: true }).tap();
		const field = page.locator('[contenteditable=true]').last();
		await field.fill('A new chapter.');
		await field.press('Escape');
		const size = page.getByRole('slider', { name: 'Text size' });
		const words = page.getByText('A new chapter.', { exact: true });
		await size.tap();
		await expect(words).toHaveCSS('font-size', '20px');
		await size.press('ArrowUp');
		await expect(words).toHaveCSS('font-size', '24px');
		await button('Preview').tap();
		await expect(words).toHaveCSS('font-size', '24px');
	});
});

test('List headings still flow onto multiple lines in Phone Preview', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	const title = 'Events at North Pier Print Studio';
	await addHeading(page, title);
	await page.getByRole('radio', { name: 'Phone' }).click();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const heading = page.getByRole('heading', { name: title });
	await expect.poll(() => lines(heading)).toBeGreaterThan(1);
});
