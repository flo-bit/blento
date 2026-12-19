import { test, expect, type Page } from '@playwright/test';

// VITE_LOCAL_PROJECTS=true E2E_PORT=5432 pnpm exec playwright test -c playwright.guest.config.ts review-projects
test.skip(process.env.VITE_LOCAL_PROJECTS !== 'true', 'Local guest sandbox only');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const saved = (page: Page) => page.locator('[data-guest-draft=saved]');
const field = (page: Page) => page.getByRole('textbox', { name: 'New project' }).first();
const names = (page: Page) =>
	page.locator('[data-projects]').first().locator('textarea[placeholder=Name]');
async function add(page: Page) {
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await button(page, 'Projects').and(page.locator('[data-tile]')).click();
}
test.beforeEach(async ({ context, baseURL }) => {
	await context.routeWebSocket(/.*/, () => {});
	await context.route('**/*', (route) => {
		const url = new URL(route.request().url());
		return url.origin === baseURL &&
			route.request().method() === 'GET' &&
			!/^\/(api|_app\/remote)\//.test(url.pathname)
			? route.continue()
			: route.abort();
	});
});
test('project action opens the right details without intercepting text or the icon', async ({
	page
}) => {
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click({ timeout: 60000 });
	await add(page);
	await field(page).fill('alpha.example beta.example');
	await field(page).press('Enter');
	const card = page.locator('[data-project]').last();
	const edit = card.getByRole('button', { name: 'Edit project: beta.example' });
	await names(page).last().hover();
	await expect(card.locator('[data-project-tools]')).toHaveCSS('pointer-events', 'none');
	await card.hover({ position: { x: 8, y: 8 } });
	await expect(card.locator('[data-project-tools]')).toHaveCSS('opacity', '1');
	await edit.click();
	await expect(
		page.getByRole('form', { name: 'Project details' }).getByLabel('Address', { exact: true })
	).toHaveValue(/beta\.example/);
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await expect(page.locator('[data-project-tools]')).toHaveCount(0);
});

