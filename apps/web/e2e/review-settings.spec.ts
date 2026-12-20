import { expect, test, type Locator, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (root: Locator, name: string) => root.getByRole('textbox', { name, exact: true });

test.beforeEach(async ({ page, baseURL }) => {
	await page.route('**/*', (route) => {
		const request = route.request();
		return request.method() === 'GET' && new URL(request.url()).origin === baseURL
			? route.continue()
			: route.abort();
	});
	await page.goto('/edit/try');
	await start(page);
});

for (const phone of [false, true]) {
	test.describe(phone ? 'Phone' : 'Desktop', () => {
		test.use({
			viewport: phone ? { width: 320, height: 640 } : { width: 1360, height: 820 },
			hasTouch: phone,
			isMobile: phone,
			colorScheme: phone ? 'dark' : 'light'
		});
		const press = (target: Locator) => (phone ? target.tap() : target.click());

		test('Edit link hands off to Site settings without stranding focus or blocking clicks', async ({
			page
		}) => {
			const dialog = page.getByRole('dialog');
			const settings = button(page, 'Site settings');
			const card = page.locator('[data-node][aria-label=Button]');
			const link = card.getByRole('button', { name: /^(Change URL|Edit link)$/ });
			await press(page.locator('[data-plus]'));
			await press(dialog.getByRole('button', { name: 'Button', exact: true }));
			await dialog.getByLabel('URL').fill('example.org');
			await dialog.getByLabel('Button text').fill('Read');
			await press(button(page, 'Add button'));
			if (!phone) await card.hover();
			await press(link);
			await expect(dialog).toHaveAccessibleName('Edit link');
			await expect
				.poll(() => dialog.evaluate((el) => el.contains(document.activeElement)))
				.toBe(true);
			const text = field(dialog, 'Button text');
			await expect(text).toHaveValue('Read');
			await text.clear();
			await text.pressSequentially('Read more');
			await expect(card.getByText('Read more', { exact: true })).toBeVisible();
			// Phone sheets are modal: the background stays blocked until dismissed.
			if (phone) await press(button(page, 'Close dialog'));
			await press(settings);
			await expect(dialog).toHaveCount(1);
			await expect(dialog).toHaveAccessibleName('Site settings');
			await expect(dialog.getByRole('tab')).toHaveCount(0);
			await expect(button(page, 'Choose Favicon')).toBeVisible();
			await press(field(dialog, 'Site name'));
			await page.keyboard.type('River');
			await page.keyboard.press('Escape');
			await expect(dialog).toHaveCount(0);
			await expect(settings).toBeFocused();
			await expect(page.locator('body')).not.toHaveCSS('pointer-events', 'none');
			await settings.press('Enter');
			await expect(field(dialog, 'Site name')).toHaveValue('River');
			await press(button(page, 'Close dialog'));
			await press(button(page, 'Edit button text: Read more'));
			await field(card, 'Button text').fill('Open');
			await field(card, 'Button text').press('Enter');
			await link.press('Enter');
			await expect(text).toHaveValue('Open');
			const url = dialog.getByLabel('URL');
			await url.fill('example.org/open');
			await url.press('Enter');
			await expect(dialog).toHaveCount(0);
			await page.locator('[data-guest-draft=saved]').waitFor();
			await page.reload();
			await press(button(page, 'Preview'));
			await expect(page.getByRole('link', { name: 'Open' })).toHaveAttribute(
				'href',
				'https://example.org/open'
			);
		});

		test('Profile fields, photo, Undo and Preview publishing share a guest draft', async ({
			page
		}) => {
			const inline = page.locator('[data-profile-editor]');
			const dialog = page.getByRole('dialog');
			const edit = button(page, 'Edit profile');
			await field(inline, 'Site name').fill('Lin');
			if (!phone) await inline.hover();
			await press(edit);
			await expect(field(dialog, 'Site name')).toHaveValue('Lin');
			await field(dialog, 'Site name').fill('River');
			await field(dialog, 'Description').fill('By the sea');
			const chooser = page.waitForEvent('filechooser');
			await press(button(page, 'Choose site picture'));
			await (await chooser).setFiles('static/home/up.webp');
			await expect(inline.locator('img')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(field(inline, 'Site name')).toHaveValue('River');
			await expect(field(inline, 'Description')).toHaveValue('By the sea');
			await press(button(page, 'Undo'));
			await expect(inline.locator('img')).toHaveCount(0);
			await press(button(page, 'Redo'));
			await expect(inline.locator('img')).toBeVisible();
			const bio = 'At the shore\n'.repeat(48).trim();
			await field(inline, 'Description').fill(bio);
			await edit.press('Enter');
			await expect(field(dialog, 'Description')).toHaveValue(bio);
			// Assistive activation without an outside pointerdown must close the old popover too.
			if (!phone) {
				await button(page, 'Site settings').evaluate((node) => (node as HTMLButtonElement).click());
				await expect(page.getByRole('dialog', { name: 'Site settings' })).toBeVisible();
				await expect(dialog).toHaveCount(1);
			}
			await page.keyboard.press('Escape');
			await expect(dialog).toHaveCount(0);
			await page.locator('[data-guest-draft=saved]').waitFor();
			await page.reload();
			await expect(field(inline, 'Description')).toHaveValue(bio, { timeout: 60000 });
			await expect(inline.locator('img')).toBeVisible();
			await press(button(page, 'Preview'));
			await expect(page.getByRole('heading', { name: 'River' })).toBeVisible();
			// Preview focuses Edit and resets the scroll position after mounting the page.
			await expect(button(page, 'Edit')).toBeFocused();
			await page.evaluate(() => window.scrollTo({ top: 180, behavior: 'instant' }));
			const publish = button(page, 'Publish');
			await expect(publish).toBeInViewport({ ratio: 1 });
			await press(publish);
			await expect(page.getByRole('dialog', { name: 'Sign in to continue' })).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(publish).toBeFocused();
			await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(180);
			await publish.press('Enter');
			await press(button(page, 'Close dialog'));
			await press(button(page, 'Edit'));
			await expect(field(inline, 'Description')).toHaveValue(bio);
		});
	});
}
