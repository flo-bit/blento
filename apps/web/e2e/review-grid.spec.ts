import { expect, test } from '@playwright/test';

test('themed grid cards and their paper keep their width in Preview', async ({ page, baseURL }) => {
	await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' &&
		new URL(route.request().url()).origin === new URL(baseURL!).origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/?layout=grid', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /Start editing/ }).click();
	await page.locator('[data-guest-draft=saved]').waitFor();
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const cards = page.locator('#preview-map, #preview-clock, #preview-drawing');
	const geometry = () =>
		cards.evaluateAll((nodes) =>
			nodes
				.map((node) => {
					const { x, width, height } = node.getBoundingClientRect();
					return [node.id, Math.round(x), Math.round(width), Math.round(height)];
				})
				.sort()
		);
	for (const width of [1360, 1000, 390, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		if (width === 1280) {
			await button('Structure').click();
			await page.getByRole('tab', { name: 'Sections' }).click();
			await page.getByRole('radio', { name: 'Accent', exact: true }).click();
			await button('Structure').click();
		}
		await button('Preview').click();
		await expect(page.locator('[data-preview] #preview-map')).toBeVisible();
		await expect(cards).toHaveCount(3);
		const expected = await geometry();
		const paper = page.locator('.section-frame[data-surface=accent]');
		const paperWidth = width === 1280 ? (await paper.boundingBox())!.width : 0;
		await button('Edit').click();
		await expect.poll(geometry).toEqual(expected);
		if (paperWidth)
			await expect(paper.locator('[data-section]')).toHaveCSS('width', `${paperWidth}px`);
	}
});
