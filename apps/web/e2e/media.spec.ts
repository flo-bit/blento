import { test, expect, type Page } from '@playwright/test';

import { addCarousel, presentation } from './fixtures/gallery.ts';

const photos = ['static/home/corgi.webp', 'static/home/up.webp', 'static/home/abbey-road.webp'];
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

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
	await button(page, 'Start editing: Blank').click({ timeout: 60000 });
});
async function add(page: Page, name: string) {
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	if (name === 'Carousel') return addCarousel(page);
	await button(page, name).and(page.locator('[data-tile]')).click();
}

for (const kind of ['Gallery', 'Carousel', 'Marquee']) {
	test(`${kind} pans only the selected photo and keeps its crop in Preview`, async ({ page }) => {
		await add(page, kind);
		const group = page.getByRole('group', { name: `${kind.toLowerCase()} editor` });
		await group.getByLabel('Upload images').setInputFiles(photos);
		const first = group.locator('[data-node]').first();
		const image = first.locator('img');
		await expect(image).toBeVisible();
		await first.click();
		const track = group.locator('[data-layout]');
		const scroll = await track.evaluate((el) => el.scrollLeft);
		await button(page, 'Crop').click();
		const dialog = page.getByRole('dialog', { name: 'Crop image' });
		await expect(dialog).toHaveCount(kind === 'Marquee' ? 1 : 0);
		const surface = kind === 'Marquee' ? dialog.locator('img') : image;
		const frame = button(page, 'Reposition image');
		const zoom = page.getByRole('slider', { name: 'Zoom' });
		await zoom.fill('200');
		await expect(surface).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		await frame.hover();
		const box = (await frame.boundingBox())!;
		await page.mouse.down();
		await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.45, { steps: 10 });
		await page.mouse.up();
		await expect(surface).not.toHaveCSS('object-position', '50% 50%');
		const position = await surface.evaluate((el) => getComputedStyle(el).objectPosition);
		expect(await track.evaluate((el) => el.scrollLeft)).toBe(scroll);
		await button(page, 'Done').click();
		await expect(image).toHaveCSS('object-position', position);
		await button(page, 'Undo').click();
		await expect(image).toHaveCSS('object-position', '50% 50%');
		await button(page, 'Redo').click();
		await expect(image).toHaveCSS('object-position', position);
		await expect(group.locator('[data-node]').nth(1).locator('img')).toHaveCSS('transform', 'none');
		await button(page, 'Preview').click();
		const preview = page
			.locator(kind === 'Marquee' ? '.marquee img' : '[data-media-id] img')
			.first();
		await expect(preview).toHaveCSS('object-position', position);
		await expect(preview).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		await expect(button(page, 'Crop image')).toHaveCount(0);
	});
}

test('Gallery crop works on natural, scrolling and slideshow frames', async ({ page }) => {
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	await group.getByLabel('Upload images').setInputFiles(photos);
	for (const layout of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow']) {
		await button(page, 'Edit gallery').click();
		await presentation(page, layout).click();
		await page.keyboard.press('Escape');
		const tile = group.locator(`[data-layout=${layout}] [data-node]`).first();
		const image = tile.locator('img');
		await tile.getByRole('button', { name: 'Edit image' }).click();
		await button(page, 'Crop').click();
		await page.getByRole('slider', { name: 'Zoom' }).fill('150');
		await button(page, 'Reposition image').press('ArrowRight');
		await expect(image).not.toHaveCSS('object-position', '50% 50%');
		await expect(image).toHaveCSS('object-fit', 'cover');
		await button(page, 'Reset').click();
		await expect(image).toHaveCSS('transform', 'none');
		if (layout === 'Slideshow') await expect(image).toHaveCSS('object-fit', 'contain');
		await button(page, 'Done').click();
	}
});

