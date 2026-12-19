import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });
for (const width of [390, 820, 1360]) {
	test.describe(`Projects image at ${width}`, () => {
		test.use({ viewport: { width, height: 900 }, hasTouch: width < 1000 });
		test('Edit the toucan directly and undo a replacement', async ({ page, context, baseURL }) => {
			const origin = new URL(baseURL!).origin;
			await context.route('**/*', (route) =>
				new URL(route.request().url()).origin === origin && route.request().method() === 'GET'
					? route.continue()
					: route.abort()
			);
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await page.goto('/?layout=carousel');
			await expect(button('Edit image')).toHaveCount(0);
			await button('Start editing: Projects').click();
			await page.waitForURL('**/edit/try');
			const edit = button('Edit image').first();
			await expect(edit).toBeVisible({ timeout: 60_000 });
			const toucan = page.locator('.media img').first();
			const source = await toucan.getAttribute('src');
			if (width < 1000) await edit.tap({ position: { x: 40, y: 80 } });
			else await edit.click({ position: { x: 40, y: 80 } });
			const alt = page.getByRole('textbox', { name: 'Alt text' });
			await expect(alt).toHaveValue(/toucan/i);
			await alt.fill('A toucan in profile');
			await expect(toucan).toHaveAttribute('alt', 'A toucan in profile');
			await button('Crop').click();
			await expect(button('Reposition image')).toBeVisible();
			await button('Done').click();
			await edit.press('Enter');
			const picker = page.waitForEvent('filechooser');
			await button('Replace').click();
			await (await picker).setFiles('static/home/corgi.webp');
			await expect(toucan).not.toHaveAttribute('src', source!);
			await expect(toucan).toHaveAttribute('alt', 'A toucan in profile');
			await button('Undo').click();
			await expect(toucan).toHaveAttribute('src', source!);
			await button('Preview').click();
			await expect(button('Edit image')).toHaveCount(0);
		});
	});
}
