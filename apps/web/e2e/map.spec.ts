import { expect, test } from '@playwright/test';
import { start } from './fixtures/start.ts';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

test('new map picker follows the site style, page override and reset', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	await page.route('**/*', (route) => {
		const url = new URL(route.request().url());
		if (url.origin !== origin) return route.abort();
		if (url.pathname === '/api/geocoding')
			return route.fulfill({
				json: {
					place: { lat: '52.517', lon: '13.39', zoom: 11, label: 'Berlin, Germany', name: 'Berlin' }
				}
			});
		return route.request().method() === 'GET' ? route.continue() : route.abort();
	});
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	const dialog = page.getByRole('dialog');
	const radio = (name: string) => dialog.getByRole('radio', { name, exact: true });
	async function settings() {
		await b('Site settings').tap();
		await dialog.getByText('Default looks', { exact: true }).tap();
		await dialog.getByRole('combobox', { name: 'Card type' }).selectOption('mapLocation');
	}
	async function checkDefault(name: string) {
		await page.keyboard.press('Escape');
		await page.locator('[data-plus]').tap();
		await b('Map').tap();
		await expect(dialog.getByRole('group', { name: 'Map style' })).toHaveCount(0);
		await dialog.getByRole('textbox', { name: 'City or public place' }).fill('Berlin');
		await b('Find').tap();
		await expect(dialog.getByText('Berlin, Germany')).toBeVisible();
		await expect(radio(name)).toBeChecked();
		await expect(dialog.getByText(/default/i)).toHaveCount(0);
	}
	await page.goto('/edit/try');
	await start(page, 'Grid');
	await settings();
	await radio('Whole site').tap();
	await radio('Standard').tap();
	await checkDefault('Standard');
	await b('Cancel').tap();
	await settings();
	await radio('Watercolor').tap();
	await checkDefault('Watercolor');
	await b('Cancel').tap();
	await settings();
	await b('Use site default').tap();
	await checkDefault('Standard');
	await radio('Watercolor').tap();
	await radio('Standard').tap();
	await b('Add map').tap();
	await b('Edit location').tap();
	await b('Zoom in').tap();
	await b('Done').tap();
	await settings();
	// The edited pin still follows the default: nothing on the page has its own look.
	await expect(dialog.getByText(/own look/)).toHaveCount(0);
	await expect(b('Use site default')).toHaveCount(0);
	await radio('Watercolor').tap();
	await page.keyboard.press('Escape');
	await page.locator('[data-node][aria-label=Map]').tap();
	await b('Edit location').tap();
	await expect(radio('Watercolor')).toBeChecked();
	await expect(page.getByLabel('Pin position')).toContainText('Zoom 12');
	await b('Cancel').tap();
});