test('Gallery keeps batched uploads, order and captions through history and Preview', async ({
	page
}) => {
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	const picker = page.waitForEvent('filechooser');
	await group.getByRole('button', { name: 'Add photos' }).click();
	await (await picker).setFiles(photos);
	const images = group.locator('img[data-photo]');
	await expect(images).toHaveCount(3);
	await button(page, 'Undo').click();
	await expect(images).toHaveCount(0);
	await button(page, 'Redo').click();
	await expect(images).toHaveCount(3);
	const menu = page.getByRole('dialog', { name: 'Edit image' });
	await button(page, 'Edit image').first().click();
	await expect(menu).toBeVisible();
	await page.keyboard.press('Escape');
	await button(page, 'Add caption').click();
	const caption = page.getByRole('textbox', { name: 'Caption' });
	await caption.fill('On the trail');
	await caption.press('Enter');
	await button(page, 'Edit image').last().click();
	await expect(menu).toBeVisible();
	await page.keyboard.press('Escape');
	const overlay = group.locator('[data-node]').first().locator('.caption');
	await overlay.getByText('On the trail').click();
	await expect(overlay.getByRole('textbox', { name: 'Caption' })).toBeFocused();
	await caption.fill('Uncommitted');
	await caption.press('Escape');
	await expect(overlay).toContainText('On the trail');
	await group.locator('[data-node]').first().press('ArrowRight');
	await expect(group.locator('[data-node]').nth(1)).toContainText('On the trail');
	await group.locator('[aria-pressed=true] .grip').dragTo(button(page, 'Edit image').first());
	await expect(group.locator('[data-node]').first()).toContainText('On the trail');
	await group.locator('[data-node]').first().press('ArrowRight');
	await expect(group.locator('[data-node]').nth(1)).toContainText('On the trail');
	await group.locator('[data-node]').nth(1).press('Enter');
	await expect(menu).toBeVisible();
	await page.getByLabel('Alt text', { exact: true }).fill('Corgi');
	const url = page.getByRole('textbox', { name: 'URL', exact: true });
	await url.fill('https://example.org/trail');
	await url.press('Enter');
	await page.keyboard.press('Escape');
	await expect(images.nth(1)).toHaveAttribute('alt', 'Corgi');
	await expect(group.locator('a')).toHaveCount(0);
	await button(page, 'Preview').click();
	await button(page, 'View image fullscreen: Corgi').click();
	const lightbox = page.getByRole('dialog', { name: 'Gallery' });
	await expect(lightbox).toContainText('2 / 3');
	await expect(lightbox).toContainText('On the trail');
	await expect(lightbox.getByRole('link')).toHaveAttribute('href', 'https://example.org/trail');
	await page.keyboard.press('ArrowRight');
	await expect(lightbox).toContainText('3 / 3');
	await button(page, 'Next photo').click();
	await expect(lightbox).toContainText('1 / 3');
	const stage = lightbox.getByRole('group', { name: 'Photo' });
	const box = await stage.boundingBox();
	await page.mouse.move(box!.x + 180, box!.y + 120);
	await page.mouse.down();
	await page.mouse.move(box!.x + 70, box!.y + 120);
	await page.mouse.up();
	await expect(lightbox).toContainText('2 / 3');
	await page.keyboard.press('Escape');
	await expect(lightbox).toHaveCount(0);
	await expect(button(page, 'Edit')).toBeVisible();
});

