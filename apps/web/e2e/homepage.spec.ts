import { statSync } from 'node:fs';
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

test('Blank opens the editor with just a profile and stays open on reload', async ({ page }) => {
	await page.goto('/?layout=blank');
	await page.getByRole('button', { name: 'Start editing: Blank' }).click();
	await page.waitForURL('**/edit/try');
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached({ timeout: 60000 });
	await page.reload();
	await expect(page.locator('[data-plus]')).toBeVisible();
	await expect(page.locator('[data-section]')).toHaveCount(0);
	await expect(page.locator('[data-atmo-first-page]')).toHaveCount(0);
});

test('Bento has its credited map before hydration, in the guest draft and in Preview without tiles', async ({
	page
}) => {
	const tiles: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('tiles.openfreemap.org')) tiles.push(request.url());
	});
	const response = await page.goto('/?layout=grid');
	expect(await response!.text()).toContain('data-map-snapshot');
	const image = page.locator('img[data-map-snapshot]');
	const check = async () => {
		await expect(image).toHaveJSProperty('naturalWidth', 1152);
		await expect(page.locator('[data-map-credits]')).toBeVisible();
		await expect(page.locator('canvas.maplibregl-canvas')).toHaveCount(0);
		expect(tiles).toEqual([]);
	};
	await check();
	await expect(image).toHaveAttribute('src', /\/home\/preview\/osaka\.webp$/);
	await page
		.getByRole('button', { name: /Start editing:/ })
		.first()
		.click();
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await check();
	await expect(image).toHaveAttribute('src', /^blob:/);
	const first = await image.getAttribute('src');
	await page.reload();
	await check();
	await expect(image).not.toHaveAttribute('src', first!);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Expand map' })).toBeVisible();
	await check();
});

test('Gallery starter appends local photos in order and restores the whole album', async ({
	page
}) => {
	await page.goto('/?layout=gallery');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await expect(button('Add photos')).toHaveCount(0);
	await button('Start editing: Gallery').click();
	const gallery = page.getByRole('group', { name: 'gallery editor' });
	const photos = gallery.locator('img[data-photo]');
	await expect(photos).toHaveCount(6, { timeout: 60000 });
	const album = () =>
		photos.evaluateAll((images) =>
			Promise.all(
				images.map(async (image) => {
					const file = await (await fetch((image as HTMLImageElement).src)).blob();
					return file.size;
				})
			)
		);
	const original = await album();
	const add = gallery.getByRole('button', { name: 'Add photos' });
	await expect(add).toBeInViewport();
	async function choose(files: string[]) {
		const picker = page.waitForEvent('filechooser');
		await add.press('Enter');
		await (await picker).setFiles(files);
	}
	const corgi = 'static/home/corgi.webp';
	const up = 'static/home/up.webp';
	await choose([]);
	await expect(button('Undo')).toBeDisabled();
	await choose([corgi]);
	await choose([corgi]);
	await choose([up, corgi]);
	const sizes = [corgi, corgi, up, corgi].map((path) => statSync(path).size);
	const all = [...original, ...sizes];
	await expect.poll(album).toEqual(all);
	await expect(page.locator('[data-section]')).toHaveCount(1);
	await button('Undo').click();
	await expect.poll(album).toEqual(all.slice(0, -2));
	await button('Redo').click();
	await expect.poll(album).toEqual(all);
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await expect.poll(album).toEqual(all);
	await gallery.locator('[data-node]').first().press('Enter');
	await expect(button('Replace')).toBeVisible();
	await page.keyboard.press('Escape');
	await button('Remove photo 1').press('Enter');
	await expect.poll(album).toEqual(all.slice(1));
	await button('Preview').click();
	await expect(add).toHaveCount(0);
	await expect(page.locator('[data-remove]')).toHaveCount(0);
	await expect(page.locator('img[data-photo]')).toHaveCount(all.length - 1);
});

const heading = (page: Page) =>
	page.evaluate(() => {
		const el = document.querySelector<HTMLElement>(
			'[data-atmo-site] :is(.profile-name, h1:not(.sr-only), h2, .copy p)'
		)!;
		return getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"', '');
	});
const fan = (page: Page, name: RegExp) => page.getByRole('button', { name }).click();

