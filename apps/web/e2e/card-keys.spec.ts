import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const card = (page: Page, name: string) => page.locator(`[data-node][aria-label="${name}"]`);

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		return request.method() === 'GET' && url.origin === origin && !url.pathname.startsWith('/api/')
			? route.continue()
			: route.abort();
	});
	await page.goto('/edit/try');
});

async function add(page: Page, kind: 'Text' | 'Heading', words: string) {
	await button(page, 'Add').click();
	await button(page, 'Card').click();
	await button(page, kind).click();
	const field = card(page, kind).getByRole('textbox');
	await expect(field).toBeFocused();
	await field.fill(words);
	await page.keyboard.press('Escape');
	await expect(card(page, kind)).toBeFocused();
}

for (const layout of ['Grid', 'List']) {
	test.describe(layout, () => {
		test.beforeEach(async ({ page }) => {
			if (layout === 'List') await page.getByRole('button', { name: /^Links/ }).click();
			await button(page, 'Start editing').click();
		});

		test('Enter and F2 reopen the wording; Escape returns to the card and Space opens settings', async ({
			page
		}) => {
			for (const kind of ['Heading', 'Text'] as const) {
				await add(page, kind, 'Original');
				const target = card(page, kind);
				const field = target.getByRole('textbox');
				for (const key of ['Enter', 'F2']) {
					await page.keyboard.press(key);
					await expect(field).toBeFocused();
					await expect(page.getByRole('dialog')).toHaveCount(0);
					await field.fill(`Edited with ${key}`);
					await page.keyboard.press('Escape');
					await expect(target).toBeFocused();
					await expect(target).toHaveAttribute('aria-pressed', 'true');
					await expect(target).toContainText(`Edited with ${key}`);
				}
				await page.keyboard.press('Space');
				await expect(page.getByRole('dialog')).toBeVisible();
				await page.keyboard.press('Escape');
				await expect(target).toBeFocused();
				await target.getByRole('button', { name: 'Settings' }).press('Enter');
				await expect(page.getByRole('dialog')).toBeVisible();
				await page.keyboard.press('Escape');
				await expect(target).toBeFocused();
			}
		});

		test('copy and duplicate follow Tab to another card without changing the prior selection', async ({
			page
		}) => {
			await add(page, 'Heading', 'First');
			await add(page, 'Text', 'Second');
			const first = card(page, 'Heading');
			const second = card(page, 'Text');
			await first.getByText('First', { exact: true }).click();
			await expect(first.getByRole('textbox')).toBeFocused();
			// The same shortcuts in a field must still copy and paste text, not cards.
			await page.keyboard.press('ControlOrMeta+a');
			await page.keyboard.press('ControlOrMeta+c');
			await page.keyboard.press('ArrowRight');
			await page.keyboard.press('ControlOrMeta+v');
			await expect(first.getByRole('textbox')).toHaveValue('FirstFirst');
			await page.keyboard.press('Escape');
			await expect(first).toBeFocused();
			await first.getByRole('button', { name: 'Settings' }).press('Tab');
			await expect(second).toBeFocused();
			await expect(first).toHaveAttribute('aria-pressed', 'true');
			await page.keyboard.press('ControlOrMeta+c');
			await expect(page.getByText('Card copied. Paste on any page here.')).toBeVisible();
			await expect(first).toHaveAttribute('aria-pressed', 'true');
			await page.keyboard.press('ControlOrMeta+d');
			await expect(second).toHaveCount(2);
			await page.keyboard.press('ControlOrMeta+v');
			await expect(second).toHaveCount(3);
			await expect(first).toHaveCount(1);
			await expect(second).toHaveText(['Second', 'Second', 'Second']);
		});
	});
}
