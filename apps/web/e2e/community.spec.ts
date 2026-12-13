import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function section(page: Page, name: string) {
	await button(page, 'Add').click();
	await button(page, 'Sections').click();
	const panel = page.getByRole('dialog');
	await panel.getByRole('searchbox', { name: 'Search sections' }).fill(name);
	await panel.getByRole('button', { name, exact: true }).click();
}

test.beforeEach(async ({ page, baseURL }) => {
	test.setTimeout(120000);
	const origin = new URL(baseURL ?? 'http://127.0.0.1:5199').origin;
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const r = route.request(),
			url = new URL(r.url());
		if ((/^https?:/.test(url.protocol) && url.origin !== origin) || r.method() !== 'GET')
			return route.abort();
		return route.continue();
	});
	await page.goto(`${origin}/edit/try`);
	await button(page, 'Start editing').click({ timeout: 60000 });
	await button(page, 'Structure').click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await button(page, 'Structure').click();
});

test('neighbors and ring use portable links and keep their order after reload', async ({
	page
}) => {
	await section(page, 'Neighbors');
	for (const [name, url] of [
		['Rowan', 'rowan.example'],
		['Ash', '@ash.example']
	]) {
		await button(page, 'Add a neighbor').click();
		const address = page.getByLabel('Website or @handle');
		await expect(address).toBeFocused();
		await address.fill(url);
		await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
		const note = page.getByLabel('Note', { exact: true });
		await note.click();
		await note.fill(`Art by ${name}`);
		await expect(note).toHaveValue(`Art by ${name}`);
		if (name === 'Ash')
			await page.getByLabel('Neighbor picture').setInputFiles({
				name: 'portrait.png',
				mimeType: 'image/png',
				buffer: Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
					'base64'
				)
			});
		await button(page, 'Add neighbor').click();
	}
	const neighbor = page.locator('[data-community=neighbors]');
	await button(page, 'Crop image').click();
	await page.getByRole('slider', { name: 'Zoom' }).fill('200');
	await button(page, 'Reposition image').press('ArrowDown');
	await button(page, 'Done').click();
	await expect(neighbor.locator('img')).not.toHaveCSS('object-position', '50% 50%');
	const name = neighbor.getByLabel('Neighbor name').last();
	await expect(name).toHaveValue('Ash');
	await name.click();
	await name.fill('');
	await name.pressSequentially('Ash Lee');
	await expect(name).toHaveValue('Ash Lee');
	await neighbor.getByLabel('Note', { exact: true }).last().fill('Art by Ash Lee');
	await button(page, 'Move neighbor').last().press('ArrowLeft');
	await expect(button(page, 'Move neighbor').first()).toBeFocused();
	await button(page, 'Edit Ash Lee').click();
	await button(page, 'Save').click();
	await button(page, 'Neighbors, section settings').click();
	await page.getByRole('combobox', { name: 'Layout', exact: true }).selectOption('scraps');
	await page.keyboard.press('Escape');
	await section(page, 'Webring');
	await page.getByLabel('Ring name').fill('Studio circle');
	for (const url of ['next.example', 'previous.example']) {
		await button(page, 'Add a site').click();
		await page.getByLabel('Website or @handle').fill(url);
		await button(page, 'Add site').click();
	}
	const ring = page.locator('[data-community=webring]');
	const grips = button(page, 'Move site');
	await grips.first().dragTo(grips.last());
	await expect(ring.getByLabel('Ring site name').first()).toHaveValue('previous.example');
	await button(page, 'Remove site').first().click();
	await expect(ring.getByLabel('Ring site name')).toHaveCount(1);
	await button(page, 'Undo').click();
	await button(page, 'Undo').click();
	await expect(ring.getByLabel('Ring site name').first()).toHaveValue('next.example');
	await page.setViewportSize({ width: 320, height: 850 });
	const site = ring.getByLabel('Ring site name', { exact: true }).first();
	await site.click();
	await site.fill('Next studio');
	for (const block of [neighbor, ring]) {
		await block.screenshot({
			path: test.info().outputPath(`${await block.getAttribute('data-community')}-narrow.png`)
		});
		expect(await block.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
	}
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(button(page, 'Edit Ash Lee').locator('img')).toBeVisible({ timeout: 45000 });
	await page
		.locator('[data-community=neighbors]')
		.screenshot({ path: test.info().outputPath('neighbors.png') });
	await button(page, 'Preview').click();
	await expect(page.getByText('Studio circle')).toBeVisible();
	await expect(page.locator('.portrait img')).toHaveCSS('transform', 'matrix(2, 0, 0, 2, 0, 0)');
	await expect(page.getByRole('link', { name: 'Next studio' })).toHaveAttribute(
		'href',
		'https://next.example/'
	);
	await expect(page.getByRole('link', { name: /Art by Ash Lee/ })).toHaveAttribute(
		'href',
		'https://bsky.app/profile/ash.example'
	);
	await expect(page.getByRole('link', { name: /Random neighbor/ })).toBeVisible();
	await expect(page.getByRole('link', { name: /Previous/ })).toHaveAttribute(
		'href',
		'https://previous.example/'
	);
	await expect(page.getByRole('link', { name: /Next →/ })).toHaveAttribute(
		'href',
		'https://next.example/'
	);
});

