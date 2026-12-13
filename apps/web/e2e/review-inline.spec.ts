import { expect, test } from '@playwright/test';

for (const width of [1280, 320]) {
	test(`button labels stay put while editing at ${width}px`, async ({ page, baseURL }) => {
		const origin = new URL(baseURL!).origin;
		await page.route('**/*', (route) => {
			const r = route.request();
			return r.method() === 'GET' && new URL(r.url()).origin === origin
				? route.continue()
				: route.abort();
		});
		await page.setViewportSize({ width, height: 800 });
		await page.emulateMedia({
			reducedMotion: 'reduce',
			colorScheme: width === 320 ? 'dark' : 'light'
		});
		await page.goto('/edit/try');
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		await b('Start editing').click();
		await b('Add a card').click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: 'Button', exact: true }).click();
		await dialog.getByLabel('URL').fill('example.org/hello');
		await dialog.getByLabel('Button text').fill('hello');
		await dialog.getByRole('button', { name: 'Add button' }).click();
		const pill = page.locator('.button-label').first();
		await pill.scrollIntoViewIfNeeded();
		await page.evaluate(() => document.fonts.ready);
		const measure = () =>
			pill.evaluate((el) => {
				const rect = el.getBoundingClientRect();
				const inner = el.querySelector('button,textarea')!.getBoundingClientRect();
				return [
					rect.x + scrollX,
					rect.y + scrollY,
					rect.width,
					rect.height,
					inner.x - rect.x,
					inner.y - rect.y,
					inner.width,
					inner.height
				];
			});
		const before = await measure();
		await pill.getByText('hello', { exact: true }).click();
		const field = pill.getByRole('textbox', { name: 'Button text' });
		await expect(field).toBeFocused();
		const after = await measure();
		expect(after.map((v, i) => Math.round(v - before[i]))).toEqual(before.map(() => 0));
		await field.fill('Try it');
		await field.press('Escape');
		await expect(pill).toHaveText('hello');
	});
}
