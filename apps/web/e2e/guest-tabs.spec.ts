import { test, expect, type Page } from '@playwright/test';

const siteName = (page: Page) => page.getByRole('textbox', { name: 'Site name' });
const saved = (page: Page) => page.locator('[data-guest-draft="saved"]');
const publish = (page: Page) => page.getByRole('button', { name: 'Publish', exact: true });
const conflict = (page: Page) => page.getByRole('dialog', { name: 'Draft changed in another tab' });

// Both tabs share this test's fresh storage, never an account or a network service.
test.beforeEach(async ({ context, page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.routeWebSocket(/.*/, () => {});
	await context.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (
			url.origin !== origin ||
			request.method() !== 'GET' ||
			url.pathname.startsWith('/api/') ||
			url.pathname.startsWith('/_app/remote/')
		)
			return route.abort();
		return route.continue();
	});
	await page.goto('/edit/try');
	await page.getByRole('button', { name: 'Start editing: Blank' }).click({ timeout: 60000 });
	await siteName(page).fill('Shared start');
	await expect(saved(page)).toBeVisible();
});

test('a failed local write can be retried without losing edits or reloading', async ({ page }) => {
	await page.evaluate(() => {
		indexedDB.open = () => {
			throw new DOMException('Storage temporarily unavailable', 'UnknownError');
		};
	});
	await siteName(page).fill('Unsaved edit');
	await expect(page.locator('[data-guest-draft="failed"]')).toBeVisible();
	await page.getByRole('button', { name: 'Templates', exact: true }).click();
	await page.getByRole('button', { name: 'Start editing: Blank' }).click();
	await expect(page.getByRole('button', { name: 'Switch template', exact: true })).toBeDisabled();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await expect(siteName(page)).toHaveValue('Unsaved edit');
	await page.evaluate(() => Reflect.deleteProperty(indexedDB, 'open'));
	await publish(page).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('Sign in to continue')).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Retry saving' }).click();
	await expect(dialog.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
	await expect(dialog.getByText(/Keep editing|Discard local draft|only import/)).toHaveCount(0);
	await page.reload();
	await expect(siteName(page)).toHaveValue('Unsaved edit');
});

async function openCopy(page: Page) {
	const other = await page.context().newPage();
	await other.goto('/edit/try');
	await expect(siteName(other)).toHaveValue('Shared start');
	await expect(saved(other)).toBeVisible();
	return other;
}

test('a stale phone tab can keep its edits in memory or reload the newer page and photo', async ({
	page
}) => {
	const other = await openCopy(page);
	await other.setViewportSize({ width: 375, height: 812 });
	await siteName(page).fill('Newer draft');
	const picker = page.waitForEvent('filechooser');
	await page.locator('[data-plus]').click();
	await page
		.locator('[data-tile]')
		.and(page.getByRole('button', { name: 'Image', exact: true }))
		.click();
	await (
		await picker
	).setFiles({
		name: 'pixel.png',
		mimeType: 'image/png',
		buffer: Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
			'base64'
		)
	});
	await expect(page.locator('[data-node][aria-label="Image"]')).toBeVisible();
	await expect(saved(page)).toBeVisible();
	await siteName(other).fill('Local notes');
	await expect(other.getByRole('alert')).toContainText('Edits here aren’t saved');
	await other.getByRole('button', { name: 'Review', exact: true }).click();
	await expect(conflict(other)).toContainText('Reloading will discard');
	await expect(other.getByRole('button', { name: 'Sign in to continue' })).toHaveCount(0);
	await conflict(other).getByRole('button', { name: 'Stay in this tab' }).click();
	await expect(siteName(other)).toHaveValue('Local notes');
	await page.reload();
	await expect(siteName(page)).toHaveValue('Newer draft');
	await publish(other).click();
	await conflict(other).getByRole('button', { name: 'Reload latest' }).click();
	await expect(siteName(other)).toHaveValue('Newer draft');
	await expect(other.locator('[data-node][aria-label="Image"] img')).toHaveJSProperty(
		'naturalWidth',
		1
	);
	await expect(other.getByRole('alert')).toHaveCount(0);
	await siteName(other).fill('Editing again');
	await publish(other).click();
	await expect(other.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
	await other.reload();
	await expect(siteName(other)).toHaveValue('Editing again');
});