test('Short masonry galleries fill the available columns at the original aspect ratios', async ({
	page
}) => {
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	await group
		.getByLabel('Upload images')
		.setInputFiles(['static/og-default.png', 'static/atmo/og-home.png', 'static/home/up.webp']);
	await expect(group.locator('img[data-photo]')).toHaveCount(3);
	await button(page, 'Edit gallery').click();
	await presentation(page, 'Masonry').click();
	await page.keyboard.press('Escape');
	const tiles = page.locator('[data-layout=Masonry] [data-media-id]');
	const columns = () =>
		tiles.evaluateAll(
			(items) => new Set(items.map((item) => item.getBoundingClientRect().left)).size
		);
	await expect.poll(columns).toBe(3);
	await button(page, 'Preview').click();
	await expect.poll(columns).toBe(3);
	for (const tile of await tiles.all()) {
		const ratioError = () =>
			tile.evaluate((item) => {
				const image = item.querySelector('img')!;
				return Math.abs(
					item.clientWidth / item.clientHeight - image.naturalWidth / image.naturalHeight
				);
			});
		await expect.poll(ratioError).toBeLessThan(0.02);
	}
	await page.setViewportSize({ width: 390, height: 700 });
	await expect.poll(columns).toBe(2);
});

test('Gallery accepts drops and adapts every layout without changing the album', async ({
	page
}, testInfo) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await add(page, 'Gallery');
	const group = page.getByRole('group', { name: 'gallery editor' });
	await group.getByLabel('Upload images').setInputFiles(photos);
	await group.evaluate((el) => {
		const files = el.querySelector<HTMLInputElement>('input[multiple]')!.files!;
		const dataTransfer = new DataTransfer();
		for (const file of files) dataTransfer.items.add(file);
		el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
	});
	await expect(group.locator('img[data-photo]')).toHaveCount(6);
	await button(page, 'Edit gallery').click();
	const layout = page.getByRole('group', { name: 'Gallery presentation' });
	for (const value of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow']) {
		await presentation(page, value).click();
		const track = group.locator(`[data-layout=${value}]`);
		await expect(track).toBeVisible();
		await expect(track.locator('img[data-photo]')).toHaveCount(6);
		await expect
			.poll(() =>
				track
					.locator('[data-media-id]')
					.evaluateAll((tiles) =>
						tiles.every((tile) => tile.clientWidth > 0 && tile.clientHeight > 0)
					)
			)
			.toBe(true);
		if (value === 'Justified') {
			await page.keyboard.press('Escape');
			await expect(layout).toBeHidden();
			await group.screenshot({ path: testInfo.outputPath('justified.png') });
			await button(page, 'Edit gallery').click();
		}
	}
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await page.setViewportSize({ width: 320, height: 680 });
	const slide = page.locator('[data-layout=Slideshow]');
	await expect(slide).toBeVisible();
	await button(page, 'Next slide').click();
	await expect
		.poll(() => slide.evaluate((el) => Math.abs(el.scrollLeft - el.clientWidth)))
		.toBeLessThan(2);
	await page.screenshot({ path: testInfo.outputPath('phone.png') });
});

