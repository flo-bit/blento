import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block', reducedMotion: 'no-preference' });

test.beforeEach(async ({ context, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		return new URL(request.url()).origin === origin &&
			request.method() === 'GET' &&
			!/umami/i.test(request.url())
			? route.continue()
			: route.abort();
	});
});

test('Gallery turns the print, not the frame; live reduced motion cancels the transition', async ({
	page
}) => {
	await page.goto('/home-preview?layout=gallery&theme=Wobbly', { waitUntil: 'networkidle' });
	const button = page.locator('.picture button.expand').first();
	const photo = page.locator('.picture img').first();
	await button.hover();
	await expect(photo).toHaveCSS('rotate', '-0.65deg');
	await expect(photo).toHaveCSS('scale', '1.035');
	await expect(button).toHaveCSS('scale', 'none');
	await page.mouse.move(0, 0);
	await expect.poll(() => photo.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await button.hover();
	await expect(photo).toHaveCSS('scale', 'none');
	await expect(photo).toHaveCSS('rotate', 'none');
	expect(await photo.evaluate((el) => el.getAnimations().length)).toBe(0);
	await button.click();
	await expect(page.getByRole('dialog', { name: 'Gallery' })).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(button).toBeFocused();
});

test('Keyboard zoom preserves the essay crop and leaves the lightbox alone', async ({ page }) => {
	await page.setViewportSize({ width: 779, height: 900 });
	await page.goto('/home-preview?layout=essay&theme=Swiss', { waitUntil: 'networkidle' });
	const buttons = page.locator('.picture button.expand');
	const photo = page.locator('.picture img').first();
	const crop = await photo.evaluate((el) => getComputedStyle(el).transform);
	await buttons.nth(1).focus();
	await page.keyboard.press('Shift+Tab');
	await expect(buttons.first()).toBeFocused();
	await expect(photo).toHaveCSS('scale', '1.035');
	await expect(photo).toHaveCSS('transform', crop);
	await expect(photo).toHaveCSS('rotate', 'none');
	await page.keyboard.press('Enter');
	await expect(page.locator('dialog[open] img').first()).toHaveCSS('scale', 'none');
});

test('Keyboard straightens Wobbly Links only in visitor Preview, not editing', async ({ page }) => {
	await page.setViewportSize({ width: 779, height: 850 });
	await page.goto('/home-preview?layout=links&theme=Wobbly', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit a copy of Links' }).click();
	await expect(page.locator('[data-editing] .row-card').first()).not.toHaveCSS(
		'transition-property',
		'rotate'
	);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	const links = page.locator('[data-layout-preview]:not([data-editing]) a.row-card');
	await links.nth(1).focus();
	await page.keyboard.press('Shift+Tab');
	await expect(links.first()).toHaveCSS('rotate', '0deg');
	await links.first().hover();
	await page.mouse.down();
	await expect(links.first().locator('> span').first()).toHaveCSS('scale', '0.965');
	await page.mouse.move(0, 0);
	await page.mouse.up();
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await links.first().hover();
	await expect(links.first()).toHaveCSS('rotate', '1.5deg');
});

test('Blog inks the actual title and still navigates', async ({ page }) => {
	await page.goto('/home-preview?layout=blog&theme=Swiss', { waitUntil: 'networkidle' });
	const title = page.locator('article > div > a').first();
	await title.hover();
	await expect(title).toHaveCSS(
		'text-decoration-color',
		await title.evaluate((el) => getComputedStyle(el).color)
	);
	await title.click();
	await expect(page).toHaveURL(/post=/);
	await expect(page.locator('article h1')).toBeVisible();
});

const position = (el: HTMLAudioElement) => el.currentTime;
const unloaded = (el: Element) =>
	el instanceof HTMLAudioElement && el.paused && !el.hasAttribute('src');
const sleeve = '[data-flip-id="preview-orbit"] button';
const music = '/home-preview?layout=music&theme=Wobbly';

test('Music plays from the sleeve, follows the track list and stops on layout change', async ({
	page
}) => {
	await page.goto(music, { waitUntil: 'networkidle' });
	const cover = page.locator(sleeve);
	const audio = page.locator('audio');
	await expect(audio).not.toHaveAttribute('src');
	await expect(page.getByText('Listen', { exact: true })).toHaveCount(0);
	await cover.press('Enter');
	await expect(cover).toHaveAccessibleName('Pause Near Side');
	await expect.poll(() => audio.evaluate(position)).toBeGreaterThan(0.1);
	await expect(page.locator('dialog[open]')).toHaveCount(0);
	await cover.press('Space');
	await expect(audio).toHaveJSProperty('paused', true);
	const paused = await audio.evaluate(position);
	await page.getByRole('slider', { name: 'Seek Near Side' }).press('ArrowRight');
	await expect.poll(() => audio.evaluate(position)).toBeGreaterThan(paused);
	const transit = page.locator('#preview-transit');
	await transit.press('Space');
	await expect(transit).toHaveAttribute('data-playing');
	await expect(cover).toHaveAccessibleName('Pause Transit');
	await expect(audio).toHaveAttribute('src', '/home/preview/music/transit.mp3');
	await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.duration)).toBeGreaterThan(1);
	await audio.evaluate((el: HTMLAudioElement) => (el.currentTime = el.duration - 0.1));
	await expect(page.locator('#preview-afterglow')).toHaveAttribute('data-playing');
	await expect(transit).not.toHaveAttribute('aria-current');
	const old = await audio.elementHandle();
	await page.getByRole('button', { name: /Layout:/ }).click();
	await page.keyboard.press('ArrowRight');
	await expect(audio).toHaveCount(0);
	expect(await old!.evaluate(unloaded)).toBe(true);
});