for (const colorScheme of ['light', 'dark'] as const) {
	test(`the default Magazine masthead stays legible in ${colorScheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme });
		await page.goto('/?layout=magazine', { waitUntil: 'networkidle' });
		const cover = page.locator('.section-frame').first();
		const contrast = await cover.evaluate((frame) => {
			const ctx = document.createElement('canvas').getContext('2d')!;
			function luminance(color: string) {
				ctx.fillStyle = color;
				ctx.fillRect(0, 0, 1, 1);
				const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, (channel) => {
					const c = channel / 255;
					return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
				});
				return 0.2126 * r + 0.7152 * g + 0.0722 * b;
			}
			const bg = luminance(getComputedStyle(frame).backgroundColor);
			const fg = luminance(getComputedStyle(frame.querySelector('.card p')!).color);
			return (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
		});
		expect(contrast).toBeGreaterThanOrEqual(4.5);
	});
}

test('the last link scrolls above the open picker on phones and desktop', async ({ page }) => {
	for (const width of [390, 1280]) {
		await page.setViewportSize({ width, height: 680 });
		await page.goto('/?layout=links', { waitUntil: 'networkidle' });
		await fan(page, /^Templates/);
		const raised = page.locator('#switcher-layout [data-raised]');
		await expect(raised).toBeVisible();
		await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
		const github = page.getByRole('link', { name: /Page source/ });
		await expect(github).toBeInViewport({ ratio: 0.99 });
		expect(await github.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(
			await raised.evaluate((el) => el.getBoundingClientRect().top)
		);
	}
});

test('a first visit opens the templates, signs in in one tap, and keeps a theme across templates', async ({
	page
}) => {
	await page.goto('/', { waitUntil: 'networkidle' });
	await expect(page.locator('.dock .bar')).toBeHidden();
	await expect(page.locator('#switcher-layout')).toHaveCount(0);
	await page.evaluate(() => scrollTo(0, 300));
	await expect(page.locator('#switcher-layout .design-sample')).toHaveCount(11);
	await expect(page.locator('#switcher-layout [aria-label="Blank"]')).toHaveCount(0);
	await page.evaluate(() => scrollTo(0, 0));
	await expect(page.locator('.dock .bar')).toBeHidden();
	await expect(page.locator('#switcher-layout')).toHaveCount(0);
	await expect(
		page.getByRole('heading', { name: 'Make a website that feels like you.' })
	).toBeInViewport();
	await page.getByRole('link', { name: 'Choose a template' }).click();
	await expect
		.poll(() =>
			page.locator('.starter').evaluate((el) => Math.round(el.getBoundingClientRect().top))
		)
		.toBe(0);
	await expect(page.locator('#switcher-layout')).toBeVisible();
	await expect(page.locator('.profile-name')).toHaveText('Mina Mori');
	await expect
		.poll(() => page.locator('.profile-avatar').evaluate((el) => el.getBoundingClientRect().top))
		.toBeLessThan(80);
	await expect(
		page.locator('#switcher-layout').getByRole('button', { name: 'Canvas' })
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Sign in' }).click();
	await expect(page.getByRole('dialog').last()).toBeVisible();
	await page.keyboard.press('Escape');

	await page.goto('/?layout=links', { waitUntil: 'networkidle' });
	await expect(page.locator('#switcher-layout')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Choose a template' })).toHaveCount(0);
	expect(await heading(page)).toBe('Nunito Variable');
	// Each theme's name is set in its own type, whatever the page has.
	await fan(page, /^Themes/);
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
	// A theme brings its own colors.
	await expect(page).toHaveURL(/theme=Terminal&colors=Phosphor/);
	await expect.poll(() => heading(page)).toBe('Geist Mono Variable');
	// One of its alternatives keeps the type.
	await page.locator('#switcher-theme').getByRole('button', { name: 'Voltage' }).click();
	await expect(page).toHaveURL(/theme=Terminal&colors=Voltage/);
	await page.keyboard.press('Escape');
	expect(await heading(page)).toBe('Geist Mono Variable');

	// Another template keeps the theme and its colors; one without picks opens in its own.
	await fan(page, /^Templates/);
	await page
		.locator('#switcher-layout')
		.getByRole('button', { name: 'Music', exact: true })
		.click();
	await expect(page).toHaveURL(/layout=music&theme=Terminal&colors=Voltage/);
	await page.goto('/?layout=music', { waitUntil: 'networkidle' });
	expect(await heading(page)).toBe('Geist Variable');
	await page.goBack();
	await expect(page).toHaveURL(/theme=Terminal/);
});

test('a short template keeps the dock reachable after closing the fan', async ({ page }) => {
	await page.setViewportSize({ width: 1360, height: 1200 });
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Choose a template' }).click();
	const wheel = page.locator('#switcher-layout');
	await expect(wheel).toHaveAttribute('data-ready', '');
	await wheel.getByRole('button', { name: 'Music', exact: true }).click();
	await expect(page).toHaveURL(/layout=music/);
	await wheel.getByRole('button', { name: 'Links', exact: true }).click();
	await expect(page).toHaveURL(/layout=links/);
	await page.keyboard.press('Escape');
	await expect(wheel).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Start editing: Links' })).toBeInViewport();
	await expect
		.poll(() =>
			page.locator('.starter').evaluate((el) => Math.round(el.getBoundingClientRect().top))
		)
		.toBeCloseTo(0);
	await page.goto('/edit/try', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Start editing: Bento' })).toBeVisible();
	await expect(page.locator('#switcher-layout [aria-label="Bento"]')).toBeVisible();
	await expect(page.locator('#switcher-layout [aria-label="Blank"]')).toHaveCount(0);
});

test('Projects opens as one editable page, including from old project URLs', async ({ page }) => {
	await page.goto('/?layout=carousel&theme=Candy&page=%2Ftoucan', { waitUntil: 'networkidle' });
	await expect(page.getByText('Paper Zoo', { exact: true })).toBeVisible();
	await expect(page.locator('a.project-cover')).toHaveCount(0);
	await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
	await page.getByRole('button', { name: /Start editing/ }).click();
	await page.waitForURL('**/edit/try');
	const editor = page.locator('[data-atmo-site="editor"]');
	await expect(editor).toBeVisible({ timeout: 60_000 });
	const lastPrint = editor.getByRole('heading', { name: 'Half a beetle' });
	await expect(lastPrint).toBeVisible();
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
			.getByRole('heading', { name: 'Paper Zoo' })
			.getByRole('textbox')
			.evaluate((el) => getComputedStyle(el).fontFamily)
	).toContain('Nunito');
	await page.reload();
	await expect(editor).toBeVisible({ timeout: 60_000 });
	await expect.poll(photos).toContain('blob:');
	await expect(lastPrint).toBeVisible();

	// A second starter asks before it replaces the draft.
	await page.goto('/?layout=music', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: /Start editing/ }).click();
	await expect(page.getByRole('dialog', { name: 'Replace your draft?' })).toBeVisible();
	await page.getByRole('link', { name: 'Open my draft' }).click();
	await page.waitForURL('**/edit/try');
	await expect(lastPrint).toBeVisible({
		timeout: 60_000
	});
});

test('a phone gets the single-page blog, the dock and original article links', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/?layout=blog', { waitUntil: 'networkidle' });
	await expect(page.getByRole('link', { name: 'Svelte 5 is alive' })).toHaveAttribute(
		'href',
		'https://svelte.dev/blog/svelte-5-is-alive'
	);
	await expect(page.getByRole('navigation', { name: 'Pages' })).toHaveCount(0);
	expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
	await page.goto('/?layout=webspace', { waitUntil: 'networkidle' });
	await expect(page.locator('.profile-name')).toHaveText('Mina Mori');
	// Canvas is not offered for now: its links open Bento.
	await page.goto('/?layout=canvas', { waitUntil: 'networkidle' });
	await expect(page.locator('.profile-name')).toHaveText('Mina Mori');
});

test('Sign in and Replace take the first click with the templates open, and Replace never overwrites another tab', async ({
	page,
	context
}) => {
	await page.goto('/edit/try?layout=blank');
	await page.getByRole('button', { name: 'Start editing: Blank' }).click({ timeout: 60000 });
	await page.getByRole('textbox', { name: 'Site name' }).fill('Mine');
	await expect(page.locator('[data-guest-draft="saved"]')).toBeAttached({ timeout: 30_000 });

	// Start editing works from any fan and the dialog takes the first click.
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Choose a template' }).click();
	await expect(page.locator('#switcher-layout')).toBeVisible();
	await page.getByRole('button', { name: /^Themes/ }).click();
	await expect(page.locator('#switcher-theme')).toBeVisible();
	await page.getByRole('button', { name: 'Start editing: Bento' }).click();
	const ask = page.getByRole('dialog', { name: 'Replace your draft?' });
	await expect(ask).toBeVisible();
	await expect(page.locator('#switcher-theme')).toHaveCount(0);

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
	test('taps choose a template and a theme, and the cards show each template’s own look', async ({
		page
	}) => {
		await page.goto('/', { waitUntil: 'networkidle' });
		await expect(page.locator('.dock .bar')).toBeHidden();
		await page.getByRole('link', { name: 'Choose a template' }).tap();
		await expect(page.locator('#switcher-layout')).toHaveAttribute('data-ready', '');
		const cards = page.locator('#switcher-layout .design-sample');
		const paper = (name: string) =>
			cards
				.filter({ has: page.locator(`text=${name}`) })
				.first()
				.evaluate((el) => getComputedStyle(el).getPropertyValue('--paper'));
		expect(await paper('Links')).not.toBe(await paper('Bento'));
		await cards.filter({ hasText: 'Music' }).first().tap();
		await expect(page).toHaveURL(/layout=music/);
		await page.getByRole('button', { name: /^Themes/ }).tap();
		// The wheel opens on Music's own theme, Midnight; Postcard sits next to it.
		await page.locator('#switcher-theme').getByRole('button', { name: 'Postcard' }).tap();
		await expect(page).toHaveURL(/theme=Postcard&colors=Riviera/);
		await page.getByRole('button', { name: /^Templates/ }).tap();
		const face = await cards
			.filter({ hasText: 'Links' })
			.first()
			.locator('.label')
			.evaluate((el) => getComputedStyle(el).fontFamily);
		expect(face).toContain('Source Serif');
		expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
	});
});

for (const mobile of [false, true]) {
	test.describe(`guest templates on ${mobile ? 'phone' : 'desktop'}`, () => {
		test.use(
			mobile ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : {}
		);
		test('browse, cancel and confirm a styled replacement', async ({ page }, info) => {
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			const activate = (name: string) =>
				mobile ? button(name).tap() : button(name).press('Enter');
			const name = page.getByRole('textbox', { name: 'Site name' });
			const templates = button('Templates');
			const ask = page.getByRole('dialog', { name: 'Switch templates?' });
			await page.goto('/?layout=links');
			await expect(templates).toHaveCount(0);
			await activate('Start editing: Links');
			await expect(name).toHaveValue('Open Web Club', { timeout: 60000 });
			await name.fill('My own club');
			if (mobile) await expect(templates).toBeHidden();
			await name.blur();
			await expect(templates).toBeInViewport();
			await expect(page.locator('[data-guest-draft=saved]')).toBeVisible();
			await page.screenshot({ path: info.outputPath('editor.png') });
			await activate('Preview');
			await expect(templates).toHaveCount(0);
			await activate('Edit');
			await activate('Templates');
			await expect(page.locator('#switcher-layout[data-ready]')).toBeVisible();
			await expect(templates).toHaveCount(0);
			await activate('Bento');
			await expect(button('Start editing: Bento')).toBeVisible();
			await page.screenshot({ path: info.outputPath('picker.png') });
			await activate('Start editing: Bento');
			await expect(ask).toBeVisible();
			await expect(button('Cancel')).toBeFocused();
			await page.screenshot({ path: info.outputPath('confirm.png') });
			await activate('Cancel');
			await expect(ask).toBeHidden();
			await activate('Back to draft');
			await expect(templates).toBeFocused();
			await expect(name).toHaveValue('My own club');
			await activate('Templates');
			await expect(button('Back to draft')).toBeVisible();
			await page.goBack();
			await expect(name).toHaveValue('My own club');
			await activate('Templates');
			await activate('Bento');
			await expect(button('Start editing: Bento')).toBeVisible();
			await fan(page, /^Themes/);
			await activate('Postcard');
			await activate('Start editing: Bento');
			await activate('Switch template');
			await expect(name).toHaveValue('Mina Mori', { timeout: 60000 });
			await expect(name).toHaveCSS('font-family', /Source Serif/);
			await page.reload();
			await expect(name).toHaveValue('Mina Mori');
			const photo = page.locator('[data-node] img[src^="blob:"]').first();
			await expect(photo).toBeVisible();
			await page.screenshot({ path: info.outputPath('switched.png') });
			const src = (await photo.getAttribute('src'))!;
			await page.evaluate(() => scrollTo({ top: 200, behavior: 'instant' }));
			const offset = await page.evaluate(() => scrollY);
			await activate('Templates');
			await expect(button('Back to draft')).toBeVisible();
			await page.keyboard.press('ControlOrMeta+z');
			await activate('Start editing: Bento');
			await expect(ask).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(ask).toHaveCount(0);
			await expect(button('Back to draft')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(photo).toHaveAttribute('src', src);
			await expect(name).toHaveValue('Mina Mori');
			await expect.poll(() => page.evaluate(() => scrollY)).toBe(offset);
		});
	});
}

test('the exposed ends of desktop cards select without stealing clicks from the dock', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: 'Choose a template' }).click();
	const wheel = page.locator('#switcher-layout');
	await expect(wheel).toHaveAttribute('data-ready', '');
	// Below the short button box, on the visible paper to the right of Start editing.
	await page.mouse.click(900, 790);
	await expect(page).toHaveURL(/layout=links/);
	await expect(wheel.getByRole('button', { name: 'Links', exact: true })).toBeFocused();
	// The same strip on the left should now select Bento, two cards back.
	await page.mouse.click(380, 790);
	await expect(page).toHaveURL(/layout=grid/);
	await expect(wheel).toBeVisible();
	await fan(page, /^Themes/);
	await expect(page.locator('#switcher-theme [data-raised]')).toBeFocused();
});

test('the homepage heading does not shrink at tablet width', async ({ page }) => {
	await page.goto('/', { waitUntil: 'networkidle' });
	const size = async (width: number) => {
		await page.setViewportSize({ width, height: 800 });
		return page.locator('.intro h1').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
	};
	const before = await size(699);
	expect(await size(700)).toBeGreaterThanOrEqual(before);
});

test('the narrowest showcase keeps the adjacent card and its theme colors tappable', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto('/', { waitUntil: 'networkidle' });
	const choose = page.getByRole('link', { name: 'Choose a template' });
	await expect(choose).toBeInViewport({ ratio: 1 });
	await expect(page.locator('.dock .bar')).toBeHidden();
	const wheel = page.locator('#switcher-layout');
	await page.evaluate(() => scrollTo(0, 170));
	await expect(wheel).toHaveAttribute('data-ready', '');
	await expect(wheel.locator('[data-raised]')).not.toBeFocused();
	await choose.press('Enter');
	await expect(wheel.getByRole('button', { name: 'Bento' })).toBeFocused();
	await expect(page.locator('.dock .bar')).toBeInViewport({ ratio: 1 });
	const music = wheel.getByRole('button', { name: 'Music', exact: true });
	await expect(music).toBeInViewport({ ratio: 0.99 });
	await music.click();
	await expect(page).toHaveURL(/layout=music/);
	await fan(page, /^Themes/);
	const themes = page.locator('#switcher-theme');
	await expect(themes.locator('[data-raised]')).toBeFocused();
	await page.keyboard.press('Tab');
	const color = themes.locator('[data-swatch]').first();
	await expect(color).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: /^Themes/ })).toBeFocused();
	await expect(page.getByRole('button', { name: 'Start editing: Music' })).toBeInViewport();
});

test.describe('first paint of the open picker', () => {
	/** What paints and what a pointer hits at the raised card's centre, as seen from the page. */
	const probe = (page: Page) =>
		page.evaluate(() => {
			const fan = document.querySelector<HTMLElement>('#switcher-layout')!;
			const card = fan.querySelector<HTMLElement>('[data-raised]')!;
			const box = card.getBoundingClientRect();
			const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 3);
			let opacity = 1;
			for (let el: Element | null = card; el; el = el.parentElement)
				opacity *= Number(getComputedStyle(el).opacity);
			card.focus();
			return {
				opacity,
				hit: !!hit && card.contains(hit),
				focusable: document.activeElement === card,
				box: { width: Math.round(box.width), height: Math.round(box.height) }
			};
		});
	const hold = async (page: Page, faces: RegExp) => {
		let release = () => {};
		const held = new Promise<void>((done) => (release = done));
		await page.route(faces, async (route) => {
			await held;
			await route.continue().catch(() => {});
		});
		return release;
	};

	for (const [width, height] of [
		[1360, 900],
		[390, 844]
	] as const)
		test(`cards neither paint nor take pointers or focus until their fonts load at ${width}px`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height });
			const release = await hold(page, /\.woff2(\?|$)/);
			await page.goto('/', { waitUntil: 'domcontentloaded' });
			await page.evaluate(() => scrollTo(0, 300));
			const fan = page.locator('#switcher-layout');
			await expect(fan.locator('[data-picker][data-measured]')).toBeAttached();
			const before = await probe(page);
			expect(before).toMatchObject({ opacity: 0, hit: false, focusable: false });
			release();
			await expect(fan).toHaveAttribute('data-ready', '');
			const after = await probe(page);
			expect(after).toMatchObject({ opacity: 1, hit: true, focusable: true });
			// The same room before and after: nothing moves, at the screen's own size.
			expect(after.box).toEqual(before.box);
			expect(after.box.width).toBeGreaterThan(width < 560 ? 90 : 130);
			expect(after.box.width).toBeLessThan(width < 560 ? 100 : 140);
		});

	test('waits for an italic heading face too, then moves focus to the raised card', async ({
		page
	}) => {
		// Paperback sets its heading in italic Source Serif: hold only that file back.
		const release = await hold(page, /source-serif.*italic.*\.woff2/i);
		await page.goto('/?layout=essay', { waitUntil: 'commit' });
		await expect(page.getByRole('button', { name: /^Templates/ })).toBeVisible();
		await expect(async () => {
			await page.getByRole('button', { name: /^Templates/ }).click();
			await expect(page.locator('#switcher-layout')).toBeAttached({ timeout: 1000 });
		}).toPass();
		const fan = page.locator('#switcher-layout');
		await expect(fan.locator('[data-picker][data-measured]')).toBeAttached();
		await page.waitForTimeout(300);
		await expect(fan).not.toHaveAttribute('data-ready', '');
		release();
		await expect(fan).toHaveAttribute('data-ready', '');
		await expect(fan.getByRole('button', { name: 'Photo essay' })).toBeFocused();
		expect(
			await fan
				.locator('[data-raised] .label')
				.evaluate((label) =>
					document.fonts.check(`italic 450 16px ${getComputedStyle(label).fontFamily}`)
				)
		).toBe(true);
	});

	test('a stalled font shows the cards in fallback type, and never takes focus back after Tab', async ({
		page
	}) => {
		await hold(page, /\.woff2(\?|$)/);
		await page.goto('/', { waitUntil: 'domcontentloaded' });
		// Tab from the hero into the example, not back up to the hero (which hides the dock).
		await page.getByRole('link', { name: 'Choose a template' }).focus();
		await page.evaluate(() => scrollTo(0, 300));
		await expect(page.locator('#switcher-layout')).toBeAttached();
		// Tab before the picker can show: its focus must not come back later.
		await page.keyboard.press('Tab');
		expect(await page.locator('#switcher-layout').getAttribute('data-ready')).toBeNull();
		const moved = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60));
		const fan = page.locator('#switcher-layout');
		// Measured (after hydration, slow on a dev server), then a bounded wait for the fonts.
		await expect(fan.locator('[data-picker][data-measured]')).toBeAttached({ timeout: 60_000 });
		await expect(fan).toHaveAttribute('data-ready', '', { timeout: 5000 });
		await page.waitForTimeout(200);
		// Focus stayed where Tab put it.
		expect(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 60))).toBe(moved);
		expect((await probe(page)).opacity).toBe(1);
	});

	test('without fonts at all the picker still shows', async ({ page }) => {
		await page.route(/\.woff2(\?|$)/, (route) => route.abort());
		await page.goto('/', { waitUntil: 'networkidle' });
		await page.evaluate(() => scrollTo(0, 300));
		await expect(page.locator('#switcher-layout')).toHaveAttribute('data-ready', '');
		expect((await probe(page)).hit).toBe(true);
	});
});
