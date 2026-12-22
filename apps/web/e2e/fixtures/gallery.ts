import { expect, type Page } from '@playwright/test';

export const presentation = (page: Page, name: string) =>
	page
		.getByRole('group', { name: 'Gallery presentation' })
		.getByRole('radio', { name: name === 'Grid' ? 'Tiles' : name, exact: true });

/** Start in the open Layouts picker, exactly as for any other section. */
export async function addCarousel(page: Page) {
	await page.locator('[data-tile=layout-gallery]').click();
	await page.getByRole('button', { name: 'Edit gallery', exact: true }).last().click();
	await presentation(page, 'Carousel').click();
	await expect(page.locator('[data-layout=carousel]').last()).toBeVisible();
	await page.keyboard.press('Escape');
}