test('Grid and Carousel share a keyboard layout row; insertion uses the chosen gap', async ({
	page
}) => {
	await add(page, 'Grid');
	await button(page, 'Edit grid').press('Enter');
	const layout = page.getByRole('group', { name: 'Layout', exact: true });
	const choice = (name: string) => layout.getByRole('radio', { name, exact: true });
	await expect(choice('Grid')).toBeChecked();
	await choice('Gallery').press('Enter');
	await expect(choice('Gallery')).toBeChecked();
	await presentation(page, 'Justified').press('ArrowRight');
	await expect(presentation(page, 'Carousel')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(presentation(page, 'Carousel')).toBeChecked();
	await expect(presentation(page, 'Carousel')).toBeFocused();
	await expect(page.getByRole('combobox', { name: 'Card size' })).toBeVisible();
	await expect(page.getByRole('combobox', { name: 'Section type' })).toHaveCount(0);
	await page.keyboard.press('Escape');
	await button(page, 'Edit carousel').press('Enter');
	await expect(choice('Gallery')).toBeFocused();
	await expect(choice('Gallery')).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('Escape');
	const rail = page.locator('[data-layout=carousel]');
	const append = rail.getByRole('button', { name: 'Add content' });
	const cards = rail.locator('[data-node]');
	const order = () => cards.evaluateAll((nodes) => nodes.map((n) => n.getAttribute('aria-label')));
	await expect(cards).toHaveCount(0);
	await append.click();
	await button(page, 'Clock').click();
	await append.click();
	await button(page, 'Clock').click();
	const middle = button(page, 'Insert before slide 2');
	await middle.press('Enter');
	await page.keyboard.press('Escape');
	await expect(middle).toBeFocused();
	await middle.click();
	await button(page, 'Heading').click();
	await expect(rail.getByRole('textbox', { name: 'Heading' })).toBeFocused();
	await page.keyboard.press('Escape');
	const expected = ['Clock 1', 'Heading 2', 'Clock 3'];
	expect(await order()).toEqual(expected);
	await button(page, 'Undo').click();
	await expect(cards).toHaveCount(2);
	await button(page, 'Redo').click();
	await expect.poll(order).toEqual(expected);
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await expect.poll(order, { timeout: 60000 }).toEqual(expected);
	const first = cards.first();
	await first.hover();
	await first.locator('.grip').dragTo(cards.nth(1));
	await expect.poll(order).toEqual(['Heading 1', 'Clock 2', 'Clock 3']);
	await button(page, 'Undo').click();
	await expect.poll(order).toEqual(expected);
	await button(page, 'Preview').click();
	await expect(append).toHaveCount(0);
	await expect(rail.locator('[data-media-id]')).toHaveCount(3);
	await expect(rail.locator('.tile')).toHaveCount(3);
});

test('a populated Grid keeps its free slots and settings without a redundant layout choice', async ({
	page
}) => {
	await add(page, 'Grid');
	const grid = page.locator('[data-grid-canvas]');
	const starter = grid.getByRole('button', { name: 'Add content', exact: true });
	await starter.click();
	await button(page, 'Fluid text').click();
	await page.getByRole('dialog').getByRole('textbox').fill('Flow');
	await button(page, 'Create').click();
	await expect(starter).toHaveCount(0);
	await expect(grid.getByRole('button', { name: 'Add here' }).first()).toHaveAttribute(
		'tabindex',
		'0'
	);
	await button(page, 'Edit grid').press('Enter');
	await expect(page.getByRole('group', { name: 'Layout', exact: true })).toHaveCount(0);
	await expect(button(page, 'Add background photo')).toBeVisible();
});

test('Carousel photos share one keyboard menu and keep their controls after reorder', async ({
	page
}) => {
	await add(page, 'Carousel');
	const group = page.getByRole('group', { name: 'carousel editor' });
	await group.getByLabel('Upload images').setInputFiles(photos.slice(0, 2));
	const slides = group.locator('[data-node]');
	const first = slides.first();
	const second = slides.nth(1);
	const original = await first.locator('img').getAttribute('src');
	const rail = group.locator('[data-layout=carousel]');
	const width = await rail.evaluate((el) => el.scrollWidth);
	await first.press('Enter');
	const menu = page.getByRole('dialog', { name: 'Edit image' });
	await expect(page.getByRole('dialog')).toHaveCount(1);
	await expect(menu).toBeInViewport({ ratio: 1 });
	const track = (await rail.boundingBox())!;
	const panel = (await menu.boundingBox())!;
	expect(panel.x).toBeGreaterThanOrEqual(track.x - 1);
	expect(panel.x + panel.width).toBeLessThanOrEqual(track.x + track.width + 1);
	expect(await rail.evaluate((el) => el.scrollWidth)).toBe(width);
	await expect(menu.getByLabel('URL')).toBeVisible();
	await expect(menu.getByRole('button', { name: 'Crop' })).toBeVisible();
	await menu.getByLabel('Alt text').fill('Puppy');
	const picker = page.waitForEvent('filechooser');
	await menu.getByRole('button', { name: 'Replace' }).click();
	await (await picker).setFiles(photos[2]);
	await expect(first.locator('img')).not.toHaveAttribute('src', original!);
	await expect(first.locator('img')).toHaveAttribute('alt', 'Puppy');
	await expect(
		group.getByRole('button', { name: /^(Settings|Crop image|Replace image)$/ })
	).toHaveCount(0);
	await expect(first.getByRole('button', { name: 'Delete Image' })).toBeVisible();
	await first.press('ArrowRight');
	await expect(second.locator('img')).toHaveAttribute('alt', 'Puppy');
	await second.locator('.grip').dragTo(first);
	await expect(first.locator('img')).toHaveAttribute('alt', 'Puppy');
	await first.getByRole('button', { name: 'Edit image' }).press('Enter');
	await expect(menu.getByLabel('Alt text')).toHaveValue('Puppy');
	await page.keyboard.press('Escape');
	await first.getByRole('button', { name: 'Delete Image' }).click();
	await expect(slides).toHaveCount(1);
	await page.locator('header').getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(first.locator('img')).toHaveAttribute('alt', 'Puppy');
});

test('Carousel scrolls between real cards and uses the narrow viewport', async ({ page }) => {
	await add(page, 'Carousel');
	const group = page.getByRole('group', { name: 'carousel editor' });
	await group.getByLabel('Upload images').setInputFiles(photos);
	await expect(group.locator('[data-node]')).toHaveCount(3);
	const first = group.locator('[data-node]').first();
	const height = await group.evaluate((el) => el.offsetHeight);
	await first.click();
	await page.keyboard.press('Escape');
	expect(await group.evaluate((el) => el.offsetHeight)).toBe(height);
	await first.getByRole('button', { name: 'Add caption' }).click();
	const label = first.locator('.card-label').getByRole('textbox', { name: 'Caption' });
	await label.fill('Road trip');
	await label.press('Enter');
	await button(page, 'Preview').click();
	await page.setViewportSize({ width: 360, height: 720 });
	const rail = page.locator('[data-layout=carousel]');
	await expect(rail.locator('img')).toHaveCount(3);
	await expect(rail.locator('.card-label')).toHaveText('Road trip');
	await button(page, 'Next slide').click();
	await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
	await expect(button(page, 'Previous slide')).toBeEnabled();
});

test('Carousel edits headings, formatted text and link titles on the cards', async ({ page }) => {
	await add(page, 'Carousel');
	const group = page.getByRole('group', { name: 'carousel editor' });
	const dialog = page.getByRole('dialog');
	async function card(name: string) {
		await group.getByRole('button', { name: 'Add content' }).click();
		await dialog.getByRole('button', { name, exact: true }).click();
	}
	await card('Heading');
	const heading = group.getByRole('textbox', { name: 'Heading' });
	await heading.fill('Heading west');
	await heading.press('Enter');
	await group.getByText('Heading west').click();
	await expect(heading).toBeFocused();
	await heading.press('Enter');
	await card('Text');
	await page.setViewportSize({ width: 320, height: 680 });
	const text = group.getByRole('textbox', { name: 'Text', exact: true });
	await text.fill('Next stop');
	await text.press('Escape');
	await group.getByText('Next stop').click();
	await expect(text).toBeFocused();
	await text.press('ControlOrMeta+a');
	await page.getByRole('button', { name: 'Bold', exact: true }).click();
	await expect(text.locator('strong')).toHaveText('Next stop');
	await text.press('Escape');
	await page.setViewportSize({ width: 1280, height: 720 });
	await card('Link');
	await dialog.getByLabel('URL').fill('example.org/trail');
	await dialog.getByLabel('Title').fill('View route');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await group.getByText('View route').click();
	const title = group.getByRole('textbox', { name: 'Title' });
	await expect(title).toBeFocused();
	await title.fill('Route map');
	await title.press('Enter');
	await button(page, 'Preview').click();
	const rail = page.locator('[data-layout=carousel]');
	await expect(rail).toContainText('Heading west');
	await expect(rail.locator('strong')).toHaveText('Next stop');
	await expect(rail).toContainText('Route map');
});

test.describe('Narrow media editor', () => {
	test.use({ hasTouch: true });
	test('Carousel crop keeps Done beside Reset on the selected slide', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await add(page, 'Carousel');
		const group = page.getByRole('group', { name: 'carousel editor' });
		await group.getByLabel('Upload images').setInputFiles(photos.slice(0, 2));
		const slide = group.locator('[data-node]').nth(1);
		const edit = slide.getByRole('button', { name: 'Edit image' });
		await edit.tap();
		const menu = page.getByRole('dialog', { name: 'Edit image' });
		await expect(menu).toBeInViewport({ ratio: 0.99 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
		await menu.getByRole('button', { name: 'Crop' }).tap();
		const done = slide.getByRole('button', { name: 'Done' });
		await expect(done).toBeInViewport({ ratio: 1 });
		await expect(
			slide.locator(
				'.grip:visible, .card-label:visible, [data-remove]:visible, .edit-image:visible'
			)
		).toHaveCount(0);
		// Measure both in one frame while the phone sheet's scroll adjustment settles.
		const [reset, finish] = await slide
			.getByRole('button', { name: /^(Reset|Done)$/ })
			.evaluateAll((buttons) => buttons.map((el) => el.getBoundingClientRect().toJSON()));
		expect(finish.y).toBeCloseTo(reset.y);
		expect(finish.x - reset.x - reset.width).toBeLessThan(10);
		await slide.getByRole('slider', { name: 'Zoom' }).fill('180');
		await done.tap();
		await expect(edit).toBeFocused();
		await expect(slide.locator('img')).toHaveCSS('transform', 'matrix(1.8, 0, 0, 1.8, 0, 0)');
		await expect(slide.locator('.grip')).toBeVisible();
		await button(page, 'Insert before slide 2').tap();
		await button(page, 'Clock').tap();
		await expect(slide).toHaveAttribute('aria-label', 'Clock 2');
	});
	test('touch users can reach the last slot and insert between slides', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await add(page, 'Carousel');
		const rail = page.locator('[data-layout=carousel]');
		const append = rail.getByRole('button', { name: 'Add content' });
		await append.tap();
		await button(page, 'Clock').tap();
		const first = button(page, 'Insert before slide 1');
		await expect(first).toBeInViewport({ ratio: 1 });
		await first.tap();
		await button(page, 'Heading').tap();
		await expect(rail.locator('[data-node]').first()).toHaveAttribute('aria-label', 'Heading 1');
		await page.keyboard.press('Escape');
		await button(page, 'Undo').tap();
		await expect(rail.locator('[data-node]')).toHaveAttribute('aria-label', 'Clock 1');
		await button(page, 'Next slide').tap();
		await expect(append).toBeInViewport({ ratio: 0.99 });
		await append.tap();
		await button(page, 'Clock').tap();
		const middle = button(page, 'Insert before slide 2');
		await expect(middle).toBeInViewport({ ratio: 0.99 });
		await middle.tap();
		await button(page, 'Heading').tap();
		await expect(rail.locator('[data-node]').nth(1)).toHaveAttribute('aria-label', 'Heading 2');
		await expect(rail.getByRole('textbox', { name: 'Heading' })).toBeFocused();
	});
	for (const width of [320, 390]) {
		test(`Gallery banner controls stay tappable at ${width}px`, async ({ page }) => {
			await add(page, 'Gallery');
			const group = page.getByRole('group', { name: 'gallery editor' });
			const banner = {
				name: 'banner.svg',
				mimeType: 'image/svg+xml',
				buffer: Buffer.from(
					'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="300"><rect width="900" height="300" fill="steelblue"/></svg>'
				)
			};
			await group.getByLabel('Upload images').setInputFiles([banner, banner, banner, banner]);
			await button(page, 'Edit gallery').click();
			await presentation(page, 'Masonry').click();
			await page.keyboard.press('Escape');
			await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
			const tile = group.locator('[data-node]').first();
			await tile.tap();
			await button(page, 'Close dialog').tap();
			const caption = tile.getByRole('button', { name: 'Add caption' });
			await caption.tap();
			await tile.getByRole('textbox', { name: 'Caption' }).press('Enter');
			const before = (await tile.boundingBox())!;
			await tile.tap();
			await button(page, 'Crop').tap();
			const done = button(page, 'Done');
			const zoom = page.getByRole('dialog').getByRole('slider', { name: 'Zoom' });
			await expect(zoom).toBeVisible();
			await expect(done).toBeInViewport({ ratio: 1 });
			const frame = (await button(page, 'Reposition image').boundingBox())!;
			expect(frame.width).toBeGreaterThan(before.width);
			const box = (await zoom.boundingBox())!;
			expect(box.y).toBeGreaterThanOrEqual(frame.y + frame.height);
			await zoom.tap({ position: { x: box.width * 0.6, y: box.height / 2 } });
			await expect(zoom).not.toHaveValue('100');
			await button(page, 'Reset').tap();
			await expect(zoom).toHaveValue('100');
			await done.tap();
		});
	}

	test('Gallery photo actions sit on the photo and leave captions tappable', async ({ page }) => {
		await add(page, 'Gallery');
		const group = page.getByRole('group', { name: 'gallery editor' });
		await group.getByLabel('Upload images').setInputFiles(photos);
		await expect(group.locator('img[data-photo]')).toHaveCount(3);
		await page.setViewportSize({ width: 390, height: 700 });
		await page.keyboard.press('Escape');
		const tile = group.locator('[data-media-id]').last();
		await tile.scrollIntoViewIfNeeded();
		const height = await group.evaluate((el) => el.offsetHeight);
		await expect(group.locator('[data-remove]')).toHaveCount(0);
		await tile.tap();
		await button(page, 'Close dialog').tap();
		await expect(group.locator('[data-remove]')).toHaveCount(1);
		const remove = tile.getByRole('button', { name: 'Remove photo 3' });
		await expect(remove).toBeVisible();
		await expect(
			tile.getByRole('button', { name: /Replace photo|Settings|Crop image/ })
		).toHaveCount(0);
		await tile.tap();
		await expect(button(page, 'Replace')).toBeVisible();
		await button(page, 'Crop').tap();
		await expect(remove).toBeHidden();
		await page.getByRole('slider', { name: 'Zoom' }).fill('180');
		await expect(tile.locator('img')).toHaveCSS('transform', 'matrix(1.8, 0, 0, 1.8, 0, 0)');
		await button(page, 'Done').tap();
		const caption = button(page, 'Add caption');
		await expect(caption).toBeVisible();
		expect(await group.evaluate((el) => el.offsetHeight)).toBe(height);
		await caption.evaluate((el) =>
			window.scrollBy(0, el.getBoundingClientRect().top - (innerHeight - 110))
		);
		const box = (await remove.boundingBox())!;
		expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
		const tileBox = (await tile.boundingBox())!;
		expect(box.y).toBeLessThan(tileBox.y + tileBox.height / 2);
		await caption.tap();
		await expect(group.getByRole('textbox', { name: 'Caption' })).toBeFocused();
		await page.keyboard.press('Escape');
		await remove.tap();
		await expect(group.locator('img[data-photo]')).toHaveCount(2);
	});

	test('Gallery takes a dropped file as Replace on the top half and Add on the bottom', async ({
		page
	}) => {
		await add(page, 'Gallery');
		const group = page.getByRole('group', { name: 'gallery editor' });
		await group.getByLabel('Upload images').setInputFiles(photos.slice(0, 2));
		const images = group.locator('img[data-photo]');
		await expect(images).toHaveCount(2);
		const before = await images.first().getAttribute('src');
		const drop = async (index: number, fraction: number) => {
			const box = (await images.nth(index).boundingBox())!;
			const point = { x: box.x + box.width / 2, y: box.y + box.height * fraction };
			const data = await page.evaluateHandle(async () => {
				const transfer = new DataTransfer();
				const blob = await (await fetch('/home/corgi.webp')).blob();
				transfer.items.add(new File([blob], 'corgi.webp', { type: 'image/webp' }));
				return transfer;
			});
			for (const type of ['dragenter', 'dragover', 'drop'])
				await page.evaluate(
					({ type, point, data }) =>
						document.elementFromPoint(point.x, point.y)!.dispatchEvent(
							new DragEvent(type, {
								bubbles: true,
								cancelable: true,
								clientX: point.x,
								clientY: point.y,
								dataTransfer: data
							})
						),
					{ type, point, data }
				);
		};
		await drop(0, 0.25);
		await expect(images).toHaveCount(2);
		await expect(images.first()).not.toHaveAttribute('src', before!);
		await drop(1, 0.8);
		await expect(images).toHaveCount(3);
		await expect(page.locator('.photo-drop')).toHaveCount(0);
		await button(page, 'Undo').click();
		await expect(images).toHaveCount(2);
		await button(page, 'Undo').click();
		await expect(images.first()).toHaveAttribute('src', before!);
	});

	test('Marquee keeps a link title in place while editing by touch', async ({ page }) => {
		await add(page, 'Marquee');
		const group = page.getByRole('group', { name: 'marquee editor' });
		await group.getByRole('button', { name: 'Link', exact: true }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('URL').fill('example.org/trail');
		await dialog.getByLabel('Title').fill('View route');
		await dialog.getByRole('button', { name: 'Add link' }).click();
		await page.setViewportSize({ width: 320, height: 680 });
		const label = group.getByText('View route');
		await label.scrollIntoViewIfNeeded();
		const tile = group.locator('[data-media-id]');
		const before = await tile.boundingBox();
		const size = await label.evaluate((el) => getComputedStyle(el).fontSize);
		await label.tap();
		const title = group.getByRole('textbox', { name: 'Title' });
		await expect(title).toBeFocused();
		await expect(title).toHaveCSS('font-size', size);
		const after = await tile.boundingBox();
		expect(Math.abs(before!.width - after!.width)).toBeLessThan(2);
		expect(after!.height).toBe(before!.height);
		await title.fill('On foot');
		await title.press('Enter');
		await button(page, 'Change URL').tap();
		const url = dialog.getByLabel('URL');
		await url.fill('not a link');
		await url.press('Enter');
		await expect(dialog.getByRole('alert')).toBeVisible();
		await url.fill('example.org/walk');
		await url.press('Enter');
		await button(page, 'Preview').click();
		await expect(page.locator('.marquee a').first()).toHaveAttribute(
			'href',
			'https://example.org/walk'
		);
		await expect(page.locator('.marquee a').first()).toHaveText('On foot');
	});
});

test('Marquee edits text in place, pauses and respects reduced motion', async ({ page }) => {
	await add(page, 'Marquee');
	const group = page.getByRole('group', { name: 'marquee editor' });
	await group.getByRole('button', { name: 'Text', exact: true }).click();
	const text = group.getByRole('textbox', { name: 'Text' });
	await text.fill('Next stop: London');
	await text.press('Enter');
	await button(page, 'Preview').click();
	await expect(page.getByText('Next stop: London').first()).toBeVisible();
	const belt = page.locator('.marquee .belt');
	await button(page, 'Pause marquee').click();
	await expect(belt).toHaveCSS('animation-play-state', 'paused');
	await button(page, 'Play marquee').click();
	await expect(belt).toHaveCSS('animation-play-state', 'running');
	await expect.poll(() => page.getByText('Next stop: London').count()).toBeGreaterThan(1);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await expect(page.getByText('Next stop: London')).toHaveCount(1);
	await expect(button(page, 'Pause marquee')).toHaveCount(0);
});