test('a hand-painted website button exports at native resolution and persists', async ({
	page
}) => {
	await page.evaluate(() => {
		let contents = '';
		Object.defineProperty(navigator, 'clipboard', {
			value: {
				writeText: async (text: string) => {
					contents = text;
				},
				readText: async () => contents
			}
		});
	});
	await section(page, 'Website buttons');
	await button(page, 'Make an 88 × 31 button').click();
	await page.getByLabel('Button label').fill('Me & You');
	await page.getByLabel('Website or @handle').fill('studio.example');
	await button(page, 'Use Love mail style').click();
	await button(page, 'Pixel 1, 1').click();
	await expect(button(page, 'Pixel 1, 1')).toHaveAttribute('aria-pressed', 'true');
	await page
		.locator('[data-community=buttons]')
		.screenshot({ path: test.info().outputPath('designer.png') });
	const pending = page.waitForEvent('download', { timeout: 10000 });
	await button(page, 'Save PNG').click();
	const download = await pending;
	const png = await readFile(await download.path());
	expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([88, 31]);
	await button(page, 'Copy HTML').click();
	await expect(page.getByText('HTML copied. The image is included.')).toBeVisible();
	const html = await page.evaluate(() => navigator.clipboard.readText());
	expect(html).toContain('alt="Me &amp; You"');
	expect(html).toContain('data:image/png;base64,');
	await button(page, 'Add button').click();
	await page.setViewportSize({ width: 320, height: 850 });
	const label = page.getByLabel('Button label');
	await label.click();
	await label.fill('You & Me');
	await page
		.locator('[data-community=buttons]')
		.screenshot({ path: test.info().outputPath('label-narrow.png') });
	await label.press('Enter');
	await expect(page.getByRole('img', { name: 'You & Me' })).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await button(page, 'Edit You & Me').click();
	await expect(button(page, 'Pixel 1, 1')).toHaveAttribute('aria-pressed', 'true');
	await page.setViewportSize({ width: 320, height: 850 });
	const editor = page.locator('[data-community=buttons]');
	await editor.screenshot({ path: test.info().outputPath('designer-narrow.png') });
	expect(await editor.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
	await page.setViewportSize({ width: 1280, height: 720 });
	await button(page, 'Cancel').click();
	await button(page, 'Preview').click();
	await expect(page.getByRole('link', { name: 'You & Me' })).toHaveAttribute(
		'href',
		'https://studio.example/'
	);
});

test('Now and guestbook store a personal update and an existing post without writing', async ({
	page
}) => {
	await section(page, 'Now');
	await button(page, '+ Reading').click();
	await page.setViewportSize({ width: 320, height: 850 });
	await page.getByLabel('Topic', { exact: true }).fill('Currently reading');
	await page.getByLabel('Update', { exact: true }).fill('The Dispossessed');
	await page
		.locator('[data-community=now]')
		.screenshot({ path: test.info().outputPath('now-narrow.png') });
	await page.setViewportSize({ width: 1280, height: 720 });
	await section(page, 'Guestbook');
	await page
		.getByLabel('Bluesky post URL')
		.fill('https://bsky.app/profile/reader.example/post/3kabc');
	await button(page, 'Use post').click();
	await expect(page.locator('[data-community=guestbook]')).toContainText(
		'reader.example/post/3kabc'
	);
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(page.getByLabel('Update', { exact: true })).toHaveValue('The Dispossessed', {
		timeout: 45000
	});
	await button(page, 'Preview').click();
	await expect(page.getByText('Currently reading')).toBeVisible();
	await expect(page.getByText('The Dispossessed')).toBeVisible();
	await expect(page.getByRole('link', { name: /Add a comment on Bluesky/ })).toHaveAttribute(
		'href',
		'https://bsky.app/profile/reader.example/post/3kabc'
	);
});
