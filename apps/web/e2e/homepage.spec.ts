import { expect, test, type Page } from '@playwright/test';

// The homepage at `/`: a starter in the published renderer, the dock, and the guest handoff.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' });
test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin && request.method() === 'GET'
			? route.continue()
			: route.abort();
	});
});

const heading = (page: Page) =>
	page.evaluate(() => {
		const el = document.querySelector<HTMLElement>(
			'[data-atmo-site] :is(.profile-name, h1:not(.sr-only), h2, .copy p)'
		)!;
		return getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"', '');
	});
const fan = (page: Page, name: RegExp) => page.getByRole('button', { name }).click();

test('a first visit opens the layouts, signs in in one tap, and keeps picks across layouts', async ({
	page
}) => {
	await page.goto('/', { waitUntil: 'networkidle' });
	await expect(page.locator('#switcher-layout')).toBeVisible();
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('dialog').last()).toBeVisible();
	await page.keyboard.press('Escape');

	await page.goto('/?layout=links', { waitUntil: 'networkidle' });
	await expect(page.locator('#switcher-layout')).toHaveCount(0);
	expect(await heading(page)).toBe('Nunito Variable');
	// Each style's name is set in its own type, whatever the page has.
	await fan(page, /^Style/);
	await page.evaluate(() => document.fonts.ready);
	const faces = await page
		.locator('#switcher-theme .design-sample .label')
		.evaluateAll((labels) =>
			labels.map((label) => getComputedStyle(label).fontFamily.split(',')[0].replaceAll('"', ''))
		);
	expect(faces.slice(0, 5)).toEqual([
		'Geist Variable',
		'Nunito Variable',
		'Source Serif 4 Variable',
		'Nunito Variable',
		'Geist Mono Variable'
	]);
	await page.locator('#switcher-theme').getByRole('button', { name: 'Terminal' }).click();
	await expect(page).toHaveURL(/theme=Terminal/);
	await expect.poll(() => heading(page)).toBe('Geist Mono Variable');
	await page.keyboard.press('Escape');

	// Colors alone keep the type.
	await fan(page, /^Colors/);
	await page.keyboard.press('ArrowRight');
	await expect(page).toHaveURL(/colors=/);
	await page.keyboard.press('Escape');
	expect(await heading(page)).toBe('Geist Mono Variable');

	// Another layout keeps both picks; one without picks opens in its own style.
	await fan(page, /^Layout/);
	await page
		.locator('#switcher-layout')
		.getByRole('button', { name: 'Music', exact: true })
		.click();
	await expect(page).toHaveURL(/layout=music&theme=Terminal&colors=/);
	await page.goto('/?layout=music', { waitUntil: 'networkidle' });
	expect(await heading(page)).toBe('Geist Variable');
	await page.goBack();
	await expect(page).toHaveURL(/theme=Terminal/);
});

test('Projects pages are native links, and Make it yours opens every page in the guest editor', async ({
	page
}) => {
	await page.goto('/?layout=carousel&theme=Candy', { waitUntil: 'networkidle' });
	// Pages of a starter load whole, as a published site's do.
	await page.locator('a.project-cover').first().click();
	await expect(page).toHaveURL(/page=%2Ftoucan/);
	await page.waitForLoadState('networkidle');
	await expect(
		page.getByRole('navigation', { name: 'Pages' }).locator('[aria-current="page"]')
	).toHaveText('Toucan');
	await page.getByRole('button', { name: /Make it yours/ }).click();
	await page.waitForURL('**/edit/try');
	const editor = page.locator('[data-atmo-site="editor"]');
	await expect(editor).toBeVisible({ timeout: 60_000 });
	await expect(editor.getByText('Fold line', { exact: true }).first()).toBeVisible();
	const photos = () =>
		editor
			.locator('img')
			.evaluateAll((list) =>
				list
					.filter((img) => (img as HTMLImageElement).naturalWidth > 0)
					.map((img) => (img as HTMLImageElement).src.slice(0, 5))
			);
	await expect.poll(photos).toContain('blob:');
	// The style's type, not the editor's.
	expect(
		await editor
			.getByText('atmo.page', { exact: true })
			.first()
			.evaluate((el) => getComputedStyle(el).fontFamily)
	).toContain('Nunito');
	await page.reload();
	await expect(editor).toBeVisible({ timeout: 60_000 });
	await expect.poll(photos).toContain('blob:');
	await expect(editor.getByText('Fold line', { exact: true }).first()).toBeVisible();

	// A second starter asks before it replaces the draft.
	await page.goto('/?layout=music', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /Make it yours/ }).click();
	await expect(page.getByRole('dialog', { name: 'Replace your draft?' })).toBeVisible();
	await page.getByRole('link', { name: 'Open my draft' }).click();
	await page.waitForURL('**/edit/try');
	await expect(editor.getByText('Fold line', { exact: true }).first()).toBeVisible({
		timeout: 60_000
	});
});

test('a phone gets the starter, the dock and a post page', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/?layout=blog', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'New colors, same page' }).click();
	await expect(page).toHaveURL(/page=%2Fposts%2Fnew-colors-same-page/);
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('heading', { name: 'New colors, same page' })).toBeVisible();
	await page.goBack();
	await expect(page.getByRole('link', { name: 'New colors, same page' })).toBeVisible();
	expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
	await page.goto('/?layout=webspace', { waitUntil: 'networkidle' });
	await expect(page.locator('.profile-name')).toHaveText('atmo.page');
});

