import { expect, test, type Page } from '@playwright/test';
import { start } from './fixtures/start.ts';

// Hold the last file read after real compression. Release in a chosen order, without timers.
type Controlled = Window & { reads?: Array<() => Promise<void>> };
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const image = (page: Page) => page.locator('.link-card img.object-cover');
async function release(page: Page, index: number) {
	await page.evaluate((i) => (window as Controlled).reads![i](), index);
}
async function replace(page: Page, width: number, index: number, picker = false) {
	const data = await page.evaluate((width) => {
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = 10;
		return canvas.toDataURL();
	}, width);
	if (picker) {
		await button(page, 'Edit image').click();
		const chooser = page.waitForEvent('filechooser');
		await button(page, 'Replace').click();
		await (
			await chooser
		).setFiles({
			name: 'new.png',
			mimeType: 'image/png',
			buffer: Buffer.from(data.split(',')[1], 'base64')
		});
	} else {
		await button(page, 'Edit image').evaluate((target, url) => {
			const bytes = Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
			const transfer = new DataTransfer();
			transfer.items.add(new File([bytes], 'new.png', { type: 'image/png' }));
			target.dispatchEvent(
				new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer })
			);
		}, data);
	}
	await expect
		.poll(() => page.evaluate(() => (window as Controlled).reads!.length))
		.toBe(index + 1);
}

test.beforeEach(async ({ page, baseURL }) => {
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) =>
		route.request().method() === 'GET' &&
		new URL(route.request().url()).origin === new URL(baseURL!).origin
			? route.continue()
			: route.abort()
	);
	await page.goto('/edit/try');
	await expect(page.locator('#switcher-layout[data-ready]')).toBeVisible({ timeout: 60_000 });
	await start(page, 'Grid');
	page.setDefaultTimeout(7500);
	await button(page, 'Add content').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Link', exact: true }).click();
	await dialog.getByLabel('URL').fill('example.com');
	await dialog.getByLabel('Title').fill('Photos');
	await dialog.getByRole('button', { name: 'Add link' }).click();
	await page.locator('[data-node] [data-settings-button]').click();
	const chooser = page.waitForEvent('filechooser');
	await button(page, 'Add preview image').click();
	await (await chooser).setFiles('static/home/up.webp');
	await expect(image(page)).toBeAttached();
	await page.keyboard.press('Escape');
	const card = page.locator('[data-node][aria-label=Link]');
	for (let i = 0; i < 4; i++) await card.press('Shift+ArrowDown');
	await expect(button(page, 'Edit image')).toBeVisible();
	await page.evaluate(() => {
		const reads = ((window as Controlled).reads = [] as Array<() => Promise<void>>);
		const read = FileReader.prototype.readAsDataURL;
		FileReader.prototype.readAsDataURL = function (blob) {
			if (blob instanceof File || !blob.type.startsWith('image/')) return read.call(this, blob);
			reads.push(
				() =>
					new Promise<void>((resolve) => {
						this.addEventListener('loadend', () => requestAnimationFrame(() => resolve()), {
							once: true
						});
						read.call(this, blob);
					})
			);
		};
	});
});

test('link replacements use the latest drop or picker, not completion order', async ({ page }) => {
	const previous = await image(page).getAttribute('src');
	await replace(page, 11, 0);
	await replace(page, 12, 1);
	await release(page, 0);
	expect(await image(page).getAttribute('src')).toBe(previous);
	await release(page, 1);
	await expect(image(page)).toHaveJSProperty('naturalWidth', 12);
	await replace(page, 13, 2);
	await replace(page, 14, 3, true);
	await release(page, 3);
	await release(page, 2);
	await expect(image(page)).toHaveJSProperty('naturalWidth', 14);
	await button(page, 'Undo').click();
	await expect(image(page)).toHaveJSProperty('naturalWidth', 12);
	await button(page, 'Undo').click();
	await expect(image(page)).toHaveAttribute('src', previous!);
	await expect(page.locator('.link-title')).toHaveText('Photos');
});

test('URL changes, undo and Preview retire pending link images', async ({ page }) => {
	const previous = await image(page).getAttribute('src');
	await replace(page, 15, 0, true);
	await button(page, 'Change URL').click();
	const url = page.getByRole('dialog').getByLabel('URL');
	await url.fill('example.org/new');
	await url.press('Enter');
	await release(page, 0);
	await expect(image(page)).toHaveAttribute('src', previous!);
	await replace(page, 16, 1);
	await button(page, 'Undo').click();
	await button(page, 'Redo').click();
	await release(page, 1);
	await expect(image(page)).toHaveAttribute('src', previous!);
	await replace(page, 17, 2);
	await button(page, 'Preview').click();
	await release(page, 2);
	await expect(page.locator('.card img.object-cover')).toHaveAttribute('src', previous!);
});
