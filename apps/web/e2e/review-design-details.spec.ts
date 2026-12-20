import { expect, test, type Locator } from '@playwright/test';
import { start } from './fixtures/start.ts';

for (const phone of [false, true]) {
	test.describe(phone ? 'Touch' : 'Keyboard', () => {
		test.use({
			viewport: phone ? { width: 320, height: 568 } : { width: 1280, height: 800 },
			hasTouch: phone,
			isMobile: phone,
			reducedMotion: 'reduce'
		});
		test('Customize previews and saves text spacing and buttons as one edit', async ({
			page,
			baseURL
		}) => {
			const origin = new URL(baseURL!).origin;
			await page.route('**/*', (route) => {
				const request = route.request();
				return new URL(request.url()).origin === origin && request.method() === 'GET'
					? route.continue()
					: route.abort();
			});
			await page.goto('/edit/try');
			await start(page);
			const activate = (item: Locator) => (phone ? item.tap() : item.press('Enter'));
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			const site = page.locator('[data-atmo-site=editor]');
			const appearance = () =>
				site.evaluate((el) => [
					...['heading-tracking', 'body-leading', 'text-measure', 'button-style'].map((key) =>
						el.getAttribute(`data-${key}`)
					),
					getComputedStyle(el).getPropertyValue('--theme-button-radius')
				]);
			const design = page.getByRole('dialog', { name: 'Design' });
			const details = design.getByText('Text spacing and buttons', { exact: true });
			const select = (name: string) => design.getByRole('combobox', { name, exact: true });
			const style = (name: string) => design.getByRole('radio', { name, exact: true });
			async function open() {
				await activate(button('Design'));
				await activate(design.getByRole('button', { name: /^Customize/ }));
				await expect(design.locator('#switcher-colors')).toHaveAttribute('data-ready', '');
				if (!phone) {
					await page.keyboard.press('Shift+Tab');
					await expect(details).toBeFocused();
				}
				await activate(details);
			}
			const before = await appearance();
			await open();
			const fields = [
				['Heading spacing', 'open', 'o'],
				['Line height', 'compact', 'c'],
				['Text width', 'wide', 'w'],
				['Button corners', 'full', 'p']
			] as const;
			for (const [name, value, key] of fields) {
				if (phone) await select(name).selectOption(value);
				else {
					await page.keyboard.press('Tab');
					await expect(select(name)).toBeFocused();
					await page.keyboard.press(key);
				}
				await expect(select(name)).toHaveValue(value);
			}
			if (phone) await style('Print').tap();
			else {
				await page.keyboard.press('Tab');
				await expect(style('Auto')).toBeFocused();
				await page.keyboard.press('ArrowLeft');
				await page.keyboard.press('Space');
			}
			await expect(style('Print')).toBeChecked();
			await expect(style('Print')).toBeInViewport({ ratio: 1 });
			const after = await appearance();
			expect(after.slice(0, 4)).toEqual(['open', 'compact', 'wide', 'print']);
			expect(after[4]).not.toBe(before[4]);
			await activate(button('Done'));
			await activate(button('Undo'));
			await expect.poll(appearance).toEqual(before);
			await activate(button('Redo'));
			await expect.poll(appearance).toEqual(after);
			await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
			await page.reload();
			await expect(button('Design')).toBeVisible({ timeout: 60_000 });
			await expect.poll(appearance).toEqual(after);
			await activate(button('Site settings'));
			const settings = page.getByRole('dialog', { name: 'Site settings' });
			await expect(settings).toBeVisible();
			await expect(settings.getByText('Text spacing and buttons')).toHaveCount(0);
			await expect(settings.getByLabel('Button style')).toHaveCount(0);
			await page.keyboard.press('Escape');
			await open();
			for (const [name, value] of fields) await expect(select(name)).toHaveValue(value);
			await expect(style('Print')).toBeChecked();
			await select('Text width').selectOption('auto');
			await expect(site).not.toHaveAttribute('data-text-measure');
			await page.keyboard.press('Escape');
			await expect(button('Design')).toBeFocused();
			await expect.poll(appearance).toEqual(after);
			await expect(button('Undo')).toBeDisabled();
		});
	});
}
