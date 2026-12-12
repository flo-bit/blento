import { test, expect } from '@playwright/test';

// Fresh contexts only. A guest should never hit an authenticated preview or write endpoint.
test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (request) => {
		if (request.method() === 'POST' && !request.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${request.url()}`);
	});
	await page.goto('/edit/try');
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60000
	});
});

test('guest draft survives reload and publishing asks only for sign-in', async ({ page }) => {
	await page.getByRole('button', { name: 'violet' }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('textbox', { name: 'Site name' }).fill('River');
	await page.getByRole('button', { name: 'Write text' }).click();
	const text = page.locator('[contenteditable=true]').first();
	await expect(text).toBeVisible();
	await text.fill('Notes from the coast');
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.getByRole('heading', { name: 'River' })).toBeVisible();
	await expect(page.getByText('Notes from the coast')).toBeVisible();
	await expect(page.locator('[data-free]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(page.getByRole('dialog').getByRole('textbox')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
	await page.reload();
	await expect(page.getByRole('textbox', { name: 'Site name' })).toHaveValue('River', {
		timeout: 60000
	});
	await expect(page.getByText('Notes from the coast')).toBeVisible();
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeEnabled();
});

test('an empty Bento page can switch to List before adding its first card', async ({ page }) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(page.getByRole('radio', { name: 'Grid' })).toBeChecked();
	await page.getByRole('radio', { name: 'List', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Add link', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Write text' })).toBeVisible();
	await expect(page.getByRole('radio', { name: 'Grid' })).toBeChecked();
});

test('List adds a real link, then switches card layout without renaming it', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Add link', exact: true }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('URL').fill('not a link');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await expect(dialog.getByRole('alert')).toBeVisible();
	await expect(page.locator('[data-node]')).toHaveCount(0);
	await dialog.getByLabel('URL').fill('example.org/work');
	await dialog.getByLabel('Title').fill('Portfolio');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Link');
	await page.getByRole('button', { name: 'Structure' }).click();
	await expect(page.getByRole('tab')).toHaveText(['Pages', 'Sections']);
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(page.getByText('Card layout')).toBeVisible();
	await page.getByRole('radio', { name: 'Grid' }).click();
	await expect(page.getByText('Card layout')).toBeVisible();
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.locator('a[href="https://example.org/work"]').first()).toBeVisible();
});

const picture = {
	name: 'pixel.png',
	mimeType: 'image/png',
	buffer: Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
		'base64'
	)
};
test('images from a grid shortcut and the card picker survive reload', async ({ page }) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	for (const name of ['Add image', 'Image']) {
		if (name === 'Image') {
			await page.getByRole('button', { name: 'Add', exact: true }).click();
			await page.getByRole('button', { name: 'Card', exact: true }).click();
		}
		const picker = page.waitForEvent('filechooser');
		const surface = name === 'Image' ? page.getByRole('dialog') : page;
		await surface.getByRole('button', { name, exact: true }).click();
		await (await picker).setFiles(picture);
		await expect(page.getByRole('button', { name: 'Saved in this browser' })).toBeVisible();
	}
	const images = page.locator('[data-node][aria-label="Image"]');
	await expect(images).toHaveCount(2);
	const placement = await images.evaluateAll((nodes) =>
		nodes.map((el) => el.getAttribute('style'))
	);
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await page.getByRole('radio', { name: 'List', exact: true }).click();
	await expect(page.locator('[data-row] [data-node] img')).toHaveCount(2);
	await page.getByRole('radio', { name: 'Grid', exact: true }).click();
	await page.getByRole('button', { name: 'Structure' }).click();
	await expect
		.poll(() => images.evaluateAll((nodes) => nodes.map((el) => el.getAttribute('style'))))
		.toEqual(placement);
	await expect(page.getByRole('button', { name: 'Saved in this browser' })).toBeVisible();
	await page.reload();
	await expect(images).toHaveCount(2, { timeout: 60000 });
	await expect
		.poll(() =>
			images
				.locator('img')
				.evaluateAll(
					(nodes) => nodes.filter((n) => (n as HTMLImageElement).naturalWidth === 1).length
				)
		)
		.toBe(2);
});

test('typing opens no panel, formatting is opt-in and the corner remove button is undoable', async ({
	page
}) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Write text', exact: true }).click();
	await page.locator('[contenteditable=true]').first().fill('On the canvas');
	const card = page.locator('[data-node][aria-label=Text]');
	await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
	const panel = page.getByRole('dialog');
	await expect(panel).toHaveCount(0);
	await card.locator('[data-settings-button]').click();
	await panel.getByRole('button', { name: 'Set text size 3' }).click();
	await panel.getByRole('radio', { name: 'Align right' }).click();
	await expect(panel.getByRole('button', { name: 'Set text size 3' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(card.getByText('On the canvas')).toHaveCSS('font-size', '24px');
	await expect(panel.getByRole('radio', { name: 'Accent' })).toBeVisible();
	await expect(panel.getByRole('textbox')).toHaveCount(0);
	await expect(panel.getByRole('button', { name: /Delete/i })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await card.getByText('On the canvas').click();
	await expect(card.locator('[contenteditable=true]')).toBeFocused();
	await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
	await expect(panel).toHaveCount(0);
	const remove = card.locator('[data-remove]');
	const bounds = await card.boundingBox();
	const handle = await remove.boundingBox();
	expect(handle!.x).toBeLessThan(bounds!.x);
	expect(handle!.y).toBeLessThan(bounds!.y);
	await remove.click();
	await expect(card).toHaveCount(0);
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(card).toContainText('On the canvas');
});

test('one Add button opens and closes every picker without reopening the menu', async ({
	page
}) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	const plus = page.locator('[data-plus]');
	const bounds = await plus.boundingBox();
	expect(bounds!.x + bounds!.width).toBeGreaterThan(page.viewportSize()!.width - 40);
	await plus.click();
	await expect(page.locator('[data-choice]')).toHaveText(['Page', 'Card']);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await expect(page.getByRole('tab')).toHaveText(['Pages', 'Sections']);
	await page.getByRole('button', { name: 'Structure' }).click();
	for (const kind of ['Card', 'Page', 'Sections']) {
		await plus.click();
		await page.getByRole('button', { name: kind, exact: true }).click();
		await expect(page.getByRole('dialog')).toBeVisible();
		await plus.click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.locator('[data-choice]')).toHaveCount(0);
		await expect(plus).toHaveAttribute('aria-expanded', 'false');
	}
	await expect(page.getByRole('button', { name: 'Appearance' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Guide' })).toHaveCount(0);
});

test('site picture is local, undoable and shown in preview after reload', async ({ page }) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	const picker = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Change site picture' }).click();
	await (await picker).setFiles(picture);
	const avatar = page.locator('[data-profile] img');
	await expect(avatar).toHaveAttribute('src', /^blob:/);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(avatar).toHaveCount(0);
	await page.getByRole('button', { name: 'Redo' }).click();
	await expect(avatar).toBeVisible();
	await expect(page.getByRole('button', { name: 'Saved in this browser' })).toBeVisible();
	await page.reload();
	await expect(avatar).toBeVisible({ timeout: 60000 });
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(avatar).toBeVisible();
	await expect(page.getByRole('button', { name: 'Change site picture' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByRole('button', { name: 'Site settings' }).click();
	await page.getByRole('button', { name: 'Remove site picture' }).click();
	await expect(avatar).toHaveCount(0);
});

test('social cards keep ordered links, custom icons and position, with settings beside the dots', async ({
	page
}) => {
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('button', { name: 'Add a card', exact: true }).click();
	const dialog = page.getByRole('dialog');
	const button = (name: string) => dialog.getByRole('button', { name, exact: true });
	await button('Social icons').click();
	await dialog.getByLabel('URL').fill('github.com/example');
	await button('Add link').click();
	const icons = page.locator('[data-social-icons]');
	const add = icons.getByRole('button', { name: 'Add another link' });
	const remove = icons.getByRole('button', { name: /Remove icon 1:/ });
	const links = icons.locator('[data-icon-index]');
	await page.mouse.move(10, 110);
	await expect(add).toBeHidden();
	await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
	await links.first().hover();
	await expect(remove).toBeVisible();
	await add.click();
	await dialog.getByLabel('URL').fill('example.org/song');
	await button('Add link').click();
	await expect(links).toHaveCount(2);
	await page.mouse.move(10, 110);
	await expect(add).toBeHidden();
	await links.last().click();
	await expect(dialog.getByLabel('URL')).toHaveValue('https://example.org/song');
	await dialog.getByLabel('URL').fill('example.org/music');
	await dialog.getByLabel('URL').press('Tab');
	const icon = await links.last().boundingBox();
	const popup = await dialog.boundingBox();
	expect(Math.abs(popup!.y - icon!.y - icon!.height)).toBeLessThan(16);
	const [chooser] = await Promise.all([
		page.waitForEvent('filechooser'),
		button('Upload image').click()
	]);
	await chooser.setFiles(picture);
	await expect(links.last().locator('img')).toBeVisible();
	await button('Restore automatic icon').click();
	await expect(icons.locator('img')).toHaveCount(0);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(icons.locator('img')).toBeVisible();
	await links.last().click();
	await button('Move icon left').click();
	await expect(links.first().locator('img')).toBeVisible();
	await page.keyboard.press('Escape');
	await links.first().hover();
	await remove.click();
	await expect(links).toHaveCount(1);
	await expect(icons.locator('img')).toHaveCount(0);
	await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
	await expect(links.first().locator('img')).toBeVisible();
	const dots = page.locator('[data-settings-button]');
	await dots.click();
	await expect(dialog.getByRole('radio', { name: 'Accent' })).toBeVisible();
	await expect(dialog.getByLabel('URL')).toHaveCount(0);
	await expect(button('Delete')).toHaveCount(0);
	const anchor = await dots.boundingBox();
	const panel = await dialog.boundingBox();
	const gap = Math.min(
		Math.abs(panel!.x - anchor!.x - anchor!.width),
		Math.abs(anchor!.x - panel!.x - panel!.width)
	);
	expect(gap).toBeLessThan(16);
	await dialog.getByRole('radio', { name: 'Align right' }).click();
	await dialog.getByRole('radio', { name: 'Align bottom' }).click();
	await dots.click();
	await expect(dialog).toHaveCount(0);
	await expect(page.getByText('Saved in this browser')).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(icons.locator('button')).toHaveCount(0);
	const uploaded = icons.locator('a').first();
	await expect(uploaded).toHaveAttribute('href', 'https://example.org/music');
	await expect
		.poll(() => uploaded.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth))
		.toBeGreaterThan(0);
	const bounds = await icons.boundingBox();
	const last = await icons.locator('a').last().boundingBox();
	expect(last!.x + last!.width).toBeGreaterThan(bounds!.x + bounds!.width - 25);
	expect(last!.y + last!.height).toBeGreaterThan(bounds!.y + bounds!.height - 25);
});

test('List keeps headings, buttons, social links and contact downloads in preview', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	const dialog = page.getByRole('dialog');
	const add = async (name: string) => {
		await page.getByRole('button', { name: 'Add a card', exact: true }).click();
		await dialog.getByRole('button', { name, exact: true }).click();
	};
	await add('Heading');
	const title = page.getByRole('textbox', { name: 'Heading' });
	await title.fill('Get in touch');
	await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
	await title.press('Enter');
	await page.locator('[data-settings-button]').click();
	await dialog.getByRole('button', { name: 'Set text size 3' }).click();
	await dialog.getByRole('radio', { name: 'Align center' }).click();
	await page.keyboard.press('Escape');
	await add('Button');
	await dialog.getByLabel('URL').fill('example.org/hello');
	await dialog.getByLabel('Button text').fill('Say hello');
	await dialog.getByRole('button', { name: 'Add button' }).click();
	await page.locator('[data-inline-tools]').getByLabel('Button text').fill('Write to me');
	const url = page.locator('[data-inline-tools]').getByLabel('URL');
	await url.fill('example.org/write');
	await url.press('Enter');
	await add('Social icons');
	await dialog.getByLabel('URL').fill('https://github.com/example');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const icons = page.locator('[data-social-icons]');
	await icons.hover();
	await icons.getByRole('button', { name: 'Add another link' }).click();
	await dialog.getByLabel('URL').fill('https://bsky.app/profile/example.org');
	await dialog.getByRole('button', { name: 'Add link', exact: true }).click();
	await expect(icons.locator('[data-icon-index]')).toHaveCount(2);
	await page.locator('[data-settings-button]').click();
	await dialog.getByRole('radio', { name: 'Align right' }).click();
	await page.keyboard.press('Escape');
	await add('Contact card');
	await page.getByPlaceholder('First name').fill('River');
	await page.getByPlaceholder('Last name').fill('Stone');
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-row] [data-node]')).toHaveCount(4);
	await page.getByRole('button', { name: 'Preview' }).click();
	const heading = page.getByRole('heading', { name: 'Get in touch' });
	await expect(heading).toHaveCSS('text-align', 'center');
	await expect(heading).toHaveCSS('font-size', '36px');
	await expect(page.getByRole('link', { name: 'Write to me' })).toHaveAttribute(
		'href',
		'https://example.org/write'
	);
	await expect(page.locator('a[href="https://github.com/example"]')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Bluesky' })).toHaveAttribute(
		'href',
		'https://bsky.app/profile/example.org'
	);
	const group = page.locator('[data-social-icons]');
	const last = await group.locator('a').last().boundingBox();
	const bounds = await group.boundingBox();
	expect(last!.x + last!.width).toBeCloseTo(bounds!.x + bounds!.width, 0);
	await expect(page.locator('a[download="contact.vcf"]')).toContainText('River Stone');
});

test('List text stays editable and timers fit a row in editor and preview', async ({ page }) => {
	await page.getByRole('button', { name: /^Links/ }).click();
	await page.getByRole('button', { name: 'Start editing' }).click();
	const add = async (name: string) => {
		await page.getByRole('button', { name: 'Add a card', exact: true }).click();
		await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
	};
	await add('Text');
	const text = page.locator('[contenteditable=true]').first();
	await expect(text).toBeFocused();
	await text.fill('Making something new');
	await text.press('Escape');
	await page.getByText('Making something new').click();
	await text.fill('Edited twice');
	await text.press('Escape');
	await add('Clock');
	await add('Countdown');
	const date = page.locator('input[type=datetime-local]');
	await date.fill('2032-05-01T12:00');
	await date.press('Tab');
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-row] [data-node]')).toHaveCount(3);
	for (const width of [1280, 375]) {
		await page.setViewportSize({ width, height: 800 });
		const sizes = await page
			.locator('[data-row] [data-node]')
			.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().height));
		expect(sizes.every((h) => h >= 44 && h < 150)).toBe(true);
		await page.getByRole('button', { name: 'Preview' }).click();
		await expect(page.getByText('Edited twice')).toBeVisible();
		await expect(page.getByText(/d \d\d:\d\d:\d\d/)).toBeVisible();
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width
		);
		await page.getByRole('button', { name: 'Edit', exact: true }).click();
	}
});

test.describe('small screen', () => {
	test.use({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true });
	test('touch social controls add, edit and remove individual links without hover', async ({
		page
	}) => {
		await page.getByRole('button', { name: /^Links/ }).tap();
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: 'Social icons' }).tap();
		const add = async (url: string) => {
			await dialog.getByLabel('URL').fill(url);
			await dialog.getByRole('button', { name: 'Add link' }).tap();
		};
		await add('github.com/example');
		const icons = page.locator('[data-social-icons]');
		await icons.getByRole('button', { name: 'Add another link' }).tap();
		await add('example.org/one');
		await icons.locator('[data-icon-index]').last().tap();
		await dialog.getByLabel('URL').fill('example.org/two');
		await dialog.getByLabel('URL').press('Enter');
		await icons.getByRole('button', { name: /Remove icon 1:/ }).tap();
		await page.getByRole('button', { name: 'Preview' }).tap();
		await expect(icons.locator('a')).toHaveCount(1);
		await expect(icons.locator('a')).toHaveAttribute('href', 'https://example.org/two');
	});
	test('one tap edits existing text without a toolbar below the card', async ({ page }) => {
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await page.getByRole('button', { name: 'Write text' }).tap();
		const field = page.locator('[data-node] [contenteditable=true]');
		await field.fill('Tap to edit');
		await field.press('Escape');
		await page.keyboard.press('Escape');
		await page.getByText('Tap to edit').tap();
		await expect(field).toBeFocused();
		await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await page.locator('[data-settings-button]').tap();
		await expect(page.getByRole('dialog').getByRole('button', { name: 'Wide' })).toBeVisible();
	});
	test('size and remove stay with the selected card without covering Add', async ({ page }) => {
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).tap();
		const wide = page
			.getByRole('toolbar', { name: 'Card size' })
			.getByRole('button', { name: 'Wide' });
		await wide.tap();
		await expect(wide).toHaveAttribute('aria-pressed', 'true');
		await page.locator('[data-settings-button]').tap();
		await expect(page.getByRole('dialog').getByRole('radio', { name: 'Accent' })).toBeVisible();
		await page.keyboard.press('Escape');
		await page.locator('[data-remove]').tap();
		await expect(page.locator('[data-node]')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
	});
	test('Posts starter lets you change the feed on the page', async ({ page }) => {
		await page.getByRole('button', { name: /^Posts/ }).tap();
		await page.getByRole('button', { name: 'Start editing' }).tap();
		const feed = page.getByRole('button', { name: /Edit feed/ });
		await feed.tap();
		await page.getByRole('dialog').getByLabel('Shows').selectOption('events');
		await page.keyboard.press('Escape');
		await expect(feed).toContainText('Events');
	});
	test('links, guide and advanced mode', async ({ page }) => {
		await page.getByRole('button', { name: /^Links/ }).tap();
		await page.getByRole('button', { name: 'Start editing' }).tap();
		await expect(page.getByText('Add a link', { exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Structure' }).tap();
		await page.getByRole('button', { name: 'Quick guide', exact: true }).tap();
		await page.getByRole('button', { name: /Organize your page/ }).tap();
		await page.getByRole('radio', { name: 'Advanced' }).tap();
		await expect(page.getByRole('button', { name: 'Add section' })).toBeVisible();
		await page.getByRole('button', { name: 'Add section' }).tap();
		await page.getByRole('button', { name: 'Text', exact: true }).tap();
		await expect(page.locator('[data-section]')).toHaveCount(2);
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			375
		);
	});
});
