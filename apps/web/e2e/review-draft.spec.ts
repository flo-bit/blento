import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const name = (page: Page) => page.getByRole('textbox', { name: 'Site name' });
const saved = (page: Page) => page.locator('[data-guest-draft=saved]');

test.beforeEach(async ({ context, baseURL }) => {
	await context.route('**/*', (route) =>
		route.request().method() === 'GET' &&
		new URL(route.request().url()).origin === new URL(baseURL!).origin
			? route.continue()
			: route.abort()
	);
});
async function failStartup(page: Page) {
	await page.addInitScript(() => {
		if (sessionStorage.getItem('failed')) return;
		const open = indexedDB.open.bind(indexedDB);
		indexedDB.open = (db, version) => {
			if (db !== 'atmo-page-trial') return open(db, version);
			sessionStorage.setItem('failed', '1');
			indexedDB.open = open;
			throw new DOMException('Unavailable', 'UnknownError');
		};
	});
	await page.goto('/edit/try');
	await expect(button(page, 'Retry reading')).toBeVisible();
}

test('a startup retry can reopen an existing draft before editing', async ({ page }) => {
	await page.goto('/edit/try');
	await button(page, 'Make it yours: edit Blank').click();
	await name(page).fill('Existing');
	await expect(saved(page)).toBeVisible();
	await failStartup(page);
	await button(page, 'Retry reading').click();
	await expect(name(page)).toHaveValue('Existing');
});

test('retry from the banner saves in-memory edits only if storage is empty', async ({ page }) => {
	await failStartup(page);
	await button(page, 'Continue without saving').click();
	await button(page, 'Make it yours: edit Blank').click();
	await name(page).fill('In memory');
	await page.getByRole('alert').getByRole('button', { name: 'Retry reading' }).click();
	await expect(saved(page)).toBeVisible();
	await page.reload();
	await expect(name(page)).toHaveValue('In memory');
});

test('Publish retry cannot overwrite an unread draft or drop edits without consent', async ({
	page
}) => {
	await page.goto('/edit/try');
	await button(page, 'Make it yours: edit Blank').click();
	await name(page).fill('Original');
	await expect(saved(page)).toBeVisible();
	await failStartup(page);
	await button(page, 'Continue without saving').click();
	await button(page, 'Make it yours: edit Blank').click();
	await name(page).fill('In memory');
	await button(page, 'Publish').click();
	await button(page, 'Retry reading').click();
	await expect(page.getByRole('dialog')).toContainText('Reloading will discard');
	await button(page, 'Stay in this tab').click();
	await expect(name(page)).toHaveValue('In memory');
	await button(page, 'Review').click();
	await button(page, 'Reload latest').click();
	await expect(name(page)).toHaveValue('Original');
});