test('the template shortcut is absent for a signed-in visitor in Try', async ({ page }) => {
	// The server clears a hint without a real session, so set it after the response.
	await page.addInitScript(() => {
		document.cookie = 'signed_in=1; Path=/';
	});
	await page.route('**/api/session', (route) =>
		route.fulfill({ json: { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa' } })
	);
	await page.reload();
	await expect(saved(page)).toBeVisible();
	await expect(page.getByRole('button', { name: 'Templates', exact: true })).toHaveCount(0);
	await publish(page).click();
	await expect(page.getByRole('button', { name: 'Open my editor' })).toBeVisible();
});

test('a template switch never adopts a newer revision, even from before the question', async ({
	page
}) => {
	const other = await openCopy(page);
	await page.getByRole('button', { name: 'Templates', exact: true }).click();
	await siteName(other).fill('Newer draft');
	await expect(saved(other)).toBeVisible();
	await page.getByRole('button', { name: 'Start editing: Blank' }).click();
	await page.getByRole('button', { name: 'Switch template', exact: true }).click();
	await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Another tab changed');
	await page.getByRole('button', { name: 'Cancel' }).click();
	await page.getByRole('button', { name: 'Back to draft' }).click();
	await expect(siteName(page)).toHaveValue('Shared start');
	await expect(page.getByRole('alert')).toContainText('Another tab changed');
	await other.reload();
	await expect(siteName(other)).toHaveValue('Newer draft');
});

test('Back during a template load cancels the replacement and keeps local edits', async ({
	page
}) => {
	const fetching = Promise.withResolvers<void>();
	const resume = Promise.withResolvers<void>();
	await page.route('**/home/preview/*', async (route) => {
		if (route.request().resourceType() === 'fetch') {
			fetching.resolve();
			await resume.promise;
		}
		await route.continue();
	});
	await page.getByRole('button', { name: 'Templates', exact: true }).click();
	await page.locator('#switcher-layout').getByRole('button', { name: 'Bento' }).click();
	await page.getByRole('button', { name: 'Start editing: Bento' }).click();
	await page.getByRole('button', { name: 'Switch template', exact: true }).click();
	await fetching.promise;
	await page.goBack();
	await expect(siteName(page)).toHaveValue('Shared start');
	await siteName(page).fill('Edited after Back');
	resume.resolve();
	await page.waitForLoadState('networkidle');
	await expect(saved(page)).toBeVisible();
	await page.reload();
	await expect(siteName(page)).toHaveValue('Edited after Back');
});

test('a failed template load or storage write leaves the old draft editable', async ({ page }) => {
	await page.getByRole('button', { name: 'Templates', exact: true }).click();
	await page.locator('#switcher-layout').getByRole('button', { name: 'Bento' }).click();
	await page.getByRole('button', { name: 'Start editing: Bento' }).click();
	const confirm = page.getByRole('button', { name: 'Switch template', exact: true });
	const problem = page.getByRole('dialog').getByRole('alert');
	await page.route('**/home/preview/*', (route) => route.abort());
	await confirm.click();
	await expect(problem).toContainText('hasn’t been replaced');
	await page.unroute('**/home/preview/*');
	await page.evaluate(() => {
		const put = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (...args) {
			IDBObjectStore.prototype.put = put;
			const request = put.apply(this, args);
			this.transaction.abort();
			return request;
		};
	});
	await confirm.click();
	await expect(problem).toContainText('hasn’t been replaced');
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Back to draft' }).click();
	await expect(siteName(page)).toHaveValue('Shared start');
	await page.reload();
	await expect(siteName(page)).toHaveValue('Shared start');
	await siteName(page).fill('Still editable');
	await expect(saved(page)).toBeVisible();
});

test('starter Undo and Redo keep one writer through toolbar remount and Preview', async ({
	page
}) => {
	const undo = page.getByRole('button', { name: 'Undo', exact: true });
	const redo = page.getByRole('button', { name: 'Redo', exact: true });
	await undo.click();
	await undo.click();
	await expect(page.getByRole('button', { name: 'Start editing: Blank' })).toBeVisible();
	await redo.click();
	await redo.click();
	await expect(siteName(page)).toHaveValue('Shared start');
	await siteName(page).fill('Back again');
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await expect(saved(page)).toBeVisible();
	await page.reload();
	await expect(siteName(page)).toHaveValue('Back again');
});

test('discard checks for newer edits even after the confirmation opens', async ({ page }) => {
	const other = await openCopy(page);
	await other.getByRole('button', { name: 'Site settings' }).click();
	await other.getByRole('button', { name: 'Discard local draft…' }).click();
	await expect(other.getByRole('dialog', { name: 'Discard this draft?' })).toBeVisible();
	await siteName(page).fill('Do not delete');
	await expect(saved(page)).toBeVisible();
	await other.getByRole('button', { name: 'Discard draft', exact: true }).click();
	await expect(conflict(other)).toBeVisible();
	await page.reload();
	await expect(siteName(page)).toHaveValue('Do not delete');
});

test('sign-in rechecks the draft even without a stale edit', async ({ page }) => {
	const other = await openCopy(page);
	await publish(other).click();
	await siteName(page).fill('Latest');
	await expect(saved(page)).toBeVisible();
	await other.getByRole('button', { name: 'Sign in to continue' }).click();
	await expect(conflict(other)).toBeVisible();
	await expect(other.getByRole('button', { name: 'Sign in to continue' })).toHaveCount(0);
});