test('Sign in and Replace take the first click with the layouts open, and Replace never overwrites another tab', async ({
	page,
	context
}) => {
	await page.goto('/edit/try');
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60_000
	});
	await page.getByRole('button', { name: 'Start editing' }).click();
	await page.getByRole('textbox', { name: 'Site name' }).fill('Mine');
	await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached({ timeout: 30_000 });

	// A first visit opens the layouts; the dialog still takes the first click.
	await page.goto('/', { waitUntil: 'networkidle' });
	await expect(page.locator('#switcher-layout')).toBeVisible();
	await page.getByRole('button', { name: /Make it yours/ }).click();
	const ask = page.getByRole('dialog', { name: 'Replace your draft?' });
	await expect(ask).toBeVisible();
	await expect(page.locator('#switcher-layout')).toHaveCount(0);

	// Another tab changes the draft while the question is open.
	const other = await context.newPage();
	await other.goto('/edit/try');
	await expect(other.getByRole('textbox', { name: 'Site name' })).toHaveValue('Mine', {
		timeout: 60_000
	});
	await other.getByRole('textbox', { name: 'Site name' }).fill('Mine, changed');
	await expect(other.locator('[data-guest-draft="saved"]')).toBeAttached({ timeout: 30_000 });
	await other.close();

	await ask.getByRole('button', { name: 'Replace' }).click();
	await expect(page.getByRole('alert')).toContainText('changed in another tab');
	await expect(page).not.toHaveURL(/edit\/try/);
	await page.goto('/edit/try');
	await expect(page.getByRole('textbox', { name: 'Site name' })).toHaveValue('Mine, changed', {
		timeout: 60_000
	});
});

test('a signed-in visitor gets their own editor, not Sign in', async ({
	page,
	context,
	baseURL
}) => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	await context.addCookies([{ name: 'signed_in', value: '1', url: baseURL! }]);
	await page.route('**/api/session', (route) => route.fulfill({ json: { did } }));
	await page.goto('/?layout=links', { waitUntil: 'networkidle' });
	const edit = page.getByRole('link', { name: 'Edit your website' });
	await expect(edit).toHaveAttribute('href', `/${did}/edit`);
	await expect(page.getByRole('button', { name: 'Sign in' })).toHaveCount(0);
});

test.describe('touch', () => {
	test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
	test('taps choose a layout and a style, and the cards show each layout’s own look', async ({
		page
	}) => {
		await page.goto('/', { waitUntil: 'networkidle' });
		// The fan is drawn on the server; taps count once the page has hydrated.
		await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
		await page.waitForTimeout(1000);
		const cards = page.locator('#switcher-layout .design-sample');
		const paper = (name: string) =>
			cards
				.filter({ has: page.locator(`text=${name}`) })
				.first()
				.evaluate((el) => getComputedStyle(el).getPropertyValue('--paper'));
		expect(await paper('Links')).not.toBe(await paper('Blento'));
		await expect(async () => {
			await cards.filter({ hasText: 'Music' }).first().tap();
			await expect(page).toHaveURL(/layout=music/, { timeout: 2000 });
		}).toPass();
		await page.getByRole('button', { name: /^Style/ }).tap();
		// The wheel opens on Music's own style, Midnight; Postcard sits next to it.
		await page.locator('#switcher-theme').getByRole('button', { name: 'Postcard' }).tap();
		await expect(page).toHaveURL(/theme=Postcard/);
		await page.getByRole('button', { name: /^Layout/ }).tap();
		const face = await cards
			.filter({ hasText: 'Links' })
			.first()
			.locator('.label')
			.evaluate((el) => getComputedStyle(el).fontFamily);
		expect(face).toContain('Source Serif');
		expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
	});
});

test.describe('first paint of the open picker', () => {
	for (const [width, height, fonts] of [
		[1360, 900, true],
		[390, 844, true],
		[1360, 900, false]
	] as const)
		test(`shows no card before it has its size and type at ${width}px${fonts ? '' : ' without fonts'}`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height });
			if (!fonts) await page.route(/\.woff2(\?|$)/, (route) => route.abort());
			// Hold the fonts back, so the cards would show in fallback type if nothing waited.
			let release = () => {};
			const held = new Promise<void>((done) => (release = done));
			if (fonts)
				await page.route(/\.woff2(\?|$)/, async (route) => {
					await held;
					await route.continue();
				});
			await page.goto('/', { waitUntil: 'commit' });
			const fan = page.locator('#switcher-layout');
			await expect(fan).toBeAttached();
			// Drawn on the server, but invisible until measured and set in its own fonts.
			await expect(fan).toBeHidden();
			const room = await fan.boundingBox();
			release();
			await expect(fan).toHaveAttribute('data-ready', '');
			await expect(fan).toBeVisible();
			// Its room was kept: nothing moves when it shows.
			expect(await fan.boundingBox()).toEqual(room);
			const card = fan.getByRole('button', { name: 'Blento' });
			await expect(card).toBeFocused();
			expect((await card.boundingBox())!.width).toBeGreaterThan(width < 560 ? 90 : 130);
		});
});
