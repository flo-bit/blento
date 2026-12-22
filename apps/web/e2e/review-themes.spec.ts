import { expect, test, type Page } from '@playwright/test';

// Templates | Themes | Start editing: what is selected is exactly what the editor opens.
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

const guest = '/src/lib/page-editor/guest.ts';
/** The theme the guest draft stores, or nothing without a draft. */
const stored = (page: Page) =>
	page.evaluate(async (path) => {
		const trial = await (await import(path)).readTrial();
		const theme = trial?.doc.site.value.theme as Record<string, unknown> | undefined;
		return (
			theme && { design: theme.designName, palette: (theme.designPalette as { name: string }).name }
		);
	}, guest);
const dock = (page: Page, name: RegExp) => page.getByRole('button', { name }).click();

test('Start editing opens exactly the selected template, theme and colors', async ({ page }) => {
	await page.goto('/?layout=links', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Start editing: Links' })).toBeVisible();
	await dock(page, /^Themes/);
	const themes = page.locator('#switcher-theme');
	await expect(themes).toHaveAttribute('data-ready', '');
	await themes.getByRole('button', { name: 'Paperback' }).click();
	await expect(page).toHaveURL(/theme=Paperback&colors=Ochre/);
	await themes.getByRole('button', { name: 'Riviera' }).click();
	await expect(page).toHaveURL(/theme=Paperback&colors=Riviera/);
	// Hovering another theme previews nothing and changes nothing.
	await themes.getByRole('button', { name: 'Candy' }).hover();
	await expect(page).toHaveURL(/theme=Paperback&colors=Riviera/);
	// Switching templates writes no draft.
	await dock(page, /^Templates/);
	await page.locator('#switcher-layout').getByRole('button', { name: 'Gallery' }).click();
	await expect(page).toHaveURL(/layout=gallery&theme=Paperback&colors=Riviera/);
	expect(await stored(page)).toBeFalsy();
	// From the open fan, as from the closed dock.
	await page.getByRole('button', { name: 'Start editing: Gallery' }).click();
	await page.waitForURL('**/edit/try');
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached({ timeout: 60_000 });
	expect(await stored(page)).toEqual({ design: 'Paperback', palette: 'Riviera' });
});

test('Minimal carries through the shared address, draft and Preview without changing Bento', async ({
	page
}) => {
	await page.goto('/?layout=grid', { waitUntil: 'networkidle' });
	await dock(page, /^Themes/);
	const themes = page.locator('#switcher-theme');
	await expect(themes).toHaveAttribute('data-ready', '');
	await themes.getByRole('button', { name: 'Minimal', exact: true }).click();
	await expect(page).toHaveURL(/layout=grid&theme=Minimal&colors=Zinc/);
	await page.reload({ waitUntil: 'networkidle' });
	await dock(page, /^Start editing: Bento/);
	const saved = page.locator('[data-guest-draft=saved]');
	await expect(saved).toBeAttached({ timeout: 60_000 });
	expect(await stored(page)).toEqual({ design: 'Minimal', palette: 'Zinc' });
	await dock(page, /^Design$/);
	await themes.getByRole('button', { name: 'Swiss', exact: true }).click();
	await dock(page, /^Done$/);
	await expect.poll(() => stored(page)).toEqual({ design: 'Swiss', palette: 'Signal' });
	await dock(page, /^Undo$/);
	await expect.poll(() => stored(page)).toEqual({ design: 'Minimal', palette: 'Zinc' });
	await page.reload({ waitUntil: 'networkidle' });
	await dock(page, /^Preview$/);
	const preview = page.locator('[data-card-theme=Minimal] [data-preview]');
	await expect(preview.getByRole('link', { name: 'Ride to Osaka Castle' })).toBeVisible();
});

test('old links open as they did', async ({ page }) => {
	// Colors alone keep the template's own theme.
	await page.goto('/?layout=links&colors=Ochre', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Themes: Wobbly, Ochre' })).toBeVisible();
	// A theme alone keeps the template's own colors; old names still open.
	await page.goto('/?layout=hero&theme=Candy&mode=dark', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Templates: Journal' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Themes: Candy, Cobalt' })).toBeVisible();
	await page.goto('/?layout=webspace', { waitUntil: 'networkidle' });
	await expect(page.getByRole('button', { name: 'Templates: Bento' })).toBeVisible();
});

test('the keyboard reaches every choice, and Escape returns to the dock', async ({ page }) => {
	await page.goto('/?layout=blank', { waitUntil: 'networkidle' });
	const themes = page.getByRole('button', { name: /^Themes/ });
	await themes.focus();
	await page.keyboard.press('Enter');
	await expect(page.locator('#switcher-theme')).toHaveAttribute('data-ready', '');
	await expect(page.locator('#switcher-theme [data-raised]')).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await expect(page).toHaveURL(/theme=Wobbly&colors=Rainbow/);
	await page.keyboard.press('Escape');
	await expect(page.locator('#switcher-theme')).toHaveCount(0);
	await expect(themes).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Start editing: Blank' })).toBeFocused();
});

test.describe('phones', () => {
	test.use({ hasTouch: true, isMobile: true });
	for (const width of [390, 320])
		test(`a ${width}px phone keeps the dock, swatches and Start editing on screen`, async ({
			page
		}) => {
			await page.setViewportSize({ width, height: 700 });
			await page.goto('/?layout=links', { waitUntil: 'networkidle' });
			await page.waitForTimeout(800);
			await page.getByRole('button', { name: /^Themes/ }).tap();
			const swatches = page.getByRole('group', { name: /^Colors for/ });
			await expect(swatches).toBeInViewport();
			await swatches.getByRole('button').nth(1).tap();
			await expect(page).toHaveURL(/colors=/);
			await expect(page.getByRole('button', { name: /^Start editing/ })).toBeInViewport();
			expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
		});
});
