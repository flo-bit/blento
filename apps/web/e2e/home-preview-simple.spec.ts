import { expect, test, type Page } from '@playwright/test';

const preference = 'page-editor:several-sections';
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin && request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

async function copy(page: Page, layout: string) {
	await page.goto(`/home-preview?layout=${layout}&colors=Riviera`, { waitUntil: 'networkidle' });
	await page.evaluate((key) => localStorage.setItem(key, '1'), preference);
	await page.getByRole('button', { name: /Edit a copy of/ }).click();
	await expect(page.locator('main[data-content-only]')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Structure' })).toHaveCount(0);
	await expect(page.locator('[data-handle], [data-remove], .floating-add')).toHaveCount(0);
}

test('Simple edits a multi-section copy without changing layout or the normal preference', async ({
	page
}) => {
	await copy(page, 'magazine');
	const nodes = page.locator('[data-section], [data-node]');
	const structure = () =>
		nodes.evaluateAll((list) =>
			list.map((el) => el.getAttribute('data-node') ?? el.getAttribute('data-section'))
		);
	const before = await structure();
	const heading = page.getByRole('button', { name: 'Heading', exact: true }).first();
	await heading.press('Delete');
	await heading.press('ArrowDown');
	await heading.press('Enter');
	await page.getByRole('textbox', { name: 'Heading' }).fill('Morning light');
	await page.getByRole('textbox', { name: 'Heading' }).press('Enter');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(heading).not.toHaveText('Morning light');
	await page.getByRole('button', { name: 'Redo' }).click();
	await expect(heading).toHaveText('Morning light');
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await expect(page.getByRole('button', { name: 'Structure' })).toBeVisible();
	await page.getByRole('radio', { name: 'Simple' }).click();
	expect(await structure()).toEqual(before);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.getByText('Morning light', { exact: true })).toBeVisible();
	await page.reload();
	await expect(page.locator('main[data-content-only]')).toBeVisible();
	await expect(heading).toHaveText('Morning light');
	expect(await structure()).toEqual(before);
	expect(await page.evaluate((key) => localStorage.getItem(key), preference)).toBe('1');
});

test('Projects: edit a study and replace its cover without losing the destination', async ({
	page
}) => {
	await page.goto('/home-preview?layout=carousel&project=toucan', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit a copy of Projects' }).click();
	await expect(page.locator('main[data-content-only]')).toBeVisible();
	const menu = page.getByRole('navigation', { name: 'Pages', exact: true });
	const current = menu.locator('[aria-current=page]');
	await expect(current).toHaveText('Toucan');
	await expect(page).toHaveURL(/\/home-preview\/edit\/[^?]+\?page=.+/);
	const study = page.url();
	await current.dblclick();
	const name = menu.getByRole('textbox', { name: 'Page name' });
	await name.fill('Printmaking');
	await name.press('Enter');
	const heading = page.getByRole('textbox', { name: 'Split title' });
	await heading.fill('Color separations');
	await heading.blur();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await menu.getByText('Projects').click();
	await page.getByRole('radio', { name: 'Simple' }).click();
	const chooser = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Replace photo' }).first().click();
	await (
		await chooser
	).setFiles({
		name: 'new.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
			'base64'
		)
	});
	const width = () =>
		page
			.locator('[data-story=split] img')
			.first()
			.evaluate((img: HTMLImageElement) => img.naturalWidth);
	await expect.poll(width).toBe(1);
	await menu.getByText('Printmaking').click();
	await expect(page).toHaveURL(study);
	await page.reload();
	await expect(heading).toHaveValue('Color separations');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await menu.getByText('Projects').click();
	await expect(page).not.toHaveURL(study);
	await expect.poll(width).toBe(1);
	await page.getByRole('link', { name: 'Printmaking' }).click();
	await expect(current).toHaveText('Printmaking');
	await expect(page).toHaveURL(study);
	await expect.poll(width).toBeGreaterThan(1);
});

test.describe('touch', () => {
	test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });
	test('Links keeps inline editing and adding links, not arbitrary cards', async ({ page }) => {
		await copy(page, 'links');
		await expect(page.getByRole('button', { name: 'Add a card' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Add link', exact: true })).toBeVisible();
		await page.getByRole('textbox', { name: 'Site name' }).fill('Field notes');
		await page
			.getByRole('button', { name: /Edit title:/ })
			.first()
			.tap();
		await page.getByRole('button', { name: 'Change URL' }).first().tap();
		const url = page.getByRole('textbox', { name: 'URL' });
		await url.fill('https://example.org/notes');
		await url.press('Enter');
		await page.getByRole('button', { name: 'Preview', exact: true }).tap();
		await expect(page.getByRole('heading', { name: 'Field notes' })).toBeVisible();
		await expect(page.locator('a[href="https://example.org/notes"]')).toBeVisible();
	});
});
