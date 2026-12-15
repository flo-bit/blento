import { expect, test } from '@playwright/test';

test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });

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
	const map = page.locator('[data-pin-preview] canvas');
	await page.goto('/edit/try');
	await b('Start editing').tap();
	await b('Add a card').tap();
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
	await expect(pin).toContainText('Zoom 11');
	await b('Zoom in').tap();
	await expect(pin).toContainText('Zoom 12');
	await map.tap({ position: { x: 50, y: 50 } });
	await expect(pin).not.toContainText('52.51700, 13.39000');
	const moved = await pin.innerText();
	await map.press('ArrowRight');
	await expect(pin).not.toHaveText(moved);
	await page.getByRole('checkbox', { name: 'Open Google Maps on click' }).tap();
	await b('Add map').tap();
	const link = page.locator('a[href^="https://maps.google.com/"]');
	await expect(link).toHaveCount(1);
	const saved = await link.getAttribute('href');
	await b('Change location').tap();
	await expect(pin).toContainText('Zoom 12');
	await field.fill('Paris');
	await expect(b('Save location')).toBeDisabled();
	await b('Find').tap();
	await expect(pin).toContainText('48.86000');
	await b('Cancel').tap();
	await expect(link).toHaveAttribute('href', saved!);
	await b('Change location').tap();
	await field.fill('Paris');
	await b('Find').tap();
	await expect(pin).toContainText('48.86000');
	await b('Zoom out').tap();
	await b('Save location').tap();
	await expect(link).toHaveAttribute('href', /48.86%2C2.35/);
	await b('Undo').tap();
	await expect(link).toHaveAttribute('href', saved!);
	await b('Redo').tap();
	await page.locator('[data-guest-draft=saved]').waitFor();
	await page.reload();
	await b('Change location').tap();
	await expect(pin).toContainText('Zoom 11');
	await b('Cancel').tap();
	await b('Preview').tap();
	await expect(link).toHaveAttribute('href', /48.86%2C2.35/);
	expect(errors).toEqual([]);
});
