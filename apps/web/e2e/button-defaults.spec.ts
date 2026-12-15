import { expect, test } from '@playwright/test';

for (const layout of ['Bento', 'Links']) {
	test(`${layout} button Looks inherit, override and reset through draft and preview`, async ({
		page,
		baseURL
	}, info) => {
		const origin = new URL(baseURL!).origin;
		await page.route('**/*', (route) =>
			route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
				? route.continue()
				: route.abort()
		);
		await page.setViewportSize({ width: 1280, height: 940 });
		const b = (name: string) => page.getByRole('button', { name, exact: true });
		const dialog = page.getByRole('dialog');
		const radio = (name: string) => dialog.getByRole('radio', { name, exact: true });
		const picker = dialog.getByRole('button', { name: /^Look:/ });
		const cards = page.locator('[data-node][aria-label=Button]');
		const actions = cards.locator('[data-action]');
		const looks = async (...ids: string[]) =>
			expect
				.poll(() =>
					actions.evaluateAll((els) => els.map((el) => el.getAttribute('data-action')).sort())
				)
				.toEqual(ids.sort());
		async function add(text: string) {
			await b('Add').click();
			await b('Card').click();
			await dialog.getByRole('button', { name: 'Button', exact: true }).click();
			await dialog.getByLabel('URL').fill('example.org/hello');
			await dialog.getByLabel('Button text').fill(text);
			await b('Add button').click();
		}
		async function choose(name: string) {
			if ((await picker.getAttribute('aria-expanded')) === 'false') await picker.click();
			await dialog
				.getByRole('group', { name: 'Look', exact: true })
				.getByRole('radio', { name, exact: true })
				.click();
		}
		async function defaults() {
			await b('Site settings').click();
			await dialog.getByText('Default looks', { exact: true }).click();
			await expect(dialog.getByRole('combobox', { name: 'Card type' })).toHaveValue('button');
		}
		const close = () => page.keyboard.press('Escape');
		const shot = async (name: string) =>
			page.screenshot({ path: info.outputPath(name + '.png'), animations: 'disabled' });
		await page.goto('/edit/try');
		if (layout === 'Links') await page.getByRole('button', { name: /^Links/ }).click();
		await b('Start editing').click();
		await add('First');
		await looks('auto');
		await defaults();
		await radio('Whole site').click();
		await choose('Pill');
		await looks('pill');
		await shot('site');
		await radio('This page').click();
		await choose('Auto');
		await looks('auto');
		await b('Use site default').click();
		await looks('pill');
		await choose('Ticket');
		await looks('ticket');
		await shot('page');
		await close();
		await b('Undo').click();
		await looks('pill');
		await b('Redo').click();
		await looks('ticket');
		await b('Edit button text: First').click();
		const label = page.getByRole('textbox', { name: 'Button text' });
		await label.fill('Read the journal');
		await label.press('Enter');
		await expect(actions).toHaveText('Read the journal');
		await looks('ticket');
		await add('Second');
		await looks('ticket', 'ticket');
		const second = cards.filter({ hasText: 'Second' });
		await second.hover();
		await second.locator('[data-settings-button]').click();
		await choose('Auto');
		await looks('auto', 'ticket');
		await shot('card');
		await choose('Stamp');
		await looks('stamp', 'ticket');
		await b('Reset').click();
		await looks('ticket', 'ticket');
		// The inherited look stays visible as the selection, and the keyboard stays in the picker.
		await expect(b('Reset')).toBeHidden();
		await expect(picker).toBeFocused();
		await expect(picker).toHaveAccessibleName('Look: Ticket');
		await expect(radio('Ticket')).toBeChecked();
		await choose('Auto');
		await close();
		await defaults();
		await b('Use site default').click();
		await looks('auto', 'pill');
		await close();
		await add('Third');
		await looks('auto', 'pill', 'pill');
		await page.locator('[data-guest-draft="saved"]').waitFor();
		await page.reload();
		await looks('auto', 'pill', 'pill');
		await b('Preview').click();
		await expect(page.locator('a[data-action=pill]')).toHaveCount(2);
		await expect(
			page.locator('a[data-action=pill]').filter({ hasText: 'Read the journal' })
		).toBeVisible();
		await expect(page.locator('[data-action=auto]')).toHaveCount(1);
		await shot('preview');
	});
}
