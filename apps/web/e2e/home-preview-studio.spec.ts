import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', viewport: { width: 779, height: 672 }, deviceScaleFactor: 2 });

test('Studio keeps edge-aligned type clear of Candy’s photo corners, including on a copy', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	await page.context().route('**/*', (route) => {
		const url = new URL(route.request().url());
		return url.origin === origin &&
			!url.pathname.includes('umami') &&
			route.request().method() === 'GET'
			? route.continue()
			: route.abort();
	});
	await page.goto('/home-preview?layout=mosaic&theme=Candy&colors=Signal', {
		waitUntil: 'networkidle'
	});

	async function checkSpread() {
		const spread = page.locator(':is(#preview-opening, [data-section="preview-opening"])');
		await expect(spread.locator('.text-card')).toHaveCount(5);
		await page.evaluate(() => document.fonts.ready);
		// A range can be entirely inside the card and still lose its first letter to either mask.
		const clipped = await spread.locator('.text-card').evaluateAll((cards) =>
			cards
				.filter((card) => {
					const frame = card.closest('.card-inner')!;
					const copy = card.querySelector('.copy')!.getBoundingClientRect();
					return [card, frame].some(
						(box) =>
							getComputedStyle(box).borderRadius !== '0px' ||
							copy.bottom > box.getBoundingClientRect().bottom + 1
					);
				})
				.map((card) => card.textContent)
		);
		expect(clipped).toEqual([]);
		const prints = spread.locator('.card-inner:has(img)');
		await expect(prints).toHaveCount(3);
		await expect(prints.first()).not.toHaveCSS('border-radius', '0px');
	}

	await checkSpread();
	await page.setViewportSize({ width: 320, height: 672 });
	await checkSpread();
	await page.setViewportSize({ width: 779, height: 672 });
	await page.getByRole('button', { name: 'Edit a copy of Studio' }).click();
	await expect(page.locator('main[data-content-only]')).toBeVisible();
	const name = page.locator('[data-node="preview-name-atmo"]');
	await expect(name).toHaveText('atmo.page');
	await name.press('Enter');
	const field = name.getByRole('textbox');
	await field.fill('Marguerite Delacroix');
	await field.press('Escape');
	await checkSpread();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.locator('#preview-name-atmo')).toHaveText('Marguerite Delacroix');
	await checkSpread();
});
