import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';

for (const width of [1280, 320]) {
	test(`Design and Customize survive Site settings, Undo and draft reload at ${width}px`, async ({
		page,
		baseURL
	}) => {
		const phone = width === 320;
		await page.setViewportSize({ width, height: phone ? 720 : 860 });
		await page.emulateMedia({ colorScheme: phone ? 'dark' : 'light' });
		const origin = new URL(baseURL!).origin;
		const writes: string[] = [];
		await page.route('**/*', (route) => {
			const request = route.request();
			const url = new URL(request.url());
			if (request.method() !== 'GET') {
				if (url.pathname !== '/api/csp-report') writes.push(url.pathname);
				return route.abort();
			}
			return url.origin === origin ? route.continue() : route.abort();
		});
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const picker = page.getByRole('dialog', { name: 'Design' });
		const customize = picker.getByRole('button', { name: /^Customize/ });
		const select = (name: string) => picker.getByRole('combobox', { name, exact: true });
		const site = page.locator('[data-atmo-site=editor]');
		const appearance = () =>
			site.evaluate((el) => {
				const style = getComputedStyle(el);
				return ['--theme-font-heading', '--theme-font-body', '--accent-500', '--base-500'].map(
					(key) => style.getPropertyValue(key)
				);
			});
		await page.goto('/edit/try');
		await start(page);
		await page.getByRole('textbox', { name: 'Site name' }).fill('The Sunday Press');
		await page.getByRole('textbox', { name: 'Description' }).fill('Notes on print');
		const before = await appearance();
		await b('Design').click();
		await b('Paperback').press('Enter');
		await b('Riviera').click();
		const mode = b(phone ? 'Use dark colors' : 'Use light colors');
		if (await mode.isVisible()) await mode.click();
		await customize.click();
		await select('Body text').selectOption('nunito');
		await select('Corners').selectOption('lg');
		await select('Cards').selectOption('elevated');
		await b('Done').click();
		await expect(picker).toHaveCount(0);
		const after = await appearance();
		expect(after[0]).not.toBe(before[0]);
		expect(after[2]).not.toBe(before[2]);
		await b('Undo').click();
		await expect.poll(appearance).toEqual(before);
		await b('Redo').click();
		await expect.poll(appearance).toEqual(after);
		await b('Site settings').click();
		const settings = page.getByRole('dialog', { name: 'Site settings' });
		await expect(settings.getByRole('tab')).toHaveCount(0);
		await expect(b('Choose Favicon')).toBeVisible();
		await expect(b('Choose Open Graph image')).toBeVisible();
		expect(await settings.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
		await page.keyboard.press('Escape');
		await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
		await page.reload();
		await b('Design').click();
		await expect(picker.getByRole('button', { name: /^Themes/ })).toHaveAccessibleName(
			'Themes: Paperback, Riviera'
		);
		await customize.click();
		await expect(select('Headings')).toHaveValue('source-serif-4');
		await expect(select('Body text')).toHaveValue('nunito');
		await expect(select('Corners')).toHaveValue('lg');
		await expect(select('Cards')).toHaveValue('elevated');
		await page.keyboard.press('Escape');
		await expect(b('Undo')).toBeDisabled();
		await b('Preview').click();
		await expect.poll(appearance).toEqual(after);
		await expect(site).toHaveClass(phone ? /dark/ : /light/);
		await expect(page.getByRole('heading', { name: 'The Sunday Press' })).toHaveCSS(
			'font-family',
			/Source Serif/
		);
		await expect(page.getByText('Notes on print', { exact: true })).toHaveCSS(
			'font-family',
			/Nunito/
		);
		expect(writes).toEqual([]);
	});
}
