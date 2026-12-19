import { expect, test, type Page } from '@playwright/test';

// The homepage renders the published starter. Hand it off unchanged to the guest
// editor and compare the same content, not a second hand-built fixture.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin && request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

async function edit(page: Page) {
	await page.getByRole('button', { name: /Start editing/ }).click();
	await expect(page.locator('[data-atmo-site=editor][data-editing]')).toBeVisible();
}
async function preview(page: Page) {
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.locator('[data-atmo-site=editor]:not([data-editing])')).toBeVisible();
}

const pills = (page: Page) =>
	page.locator('[data-atmo-site] :is(a.row-card, div.row-card > .flex-1)').evaluateAll((rows) =>
		rows.map((row) => {
			const style = getComputedStyle(row);
			const title = getComputedStyle(row.firstElementChild!);
			return [
				style.backgroundColor,
				style.color,
				Math.sign(parseFloat(style.rotate)),
				style.borderRadius,
				title.fontWeight,
				title.fontFamily,
				getComputedStyle(row, '::before').content
			];
		})
	);

const faces = (page: Page) =>
	page.locator('#preview-city, #preview-map, #preview-fuji').evaluateAll((cards) =>
		Object.fromEntries(
			cards.map((card) => {
				const style = getComputedStyle(card);
				// The editor can have a narrower gutter. Compare the direction of the
				// asymmetric corner, not its absolute size or the DOM index.
				const corner = Math.sign(
					parseFloat(style.borderTopLeftRadius) - parseFloat(style.borderTopRightRadius)
				);
				return [card.id, [corner, getComputedStyle(card, '::before').rotate]];
			})
		)
	);

for (const width of [1360, 390]) {
	test(`Wobbly link pills keep their stagger and editable targets at ${width}px`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/?layout=links&theme=Wobbly', { waitUntil: 'networkidle' });
		const published = await pills(page);
		expect(new Set(published.map(([fill]) => fill)).size).toBe(4);
		await edit(page);
		await expect.poll(() => pills(page)).toEqual(published);
		const first = page.locator('[data-row]').first();
		await first.getByRole('button', { name: /Edit title:/ }).click();
		await expect(first.getByRole('textbox', { name: 'Title' })).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(first.locator('.row-card')).toHaveCSS('rotate', 'none');
		await first.getByRole('button', { name: 'Change URL' }).click();
		await expect(page.getByRole('dialog', { name: 'Change URL' })).toBeVisible();
		await page.keyboard.press('Escape');
		await preview(page);
		await expect.poll(() => pills(page)).toEqual(published);
	});
	for (const theme of ['Wobbly', 'Scrapbook']) {
		test(`${theme} follows Bento desktop placement, not document order, at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/?layout=grid&theme=${theme}`, { waitUntil: 'networkidle' });
			const published = await faces(page);
			expect(published['preview-city']).toEqual(theme === 'Wobbly' ? [1, 'none'] : [0, '-4deg']);
			await edit(page);
			await expect.poll(() => faces(page)).toEqual(published);
			// The source starts with the ride, but the desktop grid starts with Shinsekai.
			await expect(page.locator('[data-sticker-card]').first()).toHaveAttribute(
				'data-node',
				'preview-ride'
			);
			await preview(page);
			await expect.poll(() => faces(page)).toEqual(published);
			if (width === 1360) {
				// Nudging Osaka left pushes the photo below it. The accents follow
				// the new placement, not the document or the initial arrangement.
				await page.getByRole('button', { name: 'Edit', exact: true }).click();
				await page.locator('[data-node="preview-map"]').press('ArrowLeft');
				await expect
					.poll(async () => (await faces(page))['preview-city'])
					.toEqual(theme === 'Wobbly' ? [-1, 'none'] : [0, '4deg']);
				const moved = await faces(page);
				await preview(page);
				await expect.poll(() => faces(page)).toEqual(moved);
			}
		});
	}
}
