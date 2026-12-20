import { test, expect } from './fixtures';
import { BLENTO, createPerson, records, seedPage, signIn, putRecord } from './network';

test('OAuth login survives reload; logout removes editor access', async ({ page, person }) => {
	await page.goto(`/${person.handle}/edit`);
	await expect(page).toHaveURL(/\/login$/);
	await signIn(page, person);
	await page.reload({ waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Saving is off', exact: true })).toBeDisabled();
	// The editor avatar opens the account menu.
	await page.getByRole('button', { name: 'Account menu', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Sign out' }).click();
	await page.waitForURL('/');
	await page.goto(`/${person.handle}/edit`);
	await expect(page).toHaveURL(/\/login$/);
});

test('a session cookie from the previous sign-in is dropped and explained once', async ({
	page,
	context,
	person
}) => {
	// The old cookie held a bare signed DID; the new library never accepts one.
	await context.addCookies([
		{ name: 'did', value: `${person.did}.not-a-valid-signature`, url: BLENTO }
	]);
	await page.goto(`/${person.handle}/edit`);
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByText('We updated how sign-in works. Please log in again.')).toBeVisible();
	expect((await context.cookies()).some((cookie) => cookie.name === 'did')).toBe(false);
	await page.reload();
	await expect(page.getByText('We updated how sign-in works.')).toHaveCount(0);
});

test('outside the write allowlist, native edits survive reload only in this browser', async ({
	page,
	person
}) => {
	const original = await records(person, 'app.blento.card');
	await signIn(page, person);
	const card = page.locator('[data-node="browser-text"]');
	await card.getByText('Original browser text').click();
	await card.locator('[contenteditable=true]').fill('Draft in this browser');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Saving is off' })).toBeDisabled();
	await page.reload();
	await expect(card.getByText('Draft in this browser')).toBeVisible();
	expect(await records(person, 'page.atmo.site')).toEqual([]);
	expect(await records(person, 'page.atmo.page')).toEqual([]);
	expect(await records(person, 'app.blento.card')).toEqual(original);
	await page.goto(`/p/${person.handle}`);
	await expect(page.getByText('Original browser text', { exact: true })).toBeVisible();
});

test('event date, time menu and keyboard time segments use compatible date objects', async ({
	page,
	person
}) => {
	await signIn(page, person);
	await page.goto(`/${person.handle}/event/create`, { waitUntil: 'networkidle' });
	const date = page.getByRole('button', { name: /^start date:/i });
	const original = await date.getAttribute('aria-label');
	await date.click();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	await expect(date).not.toHaveAttribute('aria-label', original!);
	await page.getByRole('button', { name: 'Choose start time', exact: true }).click();
	await page.getByRole('button', { name: '9:30 AM', exact: true }).click();
	const start = page.getByRole('group', { name: 'Start time', exact: true });
	const hour = start.locator('[data-segment=hour]');
	await expect(hour).toHaveAttribute('aria-valuenow', '9');
	await hour.press('ArrowUp');
	await expect(hour).toHaveAttribute('aria-valuenow', '10');
	const minute = start.locator('[data-segment=minute]');
	await expect(minute).toHaveAttribute('aria-valuenow', '30');
	await minute.press('ArrowUp');
	await expect(minute).toHaveAttribute('aria-valuenow', '31');
	// Exercise a second instance too; cross-copy Time failures often surface on the next update.
	await page.getByRole('button', { name: 'Choose end time', exact: true }).click();
	await page.getByRole('button', { name: /^11:00 AM/ }).click();
	await expect(
		page.getByRole('group', { name: 'End time', exact: true }).locator('[data-segment=hour]')
	).toHaveAttribute('aria-valuenow', '11');
});

test('map worker renders a GeoJSON layer, not just an empty canvas', async ({ page, person }) => {
	await putRecord(person, 'app.blento.card', 'browser-map', {
		cardType: 'mapLocation',
		cardData: { lat: '52.52', lon: '13.405', zoom: 4 },
		page: 'blento.self',
		version: 2,
		x: 0,
		y: 2,
		w: 4,
		h: 4,
		mobileX: 0,
		mobileY: 2,
		mobileW: 8,
		mobileH: 4
	});
	// Deterministic local style/data: no tile provider, rate limits or live network drift.
	await page.route('https://tiles.openfreemap.org/styles/liberty', (route) =>
		route.fulfill({
			json: {
				version: 8,
				sources: {
					fixture: {
						type: 'geojson',
						data: {
							type: 'Feature',
							properties: {},
							geometry: {
								type: 'Polygon',
								coordinates: [
									[
										[-170, -70],
										[170, -70],
										[170, 70],
										[-170, 70],
										[-170, -70]
									]
								]
							}
						}
					}
				},
				layers: [
					{ id: 'background', type: 'background', paint: { 'background-color': '#ffffff' } },
					{ id: 'fixture', type: 'fill', source: 'fixture', paint: { 'fill-color': '#cc2244' } }
				]
			}
		})
	);
	const workers: string[] = [];
	page.on('worker', (worker) => workers.push(worker.url()));
	await page.goto(`/${person.handle}`);
	const canvas = page.locator('canvas.maplibregl-canvas');
	await expect(canvas).toBeVisible();
	await expect.poll(() => workers.some((url) => url.includes('maplibre-gl-worker'))).toBe(true);
	await expect
		.poll(
			async () => {
				const screenshot = await canvas.screenshot();
				return page.evaluate(async (data) => {
					const image = new Image();
					image.src = `data:image/png;base64,${data}`;
					await image.decode();
					const target = document.createElement('canvas');
					target.width = image.width;
					target.height = image.height;
					const context = target.getContext('2d')!;
					context.drawImage(image, 0, 0);
					// Away from the centered marker. A red fill requires the worker to process the GeoJSON.
					const [r, g, b] = context.getImageData(
						Math.floor(image.width / 3),
						Math.floor(image.height / 3),
						1,
						1
					).data;
					return r > 150 && g < 90 && b < 130;
				}, screenshot.toString('base64'));
			},
			{ timeout: 30_000 }
		)
		.toBe(true);
});

// Shared HTML (planning/page-cache.md §7.1): a page is the same for everyone; the browser asks
// /api/session who is signed in, and only with the `signed_in` hint cookie.

test('an anonymous visitor makes no session request', async ({ page, person }) => {
	const sessions: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === '/api/session') sessions.push(request.url());
	});
	await page.goto(`/p/${person.handle}`, { waitUntil: 'networkidle' });
	await expect(page.getByText('Original browser text', { exact: true })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Edit website' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0);
	expect(sessions).toEqual([]);
	expect((await page.context().cookies()).some((cookie) => cookie.name === 'signed_in')).toBe(
		false
	);
});

test('a signed-in visitor sees the edit button on their own site only', async ({
	page,
	context,
	person
}) => {
	await signIn(page, person);
	const cookies = await context.cookies();
	const hint = cookies.find((cookie) => cookie.name === 'signed_in');
	expect(hint?.value).toBe('1');
	expect(hint?.httpOnly).toBe(false);
	// The OAuth session cookie stays HttpOnly.
	expect(cookies.find((cookie) => cookie.name === 'did')?.httpOnly).toBe(true);

	// Own site: the page is the shared copy, the button comes from /api/session.
	const session = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/session');
	const response = await page.goto(`/p/${person.handle}`);
	expect(await response!.text()).not.toContain('authDid');
	expect((await (await session).json()).did).toBe(person.did);
	const edit = page.getByRole('link', { name: 'Edit website' });
	const share = page.getByRole('button', { name: 'Share', exact: true });
	await expect(share).toBeVisible();
	await expect(edit).toBeVisible();
	await expect(edit).toHaveAttribute('href', `/${person.handle}/edit`);

	// Someone else's site: no button.
	const other = await createPerson();
	await seedPage(other);
	await page.goto(`/p/${other.handle}`, { waitUntil: 'networkidle' });
	await expect(page.getByText('Original browser text', { exact: true })).toBeVisible();
	await expect(edit).toHaveCount(0);
	await expect(share).toHaveCount(0);
});

test('signing out clears the hint cookie', async ({ page, context, person }) => {
	await signIn(page, person);
	expect((await context.cookies()).some((cookie) => cookie.name === 'signed_in')).toBe(true);
	// The account menu opens only once the editor has hydrated.
	await page.reload({ waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Account menu', exact: true }).click();
	await page.getByRole('menuitem', { name: 'Sign out' }).click();
	await page.waitForURL('/');
	expect((await context.cookies()).some((cookie) => cookie.name === 'signed_in')).toBe(false);
	// And the next page asks nobody.
	const sessions: string[] = [];
	page.on('request', (r) => {
		if (new URL(r.url()).pathname === '/api/session') sessions.push(r.url());
	});
	await page.goto(`/p/${person.handle}`, { waitUntil: 'networkidle' });
	expect(sessions).toEqual([]);
});

test('a session without the hint, or a hint without a session, still loads and fixes the hint', async ({
	page,
	context,
	person
}) => {
	await signIn(page, person);
	// A session from before the hint existed.
	await context.clearCookies({ name: 'signed_in' });
	const page1 = await page.goto(`/p/${person.handle}`);
	expect(page1!.status()).toBe(200);
	expect((await context.cookies()).find((c) => c.name === 'signed_in')?.value).toBe('1');
	// A hint whose session is gone.
	await context.clearCookies({ name: 'did' });
	for (const path of ['/api/session', '/login']) {
		const response = await page.goto(path);
		expect(response!.status()).toBe(200);
	}
	expect((await context.cookies()).some((c) => c.name === 'signed_in')).toBe(false);
});
