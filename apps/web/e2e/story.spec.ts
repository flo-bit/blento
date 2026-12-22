import { expect, test, type Page } from '@playwright/test';

import { savedSection } from './fixtures/saved-section.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(150_000);
	const origin = new URL(baseURL!).origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route(
		(url) => /^https?:/.test(url.protocol) && url.origin !== origin,
		(route) => route.abort()
	);
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' ? route.fallback() : route.abort()
	);
	page.on('request', (req) => {
		if (req.method() === 'POST' && !req.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${req.url()}`);
	});
	await page.goto('/edit/try');
	await button(page, 'Start editing: Blank').click({ timeout: 60000 });
});
async function add(page: Page, name: string) {
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await button(page, name).and(page.locator('[data-tile]')).click();
}
async function changeCard(page: Page, side: string) {
	await page.mouse.move(10, 10);
	await page.keyboard.press('Escape');
	await button(page, 'Edit split').click();
	await button(page, `Change ${side} card`).click();
}
async function photo(page: Page) {
	const data = await page.evaluate(() => {
		const c = document.createElement('canvas');
		c.width = 180;
		c.height = 100;
		const ctx = c.getContext('2d')!;
		ctx.fillStyle = '#404080';
		ctx.fillRect(0, 0, 180, 100);
		ctx.fillStyle = '#fbacbc';
		ctx.fillRect(0, 0, 70, 100);
		return c.toDataURL();
	});
	const ready = page.waitForEvent('filechooser');
	await page
		.locator('[data-story]')
		.getByRole('button', { name: 'Add photo', exact: true })
		.click();
	await (
		await ready
	).setFiles({
		name: 'cover.png',
		mimeType: 'image/png',
		buffer: Buffer.from(data.split(',')[1], 'base64')
	});
}

test('hero: pending image, section settings, validated action and Preview', async ({ page }) => {
	await add(page, 'Hero');
	const hero = page.locator('[data-story=hero]');
	await field(page, 'Hero title').pressSequentially('Winter sessions');
	await hero.getByRole('textbox', { name: 'Description' }).fill('Five concerts in Reykjavík.');
	await photo(page);
	await expect(hero.locator('img')).toHaveAttribute('src', /^blob:/);
	await button(page, 'Add button').click();
	await field(page, 'Button text').fill('Book a seat');
	await field(page, 'URL').fill('javascript:alert(0)');
	const save = page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true });
	await save.click();
	await expect(page.getByRole('alert')).toContainText('valid address');
	await field(page, 'URL').fill('example.org/tickets');
	await save.click();
	await hero.getByRole('button', { name: 'Edit image' }).click({ position: { x: 16, y: 80 } });
	const imageTools = page.getByRole('dialog', { name: 'Edit image' });
	await expect(imageTools.getByRole('button', { name: 'Replace' })).toBeVisible();
	await expect(imageTools.getByLabel('Alt text')).toHaveCount(0);
	await imageTools.getByRole('button', { name: 'Crop' }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.getByRole('slider', { name: 'Zoom' }).fill('175');
	await button(page, 'Reposition image').press('ArrowLeft');
	await expect(hero.locator('img')).not.toHaveCSS('object-position', '50% 50%');
	await button(page, 'Done').click();
	await page.keyboard.press('Escape');
	await button(page, 'Edit hero').click();
	await button(page, 'Bottom left').click();
	await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveCount(0);
	await page.getByRole('combobox', { name: 'Height', exact: true }).selectOption('compact');
	await page.keyboard.press('Escape');
	await button(page, 'Undo').click();
	await expect(hero.locator('[data-height]')).toHaveAttribute('data-height', 'regular');
	await button(page, 'Redo').click();
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(hero.locator('img')).toHaveAttribute('src', /^blob:/, { timeout: 60000 });
	await button(page, 'Preview').click();
	await expect(hero.getByRole('heading')).toHaveText('Winter sessions');
	await expect(hero.locator('img')).toHaveAttribute('src', /^blob:/);
	await expect(hero.locator('[data-placement=end][data-height=compact]')).toHaveCount(1);
	await expect(hero.locator('img')).toHaveAttribute('style', /--crop-scale/);
	await expect(hero.getByRole('link')).toHaveAttribute('href', 'https://example.org/tickets');
	await expect(hero.getByRole('button')).toHaveCount(0);
	await page.getByRole('radio', { name: 'Phone' }).click();
	await expect(hero.getByRole('heading')).toBeVisible();
});

test('split: independent cards, divider, swap and phone order survive Preview and reload', async ({
	page
}, info) => {
	await add(page, 'Split');
	const split = page.locator('[data-story=split]');
	await expect(split.getByRole('button', { name: /Change .* card/ })).toHaveCount(0);
	const choose = async (side: string, name: string) => {
		await changeCard(page, side);
		await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
	};
	await field(page, 'Split title').fill('Studio hours');
	await choose('left', 'Clock');
	await expect(split.locator('[data-node]')).toHaveCount(1);
	await expect(field(page, 'Split title')).toHaveValue('Studio hours');
	await split.getByLabel('Description').fill('Visit on Fridays');
	await choose('right', 'Link');
	await page.keyboard.press('Escape');
	await expect(split.getByLabel('Description')).toHaveValue('Visit on Fridays');
	await choose('right', 'Button');
	const dialog = page.getByRole('dialog');
	await dialog.getByLabel('URL').fill('https://example.org/studio');
	await dialog.getByRole('textbox').last().fill('Book a visit');
	await dialog.getByRole('button', { name: 'Add button', exact: true }).click();
	await expect(split.locator('[data-node]')).toHaveCount(2);
	await button(page, 'Undo').click();
	await expect(split.getByLabel('Description')).toHaveValue('Visit on Fridays');
	await button(page, 'Redo').click();
	const media = split.locator('[data-split-side=media]');
	const copy = split.locator('[data-split-side=copy]');
	const before = (await media.boundingBox())!.width;
	await split.getByRole('slider', { name: 'Column width' }).press('ArrowRight');
	await expect.poll(async () => (await media.boundingBox())!.width).toBeGreaterThan(before);
	await button(page, 'More actions for Split').click();
	await page.getByRole('menuitem', { name: 'Swap sides' }).click();
	await expect
		.poll(async () => (await media.boundingBox())!.x > (await copy.boundingBox())!.x)
		.toBe(true);
	await split.hover();
	await page.screenshot({ path: info.outputPath('desktop.png') });
	await page.getByRole('radio', { name: 'Phone' }).click();
	await button(page, 'More actions for Split').click();
	await page.getByRole('menuitem', { name: 'Swap phone order' }).click();
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await page.setViewportSize({ width: 320, height: 780 });
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(split.locator('[data-node]')).toHaveCount(2);
	await split.scrollIntoViewIfNeeded();
	await page.screenshot({ path: info.outputPath('phone.png') });
	await button(page, 'Edit split').click();
	await expect(page.getByText('Panel color', { exact: true })).toHaveCount(0);
	await expect(button(page, 'Change top card')).toContainText('Button');
	await expect(button(page, 'Change bottom card')).toContainText('Clock');
	await page.screenshot({ path: info.outputPath('settings.png') });
	for (const name of ['Change top card', 'Change bottom card']) {
		const trigger = button(page, name);
		await trigger.click({ trial: true });
		expect(
			await trigger.evaluate((el) => {
				const r = el.getBoundingClientRect();
				return [r.left + 10, r.right - 10].every((x) =>
					el.contains(document.elementFromPoint(x, r.top + r.height / 2))
				);
			})
		).toBe(true);
	}
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await expect(split.getByRole('link', { name: 'Book a visit' })).toHaveAttribute(
		'href',
		'https://example.org/studio'
	);
	await expect
		.poll(async () => (await media.boundingBox())!.y > (await copy.boundingBox())!.y)
		.toBe(true);
	await expect(split.getByRole('button', { name: /Change .* card/ })).toHaveCount(0);
	expect(await split.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
});

test('split: a narrow desktop stack swaps the visible order and keeps wide sides', async ({
	page
}) => {
	await add(page, 'Split');
	const grip = button(page, 'Resize Split section from right');
	const split = page.locator('[data-story=split]');
	const media = split.locator('[data-split-side=media]');
	const copy = split.locator('[data-split-side=copy]');
	await grip.press('Home');
	const checkSide = async (side: string, content: string) => {
		await button(page, 'Edit split').click();
		await expect(button(page, `Change ${side} card`)).toContainText(content);
		await page.keyboard.press('Escape');
	};
	await checkSide('top', 'Photo panel');
	await button(page, 'More actions for Split').click();
	await page.getByRole('menuitem', { name: 'Swap stack order' }).click();
	await checkSide('top', 'Title & buttons');
	await expect
		.poll(async () => (await copy.boundingBox())!.y < (await media.boundingBox())!.y)
		.toBe(true);
	await grip.press('ArrowRight');
	await checkSide('left', 'Photo panel');
	await expect
		.poll(async () => (await media.boundingBox())!.x < (await copy.boundingBox())!.x)
		.toBe(true);
});

test('split: two uploaded cards keep independent crops and one Undo restores a replaced photo', async ({
	page
}, info) => {
	await add(page, 'Split');
	const split = page.locator('[data-story=split]');
	const upload = async (side: string) => {
		await changeCard(page, side);
		const ready = page.waitForEvent('filechooser');
		await page.getByRole('dialog').getByRole('button', { name: 'Image', exact: true }).click();
		const data = await page.evaluate(() => {
			const c = document.createElement('canvas');
			c.width = 400;
			c.height = 290;
			const ctx = c.getContext('2d')!;
			ctx.fillStyle = '#885522';
			ctx.fillRect(0, 0, 400, 290);
			return c.toDataURL();
		});
		await (
			await ready
		).setFiles({
			name: `${side}.png`,
			mimeType: 'image/png',
			buffer: Buffer.from(data.split(',')[1], 'base64')
		});
	};
	await upload('left');
	await expect(split.locator('img')).toHaveCount(1);
	await upload('right');
	await expect(split.locator('img')).toHaveCount(2);
	const right = split.locator('[data-split-side=copy]');
	await right.getByRole('button', { name: 'Edit image' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Crop', exact: true }).click();
	await page.getByRole('slider', { name: 'Zoom' }).fill('175');
	await button(page, 'Done').click();
	await changeCard(page, 'left');
	await button(page, 'Clock').click();
	await expect(split.locator('img')).toHaveCount(1);
	await button(page, 'Undo').click();
	await expect(split.locator('img')).toHaveCount(2);
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await expect(split.locator('img')).toHaveCount(2);
	await split.hover();
	await page.screenshot({ path: info.outputPath('photos.png') });
	await button(page, 'Preview').click();
	await expect(right.locator('img')).toHaveCSS('transform', 'matrix(1.75, 0, 0, 1.75, 0, 0)');
	await expect(split.locator('[data-split-side=media] img')).not.toHaveCSS(
		'transform',
		'matrix(1.75, 0, 0, 1.75, 0, 0)'
	);
});

test('split: edit two texts inline, then replace one with a live card', async ({ page }) => {
	await add(page, 'Split');
	const split = page.locator('[data-story=split]');
	for (const side of ['left', 'right']) {
		await changeCard(page, side);
		await page.getByRole('dialog').getByRole('button', { name: 'Text', exact: true }).click();
		const text = split.locator('[contenteditable=true]');
		await expect(text).toBeFocused();
		await text.fill(`On the ${side}`);
		await changeCard(page, side);
		await page.keyboard.press('Escape');
		await expect(split.getByText(`On the ${side}`)).toBeVisible();
	}
	await changeCard(page, 'right');
	const url = 'https://journal.example/rss';
	await page.route('**/api/article-discovery?*', (route) =>
		route.fulfill({ json: { kind: 'feed', url, feed: url } })
	);
	await page.route('**/*getRssFeed?*', (route) =>
		route.fulfill({ json: { feed: { url }, items: [] } })
	);
	await button(page, 'Articles').click();
	await page.getByLabel('Article, blog, feed or Atmosphere handle').fill(url);
	await button(page, 'Find').click();
	await button(page, 'Recent articles').click();
	await expect(split.getByRole('button', { name: /^Edit source: RSS feed/ })).toBeVisible();
	await expect(split.getByText('On the left')).toBeVisible();
	await button(page, 'Undo').click();
	await button(page, 'Preview').click();
	for (const side of ['left', 'right'])
		await expect(split.getByText(`On the ${side}`)).toBeVisible();
});

test('split: photo, alt text, responsive ordering and undo remove', async ({ page }) => {
	await add(page, 'Split');
	await field(page, 'Split title').fill('At the studio');
	await button(page, 'Add button').click();
	await field(page, 'Button text').fill('On GitHub');
	await field(page, 'URL').fill('github.com/example');
	await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
	await photo(page);
	await button(page, 'Edit image').click();
	await page.getByRole('dialog').getByRole('button', { name: 'Crop', exact: true }).click();
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await page.getByRole('slider', { name: 'Zoom' }).fill('200');
	const view = button(page, 'Reposition image');
	await view.hover();
	const r = (await view.boundingBox())!;
	await page.mouse.down();
	await page.mouse.move(r.x + r.width * 0.2, r.y + r.height * 0.3, { steps: 8 });
	await page.mouse.up();
	const img = page.locator('[data-story=split] img');
	await expect(img).not.toHaveCSS('object-position', '50% 50%');
	const position = await img.evaluate((el) => getComputedStyle(el).objectPosition);
	await button(page, 'Done').click();
	await button(page, 'Edit split').click();
	await field(page, 'Alt text').fill('Two color swatches');
	await page.getByRole('radio', { name: 'Right', exact: true }).click();
	await page.getByRole('radio', { name: 'Photo first', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Remove photo' }).click();
	await page.keyboard.press('Escape');
	const split = page.locator('[data-story=split]');
	await expect(split.locator('img')).toHaveCount(0);
	await button(page, 'Undo').click();
	await button(page, 'Preview').click();
	const image = split.getByRole('img', { name: 'Two color swatches' });
	await expect(image).toBeVisible();
	await expect(image).toHaveCSS('object-position', position);
	await expect(image).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await expect(split.getByRole('link', { name: 'On GitHub' }).locator('svg path')).toHaveCount(1);
	const heading = split.getByRole('heading');
	expect((await image.boundingBox())!.x).toBeGreaterThan((await heading.boundingBox())!.x);
	await page.getByRole('radio', { name: 'Phone' }).click();
	await expect
		.poll(async () => (await image.boundingBox())!.y < (await heading.boundingBox())!.y)
		.toBe(true);
});

test('accordion and timeline keep editable groups together through reorder, undo, reload and Preview', async ({
	page
}) => {
	await add(page, 'Accordion');
	await field(page, 'Question').fill('Where?');
	await field(page, 'Answer').fill('The old library');
	await button(page, 'Add question').click();
	await field(page, 'Question').last().fill('When?');
	await field(page, 'Answer').last().fill('At noon');
	await button(page, 'Move question').last().press('ArrowUp');
	await expect(field(page, 'Question').first()).toHaveValue('When?');
	await button(page, 'Remove question').last().click();
	await button(page, 'Undo').click();
	await expect(field(page, 'Question')).toHaveCount(2);
	await savedSection(page, 'timeline');
	await field(page, 'Date').fill('2019');
	await field(page, 'Milestone').fill('Opened');
	await field(page, 'Details').fill('At the library');
	await page.locator('[data-story=timeline]').getByRole('button', { name: 'Add link' }).click();
	await field(page, 'Link text').fill('Read more');
	await field(page, 'URL').fill('example.org');
	await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
	await button(page, 'Add milestone').click();
	await expect(field(page, 'Date').last()).toBeFocused();
	await field(page, 'Milestone').last().fill('Second edition');
	await expect(field(page, 'Milestone').last()).toHaveValue('Second edition');
	await button(page, 'Move milestone').last().press('ArrowUp');
	await expect(field(page, 'Milestone').first()).toHaveValue('Second edition');
	await expect(field(page, 'Date').last()).toHaveValue('2019');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(field(page, 'Milestone').first()).toHaveValue('Second edition', { timeout: 60000 });
	await button(page, 'Preview').click();
	const entries = page.locator('[data-story=timeline] li');
	await expect(entries.last().getByRole('link')).toHaveAttribute(
		'href',
		/^https:\/\/example.org\/?$/
	);
	await expect(page.getByText('At noon')).not.toBeVisible();
	await page.getByText('When?', { exact: true }).click();
	await expect(page.getByText('At noon')).toBeVisible();
	await page.setViewportSize({ width: 320, height: 780 });
	for (const row of await page.locator('[data-story]').all())
		expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test.describe('small screen', () => {
	test.use({
		viewport: { width: 320, height: 740 },
		hasTouch: true,
		isMobile: true,
		colorScheme: 'dark'
	});
	test('phone Preview wraps a contact address and uses the published profile fallback', async ({
		page
	}) => {
		await field(page, 'Site name').fill('West Light');
		const bio = 'Portraits: bookings@westlightphotography.example';
		await field(page, 'Description').fill(bio);
		await button(page, 'Preview').tap();
		const profile = page.locator('[data-profile]');
		await expect(profile.locator('.profile-avatar svg')).toBeVisible();
		await expect(profile.locator('.profile-avatar')).toHaveCSS('width', '128px');
		const description = profile.getByText(bio);
		await expect(description).toBeVisible();
		expect(await description.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	});
	test('an inline question stays above a simulated phone keyboard without chasing pinch zoom', async ({
		page
	}) => {
		await page.setViewportSize({ width: 320, height: 568 });
		await add(page, 'Accordion');
		await field(page, 'Question').fill('Where do we meet?');
		await field(page, 'Answer').fill('Upstairs at the old library.');
		await button(page, 'Add question').tap();
		const next = field(page, 'Question').last();
		await expect(next).toBeFocused();
		const bottom = () => next.evaluate((el) => el.getBoundingClientRect().bottom);
		const resize = (scale: number) =>
			page.evaluate(async (scale) => {
				const viewport = window.visualViewport!;
				Object.defineProperties(viewport, {
					height: { configurable: true, value: 310 },
					scale: { configurable: true, value: scale }
				});
				viewport.dispatchEvent(new Event('resize'));
				await new Promise(requestAnimationFrame);
			}, scale);
		await resize(1.5);
		expect(await bottom()).toBeGreaterThan(310);
		await resize(1);
		await expect.poll(bottom).toBeLessThan(310);
		await page.keyboard.type('How much?');
		await expect(next).toHaveValue('How much?');
	});
	test('Split: touch swaps the stack and restores the title group in one edit', async ({
		page
	}, info) => {
		await add(page, 'Split');
		await button(page, 'Edit split').tap();
		await button(page, 'Change bottom card').tap();
		await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).tap();
		const split = page.locator('[data-story=split]');
		await expect(split.getByRole('button', { name: 'Clock', exact: true })).toBeVisible();
		await button(page, 'More actions for Split').tap();
		await page.getByRole('menuitem', { name: 'Swap phone order' }).tap();
		await split.scrollIntoViewIfNeeded();
		await page.screenshot({ path: info.outputPath('touch.png') });
		await button(page, 'Edit split').tap();
		await button(page, 'Change top card').tap();
		await button(page, 'Title & buttons').tap();
		await expect(field(page, 'Split title')).toBeVisible();
		await button(page, 'Undo').tap();
		await expect(split.getByRole('button', { name: 'Clock', exact: true })).toBeVisible();
	});
	test('pinch and pan Split and Gallery photos on a narrow portfolio page', async ({
		page
	}, info) => {
		const touch = await page.context().newCDPSession(page);
		for (const kind of ['Split', 'Gallery']) {
			await add(page, kind);
			const section =
				kind === 'Split'
					? page.locator('[data-story=split]')
					: page.getByRole('group', { name: 'gallery editor' });
			if (kind === 'Split') await photo(page);
			else {
				await section.getByLabel('Upload images').setInputFiles('static/home/corgi.webp');
			}
			const image = section.locator(kind === 'Gallery' ? 'img[data-photo]' : 'img');
			await image.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
			await section.getByRole('button', { name: 'Edit image' }).tap();
			if (kind === 'Split') {
				await button(page, 'Close dialog').tap();
				await image.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
				const toggle = section.getByRole('button', { name: 'Crop image' });
				const before = await toggle.boundingBox();
				await toggle.tap();
				expect(await button(page, 'Done').boundingBox()).toEqual(before);
				await expect(button(page, 'Replace photo')).toBeHidden();
			} else {
				await page
					.getByRole('dialog', { name: 'Edit image' })
					.getByRole('button', { name: 'Crop' })
					.tap();
			}
			const frame = button(page, 'Reposition image');
			const box = (await frame.boundingBox())!;
			const x = box.x + box.width / 2,
				y = box.y + box.height / 2;
			await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
			const zoom = page.getByRole('slider', { name: 'Zoom' });
			const slider = (await zoom.boundingBox())!;
			if (kind === 'Gallery') {
				const done = (await button(page, 'Done').boundingBox())!;
				expect(done.y).toBe(slider.y);
				expect(done.x).toBeGreaterThan(slider.x + slider.width);
				expect(done.x + done.width).toBeLessThanOrEqual(box.x + box.width);
			}
			expect(slider.y).toBeGreaterThan(box.y);
			expect(slider.y + slider.height).toBeLessThan(box.y + box.height);
			await zoom.tap();
			await expect(zoom).not.toHaveValue('100');
			await button(page, 'Reset').tap();
			await expect(zoom).toHaveValue('100');
			for (const d of [20, 30, 40])
				await touch.send('Input.dispatchTouchEvent', {
					type: d === 20 ? 'touchStart' : 'touchMove',
					touchPoints: [
						{ x: x - d, y, id: 1 },
						{ x: x + d, y, id: 2 }
					]
				});
			await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveValue('200');
			for (const dx of [0, 15, 35])
				await touch.send('Input.dispatchTouchEvent', {
					type: dx ? 'touchMove' : 'touchStart',
					touchPoints: [{ x: x + dx, y }]
				});
			await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await expect(image).not.toHaveCSS('object-position', '50% 50%');
			await page.screenshot({ path: info.outputPath(`${kind}-crop.png`) });
			await button(page, 'Done').tap();
			await expect(image).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
		}
		await button(page, 'Preview').tap();
		await expect(page.locator('main img.atmo-framed-image')).toHaveCount(2);
	});
	test('a narrow hero wraps long words and keeps its link editable by touch', async ({ page }) => {
		await add(page, 'Hero');
		const hero = page.locator('[data-story=hero]');
		const title = field(page, 'Hero title');
		await title.tap();
		await title.fill('Nightfall'.repeat(5));
		await hero.getByRole('button', { name: 'Add button' }).tap();
		await field(page, 'Button text').fill('Visit');
		await field(page, 'URL').fill('example.org');
		await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).tap();
		const action = field(page, 'Edit button text');
		const before = await action.boundingBox();
		await action.tap();
		await expect(action).toBeFocused();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(await action.boundingBox()).toEqual(before);
		await action.fill('Join us');
		await hero.getByRole('button', { name: 'Change URL' }).tap();
		await field(page, 'URL').fill('example.org/join');
		await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).tap();
		await expect(action).toHaveValue('Join us');
		await button(page, 'Preview').tap();
		await expect(hero.getByRole('link', { name: 'Join us' })).toHaveAttribute(
			'href',
			'https://example.org/join'
		);
		expect(await hero.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});
});