test('Projects share one guest document, order, layouts and page history', async ({
	page,
	context
}) => {
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click({ timeout: 60000 });
	await add(page);
	await field(page).fill('alpha.example beta.example');
	await field(page).press('Enter');
	await expect(names(page)).toHaveCount(2);
	await button(page, 'Undo').click();
	await expect(names(page)).toHaveCount(0);
	await button(page, 'Redo').click();
	await names(page).first().fill('Alpine');
	await names(page).first().press('Enter');
	await button(page, 'Move Alpine').press('End');
	await expect(names(page).last()).toHaveValue('Alpine');
	const rejected = 'x'.repeat(101);
	await names(page).first().fill(rejected);
	await names(page).first().press('Enter');
	await button(page, 'Projects, section settings').click();
	await page.getByRole('radio', { name: 'Showcase', exact: true }).click();
	await expect(page.locator('[data-projects]')).toHaveAttribute('data-layout', 'showcase');
	await expect(names(page).first()).toHaveValue(rejected);
	await page.getByRole('radio', { name: 'Directory', exact: true }).click();
	await expect(page.locator('[data-projects]')).toHaveAttribute('data-layout', 'directory');
	await page.keyboard.press('Escape');
	await names(page).first().press('Escape');
	await expect(names(page).first()).toHaveValue('beta.example');
	await add(page);
	await expect(page.locator('[data-projects]')).toHaveCount(2);
	await expect(page.getByRole('textbox', { name: 'Name of Alpine' })).toHaveCount(2);
	await button(page, 'Preview').click();
	await expect(page.getByRole('link', { name: 'Alpine' })).toHaveCount(2);
	await button(page, 'Edit').click();
	await expect(saved(page)).toHaveCount(1);
	await page.reload();
	await expect(names(page).last()).toHaveValue('Alpine');
	await expect(page.locator('[data-projects]').first()).toHaveAttribute('data-layout', 'directory');
	await button(page, 'Local draft').click();
	await expect(page.getByRole('dialog', { name: 'Local draft only' })).toBeVisible();
	await expect(button(page, 'Sign in to continue')).toHaveCount(0);
	await page.keyboard.press('Escape');
	const other = await context.newPage();
	await other.goto('/edit/try');
	await expect(saved(other)).toBeVisible();
	await button(other, 'Site settings').click();
	await button(other, 'Discard local draft…').click();
	await field(page).fill('Beacon');
	await field(page).press('Enter');
	await expect(names(page)).toHaveCount(3);
	await expect(saved(page)).toBeVisible();
	await button(other, 'Discard draft').click();
	await expect(other.locator('[data-guest-draft=conflict]')).toHaveCount(1);
	await page.reload();
	await expect(names(page).last()).toHaveValue('Beacon');
});
test('a failed write keeps the edit in memory, then retries without touching the guest handoff', async ({
	page
}) => {
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click();
	await add(page);
	await expect(saved(page)).toBeVisible();
	await page.evaluate(() => {
		const open = indexedDB.open.bind(indexedDB);
		indexedDB.open = () => {
			indexedDB.open = open;
			throw new Error('unavailable');
		};
	});
	await field(page).fill('Atlas');
	await field(page).press('Enter');
	await expect(page.locator('[data-guest-draft=failed]')).toBeVisible();
	await expect(names(page).first()).toHaveValue('Atlas');
	await button(page, 'Retry saving').click();
	await expect(saved(page)).toBeVisible();
	const revisions = () =>
		page.evaluate(
			() =>
				new Promise<string[]>((resolve, reject) => {
					const open = indexedDB.open('atmo-page-trial');
					open.onerror = () => reject(open.error);
					open.onsuccess = () => {
						const store = open.result.transaction('local').objectStore('local');
						const handoff = store.get('draft');
						const local = store.get('local-projects');
						local.onsuccess = () =>
							resolve([handoff.result?.revision ?? 'none', local.result.revision]);
						open.result.close();
					};
				})
		);
	const before = await revisions();
	expect(before[0]).toBe('none');
	await page.reload();
	await expect(names(page).first()).toHaveValue('Atlas');
	await expect(saved(page)).toBeVisible();
	expect(await revisions()).toEqual(before);
});
test('drag cancels on an intervening reorder and measures the final drop', async ({ page }) => {
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click();
	await add(page);
	await field(page).fill('alpha.example beta.example gamma.example');
	await field(page).press('Enter');
	const cards = page.locator('[data-project]');
	const start = async () => {
		await cards.first().hover();
		const grip = (await cards.first().locator('[data-project-grip]').boundingBox())!;
		await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
		await page.mouse.down();
		const target = (await cards.last().boundingBox())!;
		await page.mouse.move(target.x + target.width * 0.9, target.y + target.height * 0.8, {
			steps: 5
		});
		await expect(page.locator('[data-project][data-drop]')).toHaveCount(1);
	};
	await start();
	await cards.last().locator('[data-project-grip]').dispatchEvent('keydown', { key: 'ArrowLeft' });
	await expect(names(page).nth(1)).toHaveValue('gamma.example');
	await page.mouse.up();
	await expect(names(page).first()).toHaveValue('alpha.example');
	await start();
	// Geometry changes without a pointermove. The final pointer is now before the last item.
	await cards.last().evaluate((el) => {
		el.style.transform = 'translateX(65%)';
	});
	await page.mouse.up();
	await expect(names(page).nth(1)).toHaveValue('alpha.example');
	await button(page, 'Undo').click();
	await expect(names(page).first()).toHaveValue('alpha.example');
});
test('unavailable storage cannot open an editable sandbox', async ({ page }) => {
	await page.addInitScript(() => {
		indexedDB.open = () => {
			throw new Error('unavailable');
		};
	});
	await page.goto('/edit/try');
	await expect(button(page, 'Retry reading')).toBeVisible();
	await expect(button(page, 'Continue without saving')).toHaveCount(0);
});
