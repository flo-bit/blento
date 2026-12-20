import { expect, test } from '@playwright/test';

test.skip(!!process.env.E2E_PDS, 'Local fictional owner only.');

test('Publish includes Add map, Done, click-away and Settings before capture finishes', async ({
	page,
	baseURL
}) => {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const errors: string[] = [];
	const writes: unknown[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	await page.exposeFunction('saveMapRecord', (record: unknown) => writes.push(record));
	await page.routeWebSocket(/.*/, () => {});
	const places = [
		{ lat: '52.517', lon: '13.39', zoom: 11, name: 'Berlin' },
		{ lat: '48.86', lon: '2.35', zoom: 12, name: 'Paris' },
		{ lat: '51.5', lon: '-0.12', zoom: 10, name: 'London' },
		{ lat: '48.2', lon: '16.37', zoom: 9, name: 'Vienna' }
	];
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (url.origin !== origin) return route.abort();
		const js = (body: string) => route.fulfill({ contentType: 'text/javascript', body });
		if (url.pathname === '/api/geocoding') {
			const place = places.find(({ name }) => name === request.postDataJSON().q)!;
			return route.fulfill({ json: { place: { ...place, label: place.name } } });
		}
		if (request.method() !== 'GET') return route.abort();
		if (url.pathname === '/src/routes/edit/try/+page.svelte')
			return js(`export {default} from '/e2e/fixtures/OwnerEditor.svelte'`);
		if (url.pathname === '/src/lib/page-editor/host.ts' && !url.searchParams.has('original'))
			return js(`
				import {blentoHost as original} from '/src/lib/page-editor/host.ts?original';
				export * from '/src/lib/page-editor/host.ts?original';
				export function blentoHost(options) {
					const host = original(options);
					host.repo.putRecord = async ({repo, collection, rkey, record}) => {
						if (collection === 'page.atmo.page') await window.saveMapRecord(record);
						return {uri: 'at://' + repo + '/' + collection + '/' + rkey, cid: 'bafytest'};
					};
					return host;
				}`);
		// Maps currently use a dedicated inline action, which hides the generic
		// Settings fields. Exercise that alternate CardFields path in this fixture too.
		if (
			url.pathname === '/src/lib/page-editor/canvas/controls.ts' &&
			!url.searchParams.has('original')
		)
			return js(`
				import {controlsFor as original} from '/src/lib/page-editor/canvas/controls.ts?original';
				export function controlsFor(...args) {
					const controls = original(...args);
					if (controls.kind === 'mapLocation') controls.extra = true;
					return controls;
				}`);
		if (url.pathname === '/src/lib/page-editor/map-capture.ts')
			return js(`
				export function capture() {
					document.body.dataset.capturing = 'true';
					return new Promise(resolve => window.addEventListener('pixels', () => {
						delete document.body.dataset.capturing;
						resolve(new Blob(['late pixels'], {type: 'image/png'}));
					}, {once:true}));
				}`);
		return route.continue();
	});
	const b = (name: string) => page.getByRole('button', { name, exact: true });
	const card = page.locator('[data-node][aria-label=Map]');
	const field = page.getByRole('textbox', { name: 'City or public place' });
	async function selectMap() {
		await card.hover();
		if ((await card.getAttribute('aria-pressed')) !== 'true')
			await card.click({ position: { x: 25, y: 25 } });
	}
	await page.goto('/edit/try');
	await expect(page.locator('[data-page-editor=v3][data-ready]')).toBeAttached({ timeout: 45000 });
	await page.locator('[data-plus]').click();
	await b('Map').click();
	for (const [index, place] of places.entries()) {
		const action = ['Add map', 'Done', 'outside', 'Save location'][index];
		if (index) {
			await selectMap();
			if (action === 'Save location') await b('Settings').click();
			else await b('Edit location').click();
		}
		await field.fill(place.name);
		await b('Find').click();
		await expect(page.getByLabel('Pin position')).toContainText(`Zoom ${place.zoom}`);
		if (action !== 'outside') {
			await b(action).click();
			await expect(page.locator('body')).toHaveAttribute('data-capturing', 'true');
		}
		// The creation modal traps pointers, so exercise its save boundary directly.
		if (!index)
			await page
				.locator('header button')
				.filter({ hasText: /^\s*Publish changes\s*$/ })
				.dispatchEvent('click');
		else await b('Publish changes').click();
		await expect.poll(() => writes.length, { timeout: 4000 }).toBe(index + 1);
		expect(writes[index]).toMatchObject({
			sections: [
				{ children: [{ content: { latitude: place.lat, longitude: place.lon, zoom: place.zoom } }] }
			]
		});
		await expect(b('Published')).toBeDisabled();
		await page.evaluate(() => window.dispatchEvent(new Event('pixels')));
		await expect(card.getByText(place.name, { exact: true })).toBeVisible();
		await expect(b('Published')).toBeDisabled();
		await expect(card.locator('[data-map-snapshot]')).toHaveCount(0);
	}
	// Cancel the in-flight pin, then make a different edit before pixels arrive.
	await selectMap();
	await b('Edit location').click();
	await field.fill('Paris');
	await b('Find').click();
	await expect(page.getByLabel('Pin position')).toContainText('Zoom 12');
	await b('Done').click();
	await expect(page.locator('body')).toHaveAttribute('data-capturing', 'true');
	await b('Cancel').click();
	await expect(b('Published')).toBeDisabled();
	// No image is stored. Changing only the link still must not start a capture.
	await selectMap();
	await b('Edit location').click();
	await page.getByRole('checkbox', { name: 'Link to Google Maps' }).click();
	await b('Done').click();
	await expect(field).toHaveCount(0, { timeout: 2000 });
	await page.evaluate(() => window.dispatchEvent(new Event('pixels')));
	await expect(card.getByText('Vienna', { exact: true })).toBeVisible();
	await b('Publish changes').click();
	await expect(b('Published')).toBeDisabled();
	expect(writes[4]).toMatchObject({
		sections: [
			{ children: [{ content: { latitude: '48.2', longitude: '16.37', openInMaps: true } }] }
		]
	});
	expect(errors).toEqual([]);
});
