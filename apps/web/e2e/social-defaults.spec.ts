import { expect, test } from '@playwright/test';

for (const layout of ['Bento', 'Links']) {
	test(`${layout} social defaults keep a tile separate from a one-link group`, async ({
		page,
		baseURL
	}, info) => {
		const origin = new URL(baseURL!).origin;
		await page.route('**/*', (route) =>
			route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
				? route.continue()
				: route.abort()
		);
		await page.setViewportSize({ width: 1280, height: 940 });
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const dialog = page.getByRole('dialog');
		const radio = (name: string) => dialog.getByRole('radio', { name, exact: true });
		const type = dialog.getByRole('combobox', { name: 'Card type' });
		const tile = page.locator('[data-node][aria-label="Big social icon"]');
		const icons = page.locator('[data-node][aria-label="Social icons"]');
		async function add(name: string) {
			await b('Add').click();
			await b('Card').click();
			await dialog.getByRole('button', { name: 'Social icons', exact: true }).click();
			await dialog
				.getByRole('button', { name: name === 'Social icons' ? 'Row of icons' : 'One large icon' })
				.click();
			await dialog.getByLabel('URL').fill('github.com/sol-example');
			await dialog.getByRole('button', { name: 'Add link', exact: true }).click();
		}
		async function defaults() {
			await b('Site settings').click();
			await dialog.getByText('Default looks', { exact: true }).click();
		}
		const close = () => page.keyboard.press('Escape');
		const shot = async (name: string) =>
			page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
		async function check(single: string, group: string) {
			await expect(page.locator('[data-social-look]')).toHaveAttribute('data-social-look', single);
			await expect(page.locator(`[data-social-icons] .target.${group}`)).toHaveCount(1);
		}
		await page.goto('/edit/try');
		if (layout === 'Links') await page.getByRole('button', { name: /^Links/ }).click();
		await b('Start editing').click();
		await add('Big social icon');
		await defaults();
		await radio('Whole site').click();
		await type.selectOption('bigsocial');
		await radio('Signature').click();
		await type.selectOption('social-icons');
		await radio('Bare').click();
		await close();
		await tile.click();
		await tile.locator('[data-settings-button]').click();
		await dialog.getByLabel('Display name or handle').fill('@sol-example');
		await close();
		await add('Social icons');
		await check('signature', 'bare');
		await icons.hover();
		await icons.locator('[data-settings-button]').click();
		await radio('Soft square').click();
		await check('signature', 'soft-square');
		await b('Reset').click();
		await check('signature', 'bare');
		await close();
		await defaults();
		await type.selectOption('social-icons');
		await radio('Colour').click();
		await check('signature', 'colour');
		await type.selectOption('bigsocial');
		await radio('Profile').click();
		await check('profile', 'colour');
		await shot('defaults');
		await type.selectOption('social-icons');
		await dialog
			.getByRole('group', { name: 'Look', exact: true })
			.getByRole('radio', { name: 'Auto', exact: true })
			.click();
		await check('profile', 'solid-circle');
		await b('Use site default').click();
		await check('profile', 'bare');
		await close();
		await icons.click({ position: { x: 6, y: 12 } });
		await icons.locator('[data-settings-button]').click();
		await radio('Auto').click();
		await check('profile', 'solid-circle');
		await close();
		await b('Undo').click();
		await check('profile', 'bare');
		await b('Redo').click();
		await check('profile', 'solid-circle');
		await page.locator('[data-guest-draft=saved]').waitFor();
		await page.reload();
		await check('profile', 'solid-circle');
		await b('Preview').click();
		await check('profile', 'solid-circle');
		await expect(page.locator('[data-social-look]')).toContainText('@sol-example');
		await shot('preview');
	});
}
