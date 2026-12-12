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
	await dialog.getByLabel('Link 1', { exact: true }).fill('github.com/example');
	await button('Add another link').click();
	await dialog.getByLabel('Link 2', { exact: true }).fill('example.org/music');
	await button('Change icon 2: Link').click();
	await button('Spotify').click();
	await button('Add icons').click();
	const dots = page.locator('[data-settings-button]');
	await dots.click();
	await expect(button('Save changes')).toBeVisible();
	const anchor = await dots.boundingBox();
	const panel = await dialog.boundingBox();
	const gap = Math.min(
		Math.abs(panel!.x - anchor!.x - anchor!.width),
		Math.abs(anchor!.x - panel!.x - panel!.width)
	);
	expect(gap).toBeLessThan(16);
	await dots.click();
	await expect(dialog).toHaveCount(0);
	await dots.click();
	await button('Move icon 2 up').click();
	await dialog.getByRole('radio', { name: 'bottom right' }).click();
	await button('Save changes').click();
	const icons = page.locator('[data-social-icons]');
	await expect(icons.locator('a').first()).toHaveAttribute('aria-label', 'Spotify');
	await expect(page.getByText('Saved in this browser')).toBeVisible();
	await page.reload();
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Spotify' })).toHaveAttribute(
		'href',
		'https://example.org/music'
	);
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
	await title.press('Enter');
	await add('Button');
	await dialog.getByLabel('URL').fill('example.org/hello');
	await dialog.getByLabel('Button text').fill('Say hello');
	await dialog.getByRole('button', { name: 'Add button' }).click();
	await add('Social icons');
	await dialog.getByLabel('Link 1', { exact: true }).fill('https://github.com/example');
	await dialog.getByRole('button', { name: 'Add another link' }).click();
	await dialog.getByLabel('Link 2', { exact: true }).fill('https://bsky.app/profile/example.org');
	await dialog.getByRole('radio', { name: 'Right' }).click();
	await dialog.getByRole('button', { name: 'Add icons' }).click();
	await expect(page.locator('[data-social-icons] a')).toHaveCount(2);
	await add('Contact card');
	await page.getByPlaceholder('First name').fill('River');
	await page.getByPlaceholder('Last name').fill('Stone');
	await page.keyboard.press('Escape');
	await expect(page.locator('[data-row] [data-node]')).toHaveCount(4);
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.getByRole('heading', { name: 'Get in touch' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Say hello' })).toHaveAttribute(
		'href',
		'https://example.org/hello'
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
