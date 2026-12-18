import { expect, type Page } from '@playwright/test';
/** Empty workspaces are explicit, not the sample site shown for Blento or Links. */
export async function start(page: Page, layout: 'Grid' | 'List' | 'Blank' = 'Blank') {
	await page.getByRole('button', { name: 'Make it yours: edit Blank' }).click({ timeout: 60000 });
	const add = page.locator('[data-plus]');
	await expect(add).toBeVisible();
	if (layout === 'Blank') return;
	await add.click();
	await page.getByRole('button', { name: 'Layouts', exact: true }).click();
	await page
		.locator('[data-tile]')
		.and(page.getByRole('button', { name: layout, exact: true }))
		.click();
}
