import { expect, test } from '@playwright/test';

for (const width of [1280, 320]) {
	test(`appearance: one-step shuffle and persistent type at ${width}px`, async ({
		page,
		baseURL
	}, info) => {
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
			if (url.origin !== origin) return route.abort();
			if (url.pathname === '/api/stickers') return route.fulfill({ json: { items: [] } });
			return route.continue();
		});
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const radio = (name: string) => page.getByRole('radio', { name, exact: true });
		const hero = page.locator('[data-story=hero]');
		const site = page.locator('[data-atmo-site=editor]');
		const appearance = () =>
			site.evaluate((el) => {
				const style = getComputedStyle(el);
				return ['--theme-font-heading', '--theme-font-body', '--accent-500', '--base-500'].map(
					(key) => style.getPropertyValue(key)
				);
			});
		const shot = async (label: string) => {
			await page.evaluate(() => document.fonts.ready);
			await page.screenshot({ path: info.outputPath(label + '.png'), animations: 'disabled' });
		};
		const title = 'The Sunday Press';
		const intro =
			'Notes on print, paper and the people behind small editions. Published every other Sunday.';
		await page.goto('/edit/try');
		await b('Templates').click({ timeout: 30000 });
		await page.getByRole('button', { name: /^Product/ }).click();
		await b('Start editing').click();
		await hero.getByRole('textbox', { name: 'Hero title' }).fill(title);
		await hero.getByRole('textbox', { name: 'Description' }).fill(intro);
		await hero.getByRole('button', { name: 'Add button' }).click();
		await page.getByRole('textbox', { name: 'Button text', exact: true }).fill('Read issue 01');
		await page.getByRole('textbox', { name: 'URL', exact: true }).fill('example.org/issue');
		await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
		await b('Site settings').click();
		const settings = page.getByRole('dialog', { name: 'Site settings' });
		await expect(settings.getByRole('tab', { name: 'Icons & sharing' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await expect(b('Choose Favicon')).toBeVisible();
		await expect(b('Choose Open Graph image')).toBeVisible();
		await settings.getByRole('tab', { name: 'Colors' }).click();
		await expect(settings.locator('[data-look-preview]')).toHaveCount(1);
		expect(await settings.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
		await shot('colors');
		await settings.getByRole('tab', { name: 'Themes' }).click();
		await radio(phone ? 'Dark' : 'Light').click();
		const before = await appearance();
		await b('Surprise me').click();
		await expect.poll(async () => (await appearance())[2]).not.toBe(before[2]);
		const after = await appearance();
		expect(after[0]).not.toBe(before[0]);
		await shot('surprise');
		await page.keyboard.press('Escape');
		await b('Undo').click();
		await expect.poll(appearance).toEqual(before);
		await b('Redo').click();
		await expect.poll(appearance).toEqual(after);
		await b('Site settings').click();
		await page.getByText('Fonts & corners', { exact: true }).click();
		await radio('Journal').click();
		await expect(radio('Journal').getByText('Journal')).toHaveCSS('font-family', /Source Serif/);
		await expect(radio('Studio').getByText('Field notes')).toHaveCSS('font-family', /Source Serif/);
		await radio('Index').scrollIntoViewIfNeeded();
		await shot('pairs');
		await page.getByText('Text spacing', { exact: true }).click();
		for (const [name, value] of [
			['Heading spacing', 'open'],
			['Line height', 'airy'],
			['Text width', 'narrow']
		]) {
			await page.getByRole('combobox', { name, exact: true }).selectOption(value);
		}
		await radio('Outline').click();
		await expect(hero.locator('.story-primary')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
		await radio('Print').click();
		await shot('details');
		if (phone)
			expect(
				await page.getByRole('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)
			).toBeLessThanOrEqual(1);
		await expect(hero.locator('h2')).toHaveCSS('font-family', /Source Serif/);
		await expect(hero.locator('.story-primary')).toHaveCSS('box-shadow', /3px 3px/);
		await page.keyboard.press('Escape');
		const saved = await appearance();
		await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached();
		await page.reload();
		await b('Site settings').click();
		await page.getByText('Fonts & corners', { exact: true }).click();
		await expect(radio('Journal')).toBeChecked();
		await expect(radio('Print')).toBeChecked();
		await page.keyboard.press('Escape');
		await expect(b('Undo')).toBeDisabled();
		await b('Preview').click();
		await expect.poll(appearance).toEqual(saved);
		await expect(site).toHaveClass(phone ? /dark/ : /light/);
		await expect(site).toHaveAttribute('data-text-measure', 'narrow');
		await expect(hero.getByRole('heading', { name: title })).toHaveCSS(
			'font-family',
			/Source Serif/
		);
		await expect(hero.getByText(intro)).toHaveCSS('font-family', /Geist/);
		await expect(hero.getByRole('link', { name: 'Read issue 01' })).toHaveCSS(
			'box-shadow',
			/3px 3px/
		);
		const ratio = (selector: string, property: 'letterSpacing' | 'lineHeight') =>
			hero.locator(selector).evaluate((el, key) => {
				const style = getComputedStyle(el);
				return parseFloat(style[key]) / parseFloat(style.fontSize);
			}, property);
		expect(await ratio('h2', 'letterSpacing')).toBeCloseTo(0.045);
		expect(await ratio('p', 'lineHeight')).toBeCloseTo(1.85);
		await shot('preview');
		expect(writes).toEqual([]);
	});
}