test('Music can retry a broken recording', async ({ page }) => {
	await page.route('**/home/preview/music/near-side.mp3', (route) => route.abort(), { times: 1 });
	await page.goto(music, { waitUntil: 'networkidle' });
	await page.locator(sleeve).click();
	await expect(
		page.getByRole('alert').filter({ hasText: 'Couldn’t play Near Side' })
	).toBeVisible();
	await page.locator(sleeve).click();
	await expect.poll(() => page.locator('audio').evaluate(position)).toBeGreaterThan(0);
});

test('Music in a copy plays only in visitor Preview', async ({ page }) => {
	await page.goto(music, { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Edit a copy of Music' }).click();
	await expect(page.locator('[data-editing]')).toBeVisible();
	await expect(page.locator('audio')).toHaveCount(0);
	await page.getByRole('button', { name: 'Preview', exact: true }).click();
	await page.locator(sleeve).click();
	const audio = page.locator('audio');
	await expect.poll(() => audio.evaluate(position)).toBeGreaterThan(0);
	const old = await audio.elementHandle();
	await page.getByRole('button', { name: 'Edit', exact: true }).click();
	await expect(audio).toHaveCount(0);
	expect(await old!.evaluate(unloaded)).toBe(true);
});

test.describe('Touch', () => {
	test.use({
		isMobile: true,
		hasTouch: true,
		viewport: { width: 390, height: 844 },
		colorScheme: 'dark'
	});
	test('Music keeps a visible play hint on touch and honors reduced motion', async ({ page }) => {
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto(music, { waitUntil: 'networkidle' });
		const hint = page.locator('.spindle');
		await expect(hint).toBeVisible();
		await expect(hint).toHaveCSS('transition-duration', '0s');
		await page.locator(sleeve).tap();
		await expect(page.locator('#preview-near-side')).toHaveAttribute('data-playing');
		await page.locator('#preview-near-side').tap();
		await expect(page.locator('audio')).toHaveJSProperty('paused', true);
		await page.locator(sleeve).tap();
		await expect(page.locator('audio')).toHaveJSProperty('paused', false);
		await expect(page.locator('dialog[open]')).toHaveCount(0);
	});
	test('Badges depress inside a fixed link, with no sticky hover after release', async ({
		page
	}) => {
		await page.goto('/home-preview?layout=webspace&theme=Wobbly', { waitUntil: 'networkidle' });
		const badge = page.locator('[data-layout=badges] a.entry').first();
		// Keep the external destination closed. Sample the short press while the tap runs.
		await badge.evaluate((el) => {
			el.addEventListener('click', (event) => event.preventDefault(), { once: true });
			el.addEventListener(
				'transitionrun',
				() => {
					el.setAttribute('data-press', getComputedStyle(el.querySelector('svg')!).transform);
				},
				{ once: true }
			);
		});
		await badge.tap();
		await expect(badge).toHaveAttribute('data-press', /matrix/);
		await expect(badge).toHaveCSS('transform', 'none');
		await expect(badge.locator('svg')).toHaveCSS('transform', 'none');
	});
	test('Tap opens and closes an unscaled Gallery dialog', async ({ page }) => {
		await page.goto('/home-preview?layout=gallery&theme=Wobbly', { waitUntil: 'networkidle' });
		await page.locator('.picture button.expand').first().tap();
		await page.getByRole('button', { name: 'Close gallery' }).tap();
		await expect(page.locator('.picture img').first()).toHaveCSS('scale', 'none');
	});
});
