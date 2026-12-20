import { start } from './fixtures/start.ts';
import { test, expect } from '@playwright/test';

// Fresh contexts only. A guest should never hit an authenticated preview or write endpoint.
test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET') {
			await route.abort();
			if (url.pathname !== '/api/csp-report') throw new Error(`Unexpected request: ${url}`);
			return;
		}
		return url.origin === origin ? route.continue() : route.abort();
	});
	await page.goto('/edit/try');
	await expect(page.locator('#switcher-layout[data-ready]')).toBeVisible({
		timeout: 60000
	});
});

test('the design brush opens themes and customize and regains focus on Escape', async ({
	page
}) => {
	await start(page);
	const brush = page.getByRole('button', { name: 'Design', exact: true });
	await brush.click();
	const panel = page.getByRole('dialog', { name: 'Design' });
	// The homepage's Themes with Customize, without Templates or Cancel; the arrow is Done.
	await expect(panel.getByRole('button', { name: /^Themes/ })).toBeVisible();
	await expect(panel.getByRole('button', { name: /^Templates/ })).toHaveCount(0);
	await expect(panel.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
	await panel.getByRole('button', { name: /^Customize/ }).click();
	await expect(panel.locator('#switcher-colors')).toBeVisible();
	await expect(panel.getByRole('combobox', { name: 'Headings' })).toBeVisible();
	await expect(panel.getByRole('button', { name: 'Done' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(brush).toBeFocused();
	await expect(panel).toHaveCount(0);
});

test('guest draft survives reload and publishing asks only for sign-in', async ({ page }) => {
	await start(page, 'Grid');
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

async function advancedLayout(page: import('@playwright/test').Page) {
	await expect(page.getByText('Card layout')).toHaveCount(0);
	await expect(page.getByRole('group', { name: 'Layout', exact: true })).toHaveCount(0);
	await expect(page.getByText('Endless board')).toHaveCount(0);
	await page.getByRole('radio', { name: 'Advanced' }).click();
	const section = page.locator('[data-order-row] button[aria-expanded=false]');
	if (await section.count()) await section.click();
	await expect(page.getByRole('group', { name: 'Layout', exact: true })).toBeVisible();
	await expect(page.getByText('Endless board')).toHaveCount(0);
}

test('an empty Bento page can switch to List before adding its first card', async ({ page }) => {
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await advancedLayout(page);
	await expect(page.getByRole('radio', { name: 'Grid' })).toBeChecked();
	await page.getByRole('radio', { name: 'List', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Add link', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Write text' })).toBeVisible();
	await expect(page.getByRole('radio', { name: 'Grid' })).toBeChecked();
});

test('List link colors change individually, undo and survive Preview and reload', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await start(page, 'List');
	const dialog = page.getByRole('dialog');
	for (const name of ['Music', 'Art']) {
		await page.getByRole('button', { name: 'Add link', exact: true }).click();
		await dialog.getByLabel('URL').fill(`example.org/${name}`);
		await dialog.getByLabel('Title').fill(name);
		await dialog.getByRole('button', { name: 'Add link' }).click();
	}
	await page.locator('[data-settings-button]').click();
	const row = page.locator('[data-node]').last();
	const surface = page.locator('.list-surface');
	await dialog.getByRole('radio', { name: 'None', exact: true }).click();
	await expect(surface).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await dialog.getByRole('radio', { name: 'Accent' }).click();
	const background = () => surface.evaluate((el) => getComputedStyle(el).backgroundColor);
	const accent = await background();
	const custom = dialog.getByRole('radio', { name: 'Custom' });
	const palette = dialog.getByRole('radiogroup', { name: 'Card colour' });
	await custom.click();
	await expect(palette.getByRole('radio')).toHaveCount(17);
	await expect(surface).toHaveCSS('background-color', accent);
	await dialog.locator('label[title=blue]').click();
	await expect(palette.getByRole('radio', { name: 'blue' })).toBeChecked();
	await custom.click();
	await expect(palette).toHaveCount(0);
	await custom.click();
	await expect(palette.getByRole('radio', { name: 'blue' })).toBeChecked();
	await page.keyboard.press('Escape');
	await expect(surface).toHaveClass(/\bblue\b/);
	const blue = await background();
	expect(blue).not.toEqual(accent);
	await expect(row.locator('.row-card')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(surface).toHaveCSS('background-color', accent);
	await page.getByRole('button', { name: 'Redo', exact: true }).click();
	await expect(surface).toHaveCSS('background-color', blue);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(surface).toHaveCSS('background-color', blue);
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(surface).toHaveCSS('background-color', blue);
	await expect(surface.getByRole('link', { name: 'Art' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Music' })).toBeVisible();
});

test('List adds a real link, then switches card layout without renaming it', async ({ page }) => {
	await start(page, 'List');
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
	await advancedLayout(page);
	await page
		.getByRole('group', { name: 'Layout', exact: true })
		.getByRole('radio', { name: 'Grid' })
		.click();
	await expect(page.getByRole('radio', { name: 'Grid' })).toBeChecked();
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
test('Grid uses half as many guides, and a link edits in place without losing its uploaded icon', async ({
	page
}) => {
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Add a card' }).click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Link', exact: true }).click();
	await dialog.getByLabel('URL').fill('example.com');
	await dialog.getByLabel('Title').fill('Original');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const card = page.locator('[data-node]');
	await card.hover();
	const slots = page.locator('[data-free]');
	await expect(slots).toHaveCount(7);
	const width = (await card.boundingBox())!.width;
	expect((await slots.first().boundingBox())!.width).toBeCloseTo(width);
	await page.getByRole('radio', { name: 'Phone' }).click();
	await expect(slots).toHaveCount(3);
	await page.getByRole('radio', { name: 'Desktop' }).click();
	await expect.poll(async () => (await card.boundingBox())?.width).toBe(width);
	await page.getByText('Original').click();
	await expect(dialog).toHaveCount(0);
	const title = card.getByRole('textbox', { name: 'Title' });
	await title.fill('Discard me');
	await expect(page.locator('[data-guest-draft="editing"]')).toBeVisible();
	await title.press('Escape');
	await expect(card.getByText('Original')).toBeVisible();
	await card.getByText('Original').click();
	await title.fill('Studio');
	await title.press('ControlOrMeta+s');
	await expect(card.getByText('Studio')).toBeVisible();
	const [file] = await Promise.all([
		page.waitForEvent('filechooser'),
		card.getByRole('button', { name: 'Change link icon' }).click()
	]);
	await file.setFiles(picture);
	await expect(card.locator('img')).toBeVisible();
	await card.getByRole('button', { name: 'Change URL' }).click();
	const url = dialog.getByLabel('URL');
	await url.fill('invalid address');
	await url.press('Enter');
	await expect(dialog.getByRole('alert')).toBeVisible();
	await url.fill('example.org/work');
	await url.press('Enter');
	await expect(card.getByText('example.org')).toBeVisible();
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
	await page.reload();
	await expect(card.getByText('Studio')).toBeVisible();
	await expect(card.locator('img')).toBeVisible();
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.locator('a[href="https://example.org/work"]')).toBeVisible();
});

for (const background of [true, false])
	test(`Grid link ${background ? 'backgrounds' : 'inset previews'} use the same framing in preview`, async ({
		page
	}) => {
		await start(page, 'Grid');
		await page.getByRole('button', { name: 'Add a card' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: 'Link', exact: true }).click();
		await dialog.getByLabel('URL').fill('example.com');
		await dialog.getByLabel('Title').fill('Photos');
		await dialog.getByRole('button', { name: 'Add link' }).click();
		await page.locator('[data-node] [data-settings-button]').click();
		const [chooser] = await Promise.all([
			page.waitForEvent('filechooser'),
			dialog.getByRole('button', { name: 'Add preview image' }).click()
		]);
		await chooser.setFiles(picture);
		if (background) await dialog.getByText('Fill the card with the preview image').click();
		await page.keyboard.press('Escape');
		if (!background) {
			const card = page.locator('[data-node][aria-label=Link]');
			for (let i = 0; i < 4; i++) await card.press('Shift+ArrowDown');
		}
		const image = page.locator('.card img.object-cover').last();
		await expect(image).toHaveJSProperty('naturalWidth', 1);
		await page.getByRole('button', { name: 'Crop image' }).click();
		await expect(dialog).toHaveCount(background ? 0 : 1);
		await page.getByRole('slider', { name: 'Zoom' }).fill('175');
		await page.getByRole('button', { name: 'Reposition image' }).press('ArrowDown');
		const surface = background ? image : dialog.locator('img');
		await expect(surface).not.toHaveCSS('object-position', '50% 50%');
		const position = await surface.evaluate((el) => getComputedStyle(el).objectPosition);
		await page.getByRole('button', { name: 'Done', exact: true }).click();
		await expect(image).toHaveCSS('object-position', position);
		await expect(image).toHaveCSS('transform', 'matrix(1.75, 0, 0, 1.75, 0, 0)');
		await page.getByRole('button', { name: 'Preview', exact: true }).click();
		await expect(image).toHaveCSS('transform', 'matrix(1.75, 0, 0, 1.75, 0, 0)');
		await expect(image).toHaveCSS('object-position', position);
		await expect(page.locator('.link-title')).toHaveText('Photos');
	});

test('List images start at natural size and keep their crop through Grid, undo and reload', async ({
	page
}) => {
	await start(page, 'List');
	await page.locator('[data-plus]').click();
	const panel = page.getByRole('dialog');
	const [chooser] = await Promise.all([
		page.waitForEvent('filechooser'),
		panel.getByRole('button', { name: 'Image', exact: true }).click()
	]);
	await chooser.setFiles({
		name: 'wide.svg',
		mimeType: 'image/svg+xml',
		buffer: Buffer.from(
			'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="400" height="400" fill="blue"/></svg>'
		)
	});
	const card = page.locator('[data-node][aria-label=Image]');
	const image = card.locator('img');
	const ratio = () => image.evaluate((el) => el.clientWidth / el.clientHeight);
	await expect.poll(ratio).toBeCloseTo(2, 1);
	await card.locator('[data-settings-button]').click();
	for (const [name, aspect] of [
		['Landscape', 16 / 9],
		['Portrait', 4 / 5],
		['Banner', 3],
		['Original', 2],
		['Square', 1]
	] as const) {
		await panel.getByRole('radio', { name }).click();
		await expect.poll(ratio).toBeCloseTo(aspect, 1);
	}
	await panel.getByRole('button', { name: 'Crop', exact: true }).click();
	await page.getByRole('slider', { name: 'Zoom' }).fill('200');
	const viewport = page.getByRole('button', { name: 'Reposition image' });
	const box = (await viewport.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + 10, box.y + 10, { steps: 8 });
	await page.mouse.up();
	await expect(image).not.toHaveCSS('object-position', '50% 50%');
	const position = await image.evaluate((el) => getComputedStyle(el).objectPosition);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(image).toHaveCSS('object-position', '50% 50%');
	await expect(image).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await page.getByRole('button', { name: 'Redo', exact: true }).click();
	await page.getByRole('button', { name: 'Edit list' }).click();
	await page
		.getByRole('group', { name: 'Layout', exact: true })
		.getByRole('radio', { name: 'Grid', exact: true })
		.click();
	await expect(image).toHaveCSS('object-position', position);
	await page.getByRole('radio', { name: 'List', exact: true }).click();
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect.poll(ratio).toBeCloseTo(1);
	await expect(image).toHaveCSS('object-position', position);
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.locator('.card img.atmo-framed-image')).toHaveCSS('object-position', position);
});

test('Drawing requires ink and keeps the finished SVG through undo, reload and Preview', async ({
	page
}) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await start(page, 'Grid');
	const drawing = page.locator('[data-node][aria-label=Drawing]');
	const add = button('Add drawing');
	const canvas = page.getByRole('img', { name: 'Drawing canvas' });
	for (const cancel of [true, false]) {
		await button('Add content').click();
		await button('Drawing').click();
		await expect(add).toBeDisabled();
		await canvas.click();
		await expect(add).toBeEnabled();
		await button('Clear drawing').click();
		await expect(add).toBeDisabled();
		await canvas.click();
		if (cancel) {
			await button('Cancel').click();
			await expect(drawing).toHaveCount(0);
		} else await add.click();
	}
	await expect(drawing).toBeVisible();
	await button('Undo').click();
	await expect(drawing).toHaveCount(0);
	await button('Redo').click();
	const svg = drawing.locator('img[src^="data:image/svg+xml"]');
	await expect(svg).toBeVisible();
	const original = (await svg.getAttribute('src'))!;
	const replace = drawing.getByRole('button', { name: /^(Edit|Replace) drawing$/ });
	for (const cancel of [true, false]) {
		await drawing.hover();
		await replace.click();
		await expect(button('Done')).toBeDisabled();
		await expect(button('Unlock card')).toHaveCount(0);
		await canvas.click({ position: { x: 45, y: 80 } });
		if (cancel) {
			await button('Cancel').click();
			await expect(svg).toHaveAttribute('src', original);
		} else await button('Done').click();
	}
	await expect(svg).not.toHaveAttribute('src', original);
	const replacement = (await svg.getAttribute('src'))!;
	await button('Undo').click();
	await expect(svg).toHaveAttribute('src', original);
	await button('Redo').click();
	await expect(svg).toHaveAttribute('src', replacement);
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await expect(svg).toHaveAttribute('src', replacement);
	await button('Preview').click();
	const image = page.locator('[data-preview] img[src^="data:image/svg+xml"]');
	await expect(image).toHaveAttribute('src', replacement);
	await expect(image).toBeVisible();
	expect(decodeURIComponent((await image.getAttribute('src'))!)).toContain('<path d=');
});

test('images from a grid shortcut and the card picker survive reload', async ({ page }) => {
	await start(page, 'Grid');
	for (const name of ['Add image', 'Image']) {
		if (name === 'Image') await page.locator('[data-plus]').click();
		const picker = page.waitForEvent('filechooser');
		const surface = name === 'Image' ? page.getByRole('dialog') : page;
		await surface.getByRole('button', { name, exact: true }).click();
		await (await picker).setFiles(picture);
		await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
	}
	const images = page.locator('[data-node][aria-label="Image"]');
	await expect(images).toHaveCount(2);
	const image = images.first();
	const edit = image.getByRole('button', { name: 'Edit image' });
	await edit.click();
	const [file] = await Promise.all([
		page.waitForEvent('filechooser'),
		page.getByRole('button', { name: 'Replace', exact: true }).click()
	]);
	await file.setFiles(picture);
	await expect(page.locator('[data-inline-tools]')).toHaveCount(0);
	await edit.click();
	const panel = page.getByRole('dialog');
	await expect(panel.getByRole('group', { name: 'Aspect ratio' })).toHaveCount(0);
	await panel.getByRole('button', { name: 'Crop', exact: true }).click();
	await page.getByRole('slider', { name: 'Zoom' }).fill('250');
	await page.getByRole('button', { name: 'Reposition image' }).press('ArrowRight');
	await expect(image.locator('img')).not.toHaveCSS('object-position', '50% 50%');
	await page.getByRole('button', { name: 'Reset', exact: true }).click();
	await expect(image.locator('img')).toHaveCSS('transform', 'none');
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	await edit.click();
	await expect(panel.getByLabel('Alt text')).toHaveCount(1);
	await panel.getByLabel('Alt text').fill('A beautiful day');
	await page.keyboard.press('Escape');
	await expect(image.locator('img')).toHaveAttribute('alt', 'A beautiful day');
	const placement = await images.evaluateAll((nodes) =>
		nodes.map((el) => el.getAttribute('style'))
	);
	await page.getByRole('button', { name: 'Edit grid' }).click();
	await page.getByRole('radio', { name: 'List', exact: true }).click();
	await expect(page.locator('[data-row] [data-node] img')).toHaveCount(2);
	await page
		.getByRole('group', { name: 'Layout', exact: true })
		.getByRole('radio', { name: 'Grid', exact: true })
		.click();
	await page.keyboard.press('Escape');
	await expect
		.poll(() => images.evaluateAll((nodes) => nodes.map((el) => el.getAttribute('style'))))
		.toEqual(placement);
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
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
	await start(page, 'Grid');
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

test('a live RSS card has an explicit source action and display settings', async ({ page }) => {
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Add a card' }).click();
	await page.getByLabel('Search, or paste a link').fill('RSS feed');
	await page.getByRole('option').first().click();
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('RSS feed URL').fill('https://example.org/feed.xml');
	await dialog.getByRole('button', { name: /^Recent items/ }).click();
	await expect(dialog).toHaveCount(0);
	const card = page.locator('[data-node]');
	await card.hover();
	const source = card.getByRole('button', { name: /Edit feed/ });
	await source.click();
	const address = dialog.getByRole('textbox');
	await expect(address).toHaveValue('https://example.org/feed.xml');
	await address.fill('https://example.com/feed.xml');
	await address.press('Enter');
	await expect(dialog).toHaveCount(0);
	await card.locator('[data-settings-button]').click();
	await expect(dialog.getByRole('button', { name: 'Edit feed' })).toBeVisible();
	await page.keyboard.press('Escape');
	await source.click();
	await expect(address).toHaveValue('https://example.com/feed.xml');
});

test('one Add button opens and closes every picker without reopening the menu', async ({
	page
}) => {
	await start(page, 'Grid');
	const plus = page.locator('[data-plus]');
	const bounds = await plus.boundingBox();
	expect(bounds!.x + bounds!.width).toBeGreaterThan(page.viewportSize()!.width - 40);
	await plus.click();
	await expect(page.locator('[data-choice]')).toHaveText(['Page', 'Sticker', 'Card']);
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

test('the visual section browser finds layouts and Quote stays editable after reload', async ({
	page
}) => {
	await start(page, 'Grid');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await button('Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button('Structure').click();
	await button('Add').click();
	await button('Sections').click();
	const panel = page.getByRole('dialog');
	const search = panel.getByRole('searchbox', { name: 'Search sections' });
	await search.fill('testimonial');
	await expect(panel.locator('[data-tile]')).toHaveAccessibleName('Quote');
	await search.press('Enter');
	const quote = page.getByRole('textbox', { name: 'Quote', exact: true });
	await quote.fill('A room of one’s own');
	await page.getByRole('textbox', { name: 'Attribution' }).fill('Virginia Woolf');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(quote).toHaveValue('A room of one’s own');
	await button('Preview').click();
	await expect(page.locator('blockquote')).toHaveText('A room of one’s own');
	await expect(page.locator('figcaption')).toHaveText('Virginia Woolf');
});

test('menu membership is only offered once there is another page', async ({ page }) => {
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Structure' }).click();
	const home = page.getByRole('button', { name: 'Home settings' });
	const membership = page.getByRole('checkbox', { name: 'In the menu' });
	await home.click();
	await expect(membership).toHaveCount(0);
	await page.getByRole('button', { name: 'Add page', exact: true }).click();
	await page.getByLabel('Page title').fill('Studio');
	await page.getByLabel('Page title').press('Enter');
	const settings = page.getByRole('button', { name: 'Studio settings' });
	await expect(settings).toBeVisible();
	if ((await settings.getAttribute('aria-expanded')) !== 'true') await settings.click();
	await expect(page.getByRole('textbox', { name: 'Address' })).toHaveValue('/studio');
	await expect(membership).toBeChecked();
	await membership.uncheck();
	await expect(membership).not.toBeChecked();
	await membership.check();
	await page.getByRole('button', { name: 'Delete page' }).click();
	await home.click();
	await expect(page.getByRole('textbox', { name: 'Title' })).toBeVisible();
	await expect(membership).toHaveCount(0);
});

test('page settings stay inset in the row, including with a long page title', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Structure' }).click();
	const home = page.getByRole('button', { name: 'Home settings' });
	await home.click();
	await expect(page.getByRole('textbox', { name: 'Title' })).toHaveAttribute('placeholder', 'Home');
	const toggle = page.locator('[data-row] button[aria-expanded=true]:visible');
	for (const title of ['', 'A much longer title than will fit in this sidebar']) {
		if (title) await page.getByRole('textbox', { name: 'Title' }).fill(title);
		await toggle.hover();
		const inset = await toggle.evaluate((button) => {
			const row = button.parentElement!.getBoundingClientRect();
			const rect = button.getBoundingClientRect();
			return [rect.top - row.top, row.right - rect.right, row.bottom - rect.bottom];
		});
		expect(inset[0]).toBeGreaterThan(0);
		expect(inset).toEqual([inset[0], inset[0], inset[0]]);
	}
	await toggle.click();
	await expect(page.getByRole('textbox', { name: 'Title' })).toHaveCount(0);
});

test('Compact stacks the name and bio without a picture and can restore it locally', async ({
	page
}) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await start(page, 'Grid');
	const picker = page.waitForEvent('filechooser');
	await button('Add site picture').click();
	await (await picker).setFiles(picture);
	const avatar = page.locator('[data-profile] img');
	await expect(avatar).toHaveAttribute('src', /^blob:/);
	await page.getByRole('textbox', { name: 'Site name' }).fill('Lucent Press');
	await page.getByRole('textbox', { name: 'Description' }).fill('Notes on photography.');
	await page.locator('[data-profile]').hover();
	await button('Edit profile').click();
	await page.getByRole('radio', { name: 'Compact', exact: true }).click();
	await page.locator('[data-profile]').hover();
	await button('Edit profile').click();
	await page.getByRole('checkbox', { name: 'Show picture' }).uncheck();
	await page.keyboard.press('Escape');
	await expect(button('Show site picture')).toBeVisible();
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
	await page.reload();
	await button('Preview').click();
	const compact = page.locator('[data-profile-layout="bar"]');
	await expect(avatar).toHaveCount(0);
	for (const width of [1360, 390]) {
		await page.setViewportSize({ width, height: 800 });
		const name = compact.locator('.profile-name');
		const bio = compact.locator('.profile-description');
		await expect(bio).toHaveText('Notes on photography.');
		const title = (await name.boundingBox())!;
		const text = (await bio.boundingBox())!;
		expect(text.x).toBeCloseTo(title.x, 0);
		expect(text.y).toBeGreaterThanOrEqual(title.y + title.height);
	}
	await button('Edit').click();
	await button('Show site picture').click();
	await expect(avatar).toHaveAttribute('src', /^blob:/);
});

test('site picture is local, undoable and shown in preview after reload', async ({ page }) => {
	await start(page, 'Grid');
	const picker = page.waitForEvent('filechooser');
	await page.getByRole('button', { name: 'Add site picture' }).click();
	await (await picker).setFiles(picture);
	const avatar = page.locator('[data-profile] img');
	await expect(avatar).toHaveAttribute('src', /^blob:/);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(avatar).toHaveCount(0);
	await page.getByRole('button', { name: 'Redo' }).click();
	await expect(avatar).toBeVisible();
	await page.locator('[data-profile]').getByRole('button', { name: 'Edit image' }).click();
	await page.getByRole('button', { name: 'Crop image' }).click();
	await page.getByRole('slider', { name: 'Zoom' }).fill('200');
	await page.getByRole('button', { name: 'Reposition image' }).press('ArrowRight');
	await page.getByRole('button', { name: 'Done', exact: true }).click();
	await expect(avatar).not.toHaveCSS('object-position', '50% 50%');
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
	await page.reload();
	await expect(avatar).toBeVisible({ timeout: 60000 });
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(avatar).toBeVisible();
	await expect(avatar).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await expect(page.locator('[data-profile] button')).toHaveCount(0);
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await page.getByRole('button', { name: 'Site settings' }).click();
	await page.getByRole('button', { name: 'Remove site picture' }).click();
	await expect(avatar).toHaveCount(0);
});

for (const layout of ['List', 'Grid'] as const) {
	test(`${layout} only offers compatible social icon switches`, async ({ page }) => {
		await start(page, layout);
		const button = (name: string) => page.getByRole('button', { name, exact: true });
		await button('Add content').click();
		await button('Social icons').click();
		if (layout === 'Grid') await button('Row of icons').click();
		const dialog = page.getByRole('dialog');
		const url = dialog.getByLabel('URL');
		await url.fill('instagram.com/example');
		await expect(dialog.getByText('Instagram', { exact: true })).toBeVisible();
		if (layout === 'List') {
			await expect(button('Use big icon')).toHaveCount(0);
		} else {
			await button('Use big icon').click();
			await expect(dialog).toHaveAccessibleName('Add a big social icon');
			await button('Use Social icons').click();
			await expect(url).toHaveValue('instagram.com/example');
		}
		await dialog.getByRole('button', { name: 'Add link', exact: true }).click();
		await expect(page.locator('[data-social-icons] [data-icon-index]')).toHaveCount(1);
	});
}

test('big social icon stays a single tile beside a one-link social list', async ({ page }) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const dialog = page.getByRole('dialog');
	await start(page, 'Grid');
	await button('Add a card').click();
	await button('Social icons').click();
	await button('One large icon').click();
	await dialog.getByLabel('URL').fill('github.com/example');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const tile = page.locator('[data-node][aria-label="Big social icon"]');
	await expect(tile.locator('svg title').filter({ hasText: 'GitHub' })).toHaveCount(1);
	await expect(tile.locator('[data-social-icons]')).toHaveCount(0);
	await tile.hover();
	await tile.getByRole('button', { name: 'Change source' }).click();
	const profile = dialog.getByRole('textbox');
	await profile.fill('https://www.instagram.com/example');
	await profile.press('Enter');
	await expect(tile.locator('svg title').filter({ hasText: 'Instagram' })).toHaveCount(1);
	await page.keyboard.press('Escape');
	await tile.focus();
	const before = (await tile.boundingBox())!.width;
	await tile.press('Shift+ArrowRight');
	await expect.poll(async () => (await tile.boundingBox())!.width).toBeGreaterThan(before);
	await page.keyboard.press('ControlOrMeta+z');
	await expect.poll(async () => (await tile.boundingBox())!.width).toBe(before);
	await button('Add').click();
	await button('Card').click();
	await button('Social icons').click();
	await button('Row of icons').click();
	await dialog.getByLabel('URL').fill('github.com/example');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	const icons = page.locator('[data-social-icons]');
	await expect(icons.locator('[data-icon-index]')).toHaveCount(1);
	const iconSize = () => icons.locator('.target').evaluate((el) => el.clientWidth);
	await expect.poll(iconSize).toBeGreaterThan(44);
	const size = await iconSize();
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
	await page.reload();
	await expect(tile).toBeVisible();
	await button('Preview').click();
	await expect(
		page.locator('[data-preview] a[href="https://www.instagram.com/example"]')
	).toHaveCount(1);
	await expect(icons.locator('a')).toHaveCount(1);
	await expect.poll(iconSize).toBe(size);
});

test('social cards keep ordered links, custom icons and position, with settings beside the dots', async ({
	page
}) => {
	await start(page, 'Grid');
	await page.locator('[data-plus]').click();
	const dialog = page.getByRole('dialog');
	const button = (name: string) => dialog.getByRole('button', { name, exact: true });
	await button('Social icons').click();
	await button('Row of icons').click();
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
	await expect(icons.getByText('Edit links')).toBeVisible();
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
	await links.last().dragTo(links.first());
	await expect(links.first().locator('img')).toBeVisible();
	await expect(dialog).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(links.last().locator('img')).toBeVisible();
	await links.last().press('ArrowLeft');
	await expect(links.first()).toBeFocused();
	await expect(links.first().locator('img')).toBeVisible();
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
	await expect(page.locator('[data-guest-draft="saved"]')).toBeVisible();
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
	await start(page, 'List');
	const dialog = page.getByRole('dialog');
	const add = async (name: string) => {
		await page.getByRole('button', { name: 'Add content', exact: true }).click();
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
	const headingCard = page.locator('[data-node][aria-label=Heading]');
	const height = await headingCard.evaluate((el) => el.offsetHeight);
	await headingCard.getByText('Get in touch').click();
	await expect(title).toBeFocused();
	const headingCaret = await title.evaluate((el: HTMLInputElement) => el.selectionStart);
	expect(headingCaret).toBeGreaterThan(0);
	expect(headingCaret).toBeLessThan('Get in touch'.length);
	await expect(title).toHaveCSS('font-size', '36px');
	await expect(title).toHaveCSS('text-align', 'center');
	expect(await headingCard.evaluate((el) => el.offsetHeight)).toBe(height);
	await title.press('Enter');
	await add('Button');
	await dialog.getByLabel('URL').fill('example.org/hello');
	await dialog.getByLabel('Button text').fill('Say hello');
	await dialog.getByRole('button', { name: 'Add button' }).click();
	await page.getByText('Say hello').click();
	const buttonText = page.getByRole('textbox', { name: 'Button text' });
	await expect(buttonText).toBeFocused();
	const buttonCaret = await buttonText.evaluate((el: HTMLInputElement) => el.selectionStart);
	expect(buttonCaret).toBeGreaterThan(0);
	expect(buttonCaret).toBeLessThan('Say hello'.length);
	await buttonText.fill('Write to me');
	await buttonText.press('Enter');
	await page.getByRole('button', { name: 'Change URL' }).click();
	const url = dialog.getByLabel('URL');
	await url.fill('example.org/write');
	await url.press('Enter');
	await add('Social icons');
	await expect(dialog.getByRole('button', { name: 'One large icon' })).toHaveCount(0);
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
	await page.getByRole('button', { name: 'Edit contact' }).click();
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

test('List moves cards by handle and keyboard, and clock labels stay editable', async ({
	page
}) => {
	await start(page, 'List');
	for (const name of ['Clock', 'Countdown', 'Heading']) {
		await page.getByRole('button', { name: 'Add a card' }).click();
		await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
	}
	await page.getByRole('textbox', { name: 'Heading' }).press('Enter');
	const rows = page.locator('[data-row]');
	const clock = page.locator('[data-node][aria-label=Clock]');
	await clock.hover();
	await clock.getByRole('button', { name: 'Add label' }).click();
	let label = clock.getByRole('textbox', { name: 'Label' });
	await label.fill('Tokyo');
	await label.press('Enter');
	await clock.getByText('Tokyo').click();
	label = clock.getByRole('textbox', { name: 'Label' });
	await label.fill('London');
	await label.press('Enter');
	await clock.getByRole('button', { name: 'Change timezone' }).click();
	await expect(page.getByRole('dialog').getByText('Timezone', { exact: true })).toBeVisible();
	await page.keyboard.press('Escape');
	const handle = rows.first().locator(':scope > button[aria-hidden=true]');
	const from = (await handle.boundingBox())!;
	const end = (await rows.last().boundingBox())!;
	await page.mouse.move(from.x + 8, from.y + 12);
	await page.mouse.down();
	await page.mouse.move(from.x + 8, end.y + end.height - 4, { steps: 10 });
	await page.mouse.up();
	await expect(rows.last()).toContainText('London');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await clock.press('ArrowUp');
	await expect(rows.nth(1)).toContainText('London');
	await page.getByRole('button', { name: 'Preview' }).click();
	await expect(page.getByText('London', { exact: true })).toHaveCount(1);
});

test('List text stays editable and timers fit a row in editor and preview', async ({ page }) => {
	await start(page, 'List');
	const add = async (name: string) => {
		await page
			.locator('[data-list-rows]')
			.getByRole('button', { name: 'Add content', exact: true })
			.click();
		await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
	};
	await add('Text');
	const text = page.locator('[contenteditable=true]').first();
	await expect(text).toBeFocused();
	await text.fill('Making something new');
	await text.press('Escape');
	const card = page.locator('[data-node][aria-label=Text]');
	const paragraph = card.locator('p');
	await expect(card.locator('[data-inline]')).toBeVisible();
	const height = await card.evaluate((el) => el.offsetHeight);
	const lineHeight = await paragraph.evaluate((el) => getComputedStyle(el).lineHeight);
	await page.getByText('Making something new').click({ position: { x: 34, y: 10 } });
	await expect(text).toBeFocused();
	const richCaret = await text.evaluate(() => document.getSelection()?.focusOffset);
	expect(richCaret).toBeGreaterThan(0);
	expect(richCaret).toBeLessThan(9);
	await expect(paragraph).toHaveCSS('line-height', lineHeight);
	expect(await card.evaluate((el) => el.offsetHeight)).toBe(height);
	await text.press('ControlOrMeta+a');
	await expect(page.getByRole('toolbar', { name: 'Format' })).toBeVisible();
	expect(await card.evaluate((el) => el.offsetHeight)).toBe(height);
	await text.fill('Edited twice');
	await text.press('Escape');
	await add('Clock');
	await add('Countdown');
	await page.getByRole('button', { name: 'Choose a date' }).click();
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
	test('all card categories and samples fit on a small phone', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await start(page, 'Grid');
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		const picker = page.getByRole('dialog');
		await expect(picker.getByRole('button', { name: 'Countdown', exact: true })).toBeVisible();
		const sample = picker
			.getByRole('button', { name: 'Countdown', exact: true })
			.locator('span[aria-hidden=true]')
			.first();
		await expect(sample).toBeVisible();
		expect(await sample.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
		const groups = await picker
			.locator('[data-group]')
			.evaluateAll((list) => list.map((el) => (el as HTMLElement).dataset.group));
		expect(groups).toEqual([
			'Basics',
			'Photos & video',
			'Music',
			'Social',
			'Writing & reading',
			'Developer',
			'Widgets',
			'Creative'
		]);
		for (const tile of await picker.locator('[data-tile]').all())
			expect(await tile.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});
	test('only Preview offers desktop on a phone and Edit restores phone sizing', async ({
		page
	}) => {
		await start(page, 'Grid');
		// Measure the settled text card, not an intermediate frame of its entrance.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		const modes = page.getByLabel('Arrangement');
		await expect(modes).toHaveCount(0);
		await page.getByRole('button', { name: 'Write text' }).tap();
		const card = page.locator('[data-node]');
		await card.locator('[contenteditable=true]').fill('Mobile');
		const size = (await card.boundingBox())!.width;
		const before = await page.evaluate(() => scrollY);
		await page.getByRole('button', { name: 'Preview' }).tap();
		await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeFocused();
		await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
		await modes.getByRole('radio', { name: 'Desktop' }).tap();
		await expect(page.locator('[data-atmo-site=editor]')).toHaveCSS('width', '1024px');
		await page.getByRole('button', { name: 'Edit', exact: true }).tap();
		await expect(modes).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Preview' })).toBeFocused();
		await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, 0);
		await expect.poll(async () => (await card.boundingBox())?.width).toBe(size);
		await page.getByRole('button', { name: 'Preview' }).tap();
		await expect(modes.getByRole('radio', { name: 'Phone' })).toHaveAttribute(
			'aria-checked',
			'true'
		);
	});
	test('List link icon can be picked on touch and published in preview', async ({ page }) => {
		await start(page, 'List');
		await page.getByRole('button', { name: 'Add link', exact: true }).tap();
		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('URL').fill('example.org/test');
		await dialog.getByRole('button', { name: 'Add link' }).tap();
		const card = page.locator('[data-node]');
		const [chooser] = await Promise.all([
			page.waitForEvent('filechooser'),
			card.getByRole('button', { name: 'Change link icon' }).tap()
		]);
		await chooser.setFiles(picture);
		await expect(card.locator('img')).toBeVisible();
		await card.getByText('example.org').tap();
		const title = card.getByRole('textbox', { name: 'Title' });
		const long = 'My work in the studio and on the road, a collection of photographs';
		await title.fill(long);
		await title.press('Enter');
		const label = card.getByText(long);
		// Let the List finish animating the previous edit from one line to three.
		await label.tap({ trial: true });
		const before = await label.boundingBox();
		expect(before!.height).toBeGreaterThan(40);
		await label.tap({ position: { x: 38, y: 34 } });
		await expect(title).toBeFocused();
		expect(await title.boundingBox()).toEqual(before);
		expect(await title.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBeGreaterThan(8);
		await title.fill('My work');
		await page.getByRole('button', { name: 'Preview' }).tap();
		const link = page.getByRole('link', { name: 'My work' });
		await expect(link).toHaveAttribute('href', 'https://example.org/test');
		await expect(link.locator('img')).toBeVisible();
	});
	test('touch social controls add, edit and remove individual links without hover', async ({
		page
	}) => {
		await start(page, 'List');
		await page.locator('[data-plus]').tap();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: 'Social icons' }).tap();
		await dialog.getByRole('button', { name: 'Row of icons' }).tap();
		const add = async (url: string) => {
			await dialog.getByLabel('URL').fill(url);
			await dialog.getByRole('button', { name: 'Add link' }).tap();
		};
		await add('github.com/example');
		const icons = page.locator('[data-social-icons]');
		await icons.getByRole('button', { name: 'Add another link' }).tap();
		await add('example.org/one');
		await icons.locator('[data-icon-index]').last().tap();
		await expect(dialog).toHaveAccessibleName('Edit links');
		await dialog.getByLabel('URL').fill('example.org/two');
		await dialog.getByLabel('URL').press('Enter');
		await icons.getByRole('button', { name: /Remove icon 1:/ }).tap();
		await page.getByRole('button', { name: 'Preview' }).tap();
		await expect(icons.locator('a')).toHaveCount(1);
		await expect(icons.locator('a')).toHaveAttribute('href', 'https://example.org/two');
	});
	test('first keystroke lands immediately and direct edits survive undo and reload', async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await start(page, 'Grid');
		await page.getByRole('button', { name: 'Write text' }).tap();
		await page.keyboard.type('First');
		const field = page.locator('[data-node] [contenteditable=true]');
		await expect(field).toHaveText('First');
		await expect(page.locator('[data-plus]')).toBeHidden();
		await field.press('Escape');
		// A separate session prevents the next edit from joining the same typing undo step.
		await page.locator('[data-guest-draft=saved]').waitFor();
		await page.reload();
		await expect(page.locator('[data-inline]')).toHaveText('First');
		// Check before the next paint, without Playwright's focus retry or auto-focus.
		const focused = await page.locator('[data-node] [data-inline]').evaluate(async (el) => {
			el.click();
			await new Promise(requestAnimationFrame);
			return document.activeElement?.matches('[contenteditable=true]');
		});
		expect(focused).toBe(true);
		await page.keyboard.press('End');
		await page.keyboard.type('!');
		await field.press('Escape');
		await expect(page.locator('[data-node]')).toBeFocused();
		await page.getByRole('button', { name: 'Undo' }).tap();
		await expect(page.locator('[data-inline]')).toHaveText('First');
		await page.getByRole('button', { name: 'Redo' }).tap();
		await page.locator('[data-guest-draft=saved]').waitFor();
		await page.reload();
		await expect(page.locator('[data-inline]')).toHaveText('First!');
	});
	test('one tap edits existing text without a toolbar below the card', async ({ page }) => {
		await start(page, 'Grid');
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
	test('the Grid palette previews the actual site colors on touch', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await page.setViewportSize({ width: 320, height: 640 });
		await start(page, 'Grid');
		await page.getByRole('button', { name: 'Design', exact: true }).tap();
		const panel = page.getByRole('dialog');
		await page.getByRole('button', { name: 'Wobbly', exact: true }).press('Enter');
		const light = page.getByRole('button', { name: 'Use light colors' });
		if (await light.isVisible()) await light.tap();
		await page.getByRole('button', { name: 'Done', exact: true }).tap();
		await page.getByRole('button', { name: 'Write text' }).tap();
		await expect(page.getByRole('textbox', { name: 'Text', exact: true })).toBeFocused();
		await page.locator('[data-settings-button]').tap();
		const card = page.locator('[data-node] [data-card-surface]');
		const accent = panel.getByRole('radio', { name: 'Accent' });
		await accent.tap();
		const sample = await accent
			.locator('[data-theme-scope]')
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		await expect(card).toHaveCSS('background-color', sample);
		await panel.getByRole('radio', { name: 'Custom' }).tap();
		const violet = panel.locator('label[title=violet]');
		await expect(violet).toBeInViewport({ ratio: 1 });
		await violet.tap();
		const color = await violet
			.locator('[data-theme-scope]')
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(color).not.toBe(sample);
		await expect(card).toHaveCSS('background-color', color);
	});
	test('size and remove stay with the selected card without covering Add', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await start(page, 'Grid');
		await page.getByRole('button', { name: 'Add a card', exact: true }).tap();
		await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).tap();
		const surface = await page
			.locator('[data-settings-button]')
			.evaluate((el) => getComputedStyle(el).backgroundColor);
		await expect(page.getByRole('button', { name: 'Add label' })).toHaveCSS(
			'background-color',
			surface
		);
		await expect(page.getByRole('toolbar', { name: 'Card size' })).toHaveCount(0);
		await page.locator('[data-settings-button]').tap();
		const wide = page
			.getByRole('toolbar', { name: 'Card size' })
			.getByRole('button', { name: 'Wide' });
		await wide.tap();
		await expect(wide).toHaveAttribute('aria-pressed', 'true');
		await expect(page.getByRole('dialog').getByRole('radio', { name: 'Accent' })).toBeVisible();
		await page.keyboard.press('Escape');
		await page.locator('[data-remove]').tap();
		await expect(page.locator('[data-node]')).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Add', exact: true })).toBeVisible();
	});
	test('Posts starter lets you change the feed on the page', async ({ page }) => {
		await start(page);
		await page.locator('[data-plus]').tap();
		await page.getByRole('button', { name: 'Live', exact: true }).tap();
		await page.getByRole('button', { name: 'Bluesky posts', exact: true }).tap();
		await page.getByRole('button', { name: 'Add section', exact: true }).tap();
		const feed = page.getByRole('button', { name: /Edit feed/ });
		await feed.tap();
		const dialog = page.getByRole('dialog');
		await dialog.getByText('More sources').tap();
		await dialog.getByRole('button', { name: 'Upcoming events' }).tap();
		await dialog.getByRole('button', { name: 'Remove source 1' }).tap();
		await dialog.getByRole('button', { name: 'Save changes' }).tap();
		await expect(feed).toContainText('Upcoming events');
	});
	test('links, guide and advanced mode', async ({ page }) => {
		await start(page, 'List');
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

test('choosing a layout for a new page neither adds it early nor breaks its preview', async ({
	page
}) => {
	await start(page, 'Grid');
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('button', { name: 'Add page', exact: true }).click();
	await page.getByLabel('Page title').fill('Studio');
	const form = page.locator('form').filter({ has: page.getByLabel('Page title') });
	await form.getByRole('button', { name: 'Music', exact: true }).click();
	// Still choosing: the page is only added by the form's own button.
	await expect(page.getByLabel('Page title')).toHaveValue('Studio');
	await expect(page.getByRole('button', { name: 'Studio settings' })).toHaveCount(0);
	await expect(page.locator('[data-page-sample]').getByText('Card unavailable')).toHaveCount(0);
	await expect(page.locator('[data-page-sample] img').first()).toBeVisible();
	await form.getByRole('button', { name: 'Add page', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Studio settings' })).toBeVisible();
});
