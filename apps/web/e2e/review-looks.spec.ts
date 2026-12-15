import { expect, test } from '@playwright/test';
test.use({ viewport: { width: 1280, height: 900 } });
test('a card shows the look it inherits, pins it, resets by keyboard and undoes', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' && new URL(route.request().url()).origin === origin
			? route.continue()
			: route.abort()
	);
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	const dialog = page.getByRole('dialog');
	const radio = (name: string) => dialog.getByRole('radio', { name, exact: true });
	await page.goto('/edit/try');
	await b('Start editing').click();
	await b('Add').click();
	await b('Card').click();
	await dialog.getByRole('button', { name: 'Text', exact: true }).click();
	await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toBeFocused();
	await page.keyboard.type('Hello');
	await expect(page.locator('[data-node][aria-label=Text]')).toContainText('Hello');
	await page.keyboard.press('Escape');
	const card = page.locator('[data-node][aria-label=Text]');
	await expect(card).toBeFocused();
	await page.keyboard.press('Space');
	await expect(dialog.getByText('Default', { exact: false })).toHaveCount(0);
	await expect(radio('Paragraph')).toBeChecked(); // inherited, shown as the selection
	await expect(b('Reset')).toBeHidden();
	await radio('Paragraph').focus();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	await expect(radio('Display')).toBeChecked();
	await expect(card.locator('[data-treatment]').first()).toHaveAttribute(
		'data-treatment',
		'display'
	);
	await b('Reset').focus();
	await page.keyboard.press('Enter');
	await expect(b('Reset')).toBeHidden();
	await expect(radio('Paragraph')).toBeFocused();
	await expect(card.locator('[data-treatment]').first()).toHaveAttribute('data-treatment', 'auto');
	// Pinning the inherited look is an explicit choice.
	await page.keyboard.press('Enter');
	await expect(b('Reset')).toBeVisible();
	await expect(radio('Paragraph')).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(dialog).toHaveCount(0);
	await expect(card).toBeFocused();
	await b('Undo').click();
	await b('Undo').click();
	await expect(card.locator('[data-treatment]').first()).toHaveAttribute(
		'data-treatment',
		'display'
	);
});