test('map searches only on submit, stages the pin and saves one undoable change', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	const requests: string[] = [];
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.route('**/*', (route) => {
		const req = route.request();
		const url = new URL(req.url());
		if (url.href === 'https://tiles.openfreemap.org/styles/liberty')
			return route.fulfill({ json: { version: 8, sources: {}, layers: [] } });
		if (url.origin !== origin) return route.abort();
		if (url.pathname === '/api/geocoding') {
			expect(req.method()).toBe('POST');
			expect(url.search).toBe('');
			const { q } = req.postDataJSON();
			requests.push(q);
			if (q === 'Empty') return route.fulfill({ json: { place: null } });
			if (q === 'Slow') return route.fulfill({ status: 429, json: {} });
			if (q === 'Offline') return route.fulfill({ status: 503, json: {} });
			const place =
				q === 'Berlin'
					? { lat: '52.517', lon: '13.39', zoom: 11 }
					: { lat: '48.86', lon: '2.35', zoom: 12 };
			return route.fulfill({ json: { place: { ...place, label: q, name: q } } });
		}
		return req.method() === 'GET' ? route.continue() : route.abort();
	});
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	const field = page.getByRole('textbox', { name: 'City or public place' });
	const pin = page.getByLabel('Pin position');
	const preview = page.locator('[data-pin-preview]');
	const map = preview.locator('canvas');
	const style = (name: string) => page.getByRole('radio', { name, exact: true });
	await page.goto('/edit/try');
	await start(page, 'Grid');
	await page.locator('[data-plus]').tap();
	await b('Map').tap();
	for (const [text, reason] of [
		['x', 'Enter a city'],
		['Empty', 'No place found'],
		['Slow', 'Too many searches'],
		['Offline', 'unavailable']
	]) {
		await field.fill(text);
		await b('Find').tap();
		await expect(page.getByRole('alert')).toContainText(reason);
		await expect(map).toHaveCount(0);
	}
	await field.fill('Berlin');
	expect(requests).toEqual(['Empty', 'Slow', 'Offline']);
	await field.press('Enter');
	await expect(map).toBeVisible();
	await expect(preview).toHaveAttribute('data-pin-preview', 'watercolor');
	await expect(style('Watercolor')).toBeChecked();
	await expect(pin).toContainText('Zoom 11');
	await b('Zoom in').tap();
	await expect(pin).toContainText('Zoom 12');
	await map.tap({ position: { x: 50, y: 50 } });
	await expect(pin).not.toContainText('52.51700, 13.39000');
	const moved = (await pin.textContent())!;
	await map.press('ArrowRight');
	await expect(pin).not.toHaveText(moved);
	const staged = (await pin.textContent())!;
	await style('Standard').tap();
	await expect(preview).toHaveAttribute('data-pin-preview', 'standard');
	await expect(map).toBeVisible();
	await expect(pin).toHaveText(staged);
	await style('Watercolor').press('Space');
	await expect(preview).toHaveAttribute('data-pin-preview', 'watercolor');
	await expect(style('Watercolor')).toBeChecked();
	await expect(page.getByRole('group', { name: 'Map preview' })).toHaveAccessibleDescription(
		/arrow keys/
	);
	await expect(pin).toHaveText(staged);
	expect(requests).toEqual(['Empty', 'Slow', 'Offline', 'Berlin']);
	await page.getByRole('checkbox', { name: 'Link to Google Maps' }).tap();
	await b('Add map').tap();
	const link = page.locator('a[href^="https://maps.google.com/"]');
	const card = page.locator('[data-node][aria-label=Map]');
	await expect(link).toHaveCount(0);
	await expect(card.getByText('Berlin', { exact: true })).toHaveCount(1);
	await b('Edit location').tap();
	await expect(style('Watercolor')).toBeChecked();
	await style('Standard').tap();
	await expect(pin).toContainText('Zoom 12');
	await field.fill('Paris');
	await expect(b('Done')).toBeDisabled();
	await b('Find').tap();
	await expect(pin).toContainText('48.86000');
	await expect(card.getByText('Paris', { exact: true })).toHaveCount(1);
	await b('Cancel').tap();
	await expect(card.getByText('Berlin', { exact: true })).toHaveCount(1);
	await b('Edit location').tap();
	await expect(style('Watercolor')).toBeChecked();
	await style('Standard').tap();
	await field.fill('Paris');
	await b('Find').tap();
	await expect(pin).toContainText('48.86000');
	await b('Zoom out').tap();
	await expect(pin).toContainText('Zoom 11');
	await page.touchscreen.tap(12, 12);
	await expect(field).toHaveCount(0);
	await expect(card.getByText('Paris', { exact: true })).toHaveCount(1);
	await b('Undo').tap();
	await expect(card.getByText('Berlin', { exact: true })).toHaveCount(1);
	await b('Redo').tap();
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await page.locator('[data-node][aria-label=Map]').tap();
	await expect(field).toHaveCount(0);
	await b('Edit location').tap();
	await expect(pin).toContainText('Zoom 11');
	await expect(style('Standard')).toBeChecked();
	await style('Watercolor').tap();
	await expect(style('Watercolor')).toBeChecked();
	await b('Done').tap();
	await b('Edit location').tap();
	await expect(style('Watercolor')).toBeChecked();
	await b('Cancel').tap();
	await card.getByRole('button', { name: 'Add label' }).tap();
	await card.getByRole('textbox', { name: 'Label' }).fill('Home');
	await card.getByRole('textbox', { name: 'Label' }).press('Enter');
	await expect(card.getByText('Home', { exact: true })).toHaveCount(1);
	await expect(card.getByText('Paris', { exact: true })).toHaveCount(0);
	await b('Preview').tap();
	await expect(
		page.getByText('Home', { exact: true }).filter({ visible: true }).first()
	).toBeVisible();
	await expect(page.getByText('Paris', { exact: true })).toHaveCount(0);
	await expect(link).toHaveAttribute('href', /48.86%2C2.35/);
	expect(errors).toEqual([]);
});
