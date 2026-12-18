import { expect, test, type Locator, type Page } from '@playwright/test';

test.beforeEach(async ({ context, page, baseURL }) => {
	await context.routeWebSocket('**/*', (socket) => socket.close());
	await context.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		return request.method() === 'GET' &&
			url.origin === new URL(baseURL!).origin &&
			!/^\/(api|xrpc)(\/|$)/.test(url.pathname)
			? route.continue()
			: route.abort();
	});
	await page.goto('/edit/try');
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
async function drag(page: Page, handle: Locator, target: Locator, cancel = false) {
	const from = (await handle.boundingBox())!;
	const to = (await target.boundingBox())!;
	await page.mouse.move(from.x + 10, from.y + 10);
	await page.mouse.down();
	await page.mouse.move(to.x + 13, to.y + 20, { steps: 6 });
	const dragged = (await handle.boundingBox())!;
	expect(Math.abs(dragged.y - to.y - 10)).toBeLessThan(3);
	await expect(page.locator('[data-order-row][data-dragging]')).toHaveCount(1);
	if (cancel) await page.keyboard.press('Escape');
	await page.mouse.up();
	await expect(page.locator('[data-order-row][data-dragging]')).toHaveCount(0);
}

test.describe('phone menu', () => {
	test.use({
		hasTouch: true,
		viewport: { width: 320, height: 740 },
		colorScheme: 'dark',
		reducedMotion: 'reduce'
	});
	test('touch drag reorders links without animation or horizontal overflow', async ({
		page,
		browserName
	}) => {
		test.skip(browserName !== 'chromium', 'Touch input uses Chromium CDP');
		await page.getByRole('button', { name: /^Several pages/ }).tap();
		await button(page, 'Start editing').tap();
		await button(page, 'Header and menu').tap();
		const home = button(page, 'Move Home');
		const about = button(page, 'Move About');
		await expect(about).toBeInViewport();
		await expect(page.locator('[data-order-row]').last()).toHaveCSS('transition-duration', '0s');
		const a = (await home.boundingBox())!;
		const b = (await about.boundingBox())!;
		const client = await page.context().newCDPSession(page);
		await client.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ x: a.x + 12, y: a.y + 12 }]
		});
		await client.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x: b.x + 12, y: b.y + 24 }]
		});
		await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await expect(page.getByLabel('Menu label 1')).toHaveValue('About');
		const sheet = page.getByRole('dialog');
		expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
	});
});

test('menu, page and section handles follow the pointer, cancel and commit once', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Several pages/ }).click();
	await button(page, 'Start editing').click();
	const nav = page.getByRole('navigation', { name: 'Pages' });
	await button(page, 'Header and menu').click();
	const home = button(page, 'Move Home');
	const about = button(page, 'Move About');
	await drag(page, home, about, true);
	await expect(nav.getByRole('button').first()).toHaveText('Home');
	await drag(page, home, about);
	await expect(nav.getByRole('button').first()).toHaveText('About');
	await page.keyboard.press('Escape');
	await button(page, 'Undo').click();
	await expect(nav.getByRole('button').first()).toHaveText('Home');
	await button(page, 'Structure').click();
	await drag(page, home, about);
	await expect(nav.getByRole('button').first()).toHaveText('About');
	await home.press('ArrowUp');
	await expect(home).toBeFocused();
	await expect(nav.getByRole('button').first()).toHaveText('Home');
});

test('advanced sections can be reordered without losing selection', async ({ page }) => {
	await button(page, 'Templates').click();
	await page.getByRole('button', { name: /^Portfolio/ }).click();
	await button(page, 'Start editing').click();
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	const handles = page.locator('[data-order-handle]');
	const name = await handles.first().getAttribute('aria-label');
	await drag(page, handles.first(), handles.nth(1));
	await expect(handles.nth(1)).toHaveAttribute('aria-label', name!);
	await handles.nth(1).press('ArrowUp');
	await expect(handles.first()).toHaveAttribute('aria-label', name!);
	await expect(handles.first()).toBeFocused();
});

test('site default, custom header and independent compact profile survive phone preview and reload', async ({
	page
}, info) => {
	const choose = async (control: string, value: string) => {
		await button(page, control).click();
		await page.getByRole('radio', { name: value, exact: true }).click();
		await page.keyboard.press('Escape');
	};
	await button(page, 'Start editing').click();
	await choose('Profile layout', 'Center');
	const bio = page.getByRole('textbox', { name: 'Description' });
	await bio.fill('Small books about big questions');
	await expect(button(page, 'Header and menu')).toHaveCount(0);
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Pages' }).click();
	await button(page, 'Header and menu').click();
	await button(page, 'Centered').click();
	await page
		.getByRole('dialog', { name: 'Header and menu' })
		.getByRole('button', { name: 'Add page' })
		.click();
	await page.getByLabel('New page name').fill('About');
	await button(page, 'Create page').click();
	await button(page, 'Structure').click();
	await expect(page.locator('[data-profile]')).toHaveCount(0);
	await expect(page.locator('header[data-layout=center]')).toBeVisible();
	await button(page, 'Header and menu').click();
	await page.getByRole('radio', { name: 'This page' }).click();
	await button(page, 'Floating').click();
	await page.keyboard.press('Escape');
	await button(page, 'Home').click();
	await expect(page.locator('header[data-layout=center]')).toBeVisible();
	await expect(page.locator('[data-profile-layout=center]')).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Pages' });
	expect((await nav.boundingBox())!.y).toBeLessThan((await bio.boundingBox())!.y);
	await choose('Profile layout', 'Off');
	await expect(bio).toHaveCount(0);
	await expect(nav).toBeVisible();
	await page.setViewportSize({ width: 320, height: 740 });
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	await choose('Profile layout', 'Compact');
	await expect(bio).toHaveValue('Small books about big questions');
	await button(page, 'Header and menu').click();
	await button(page, 'No header').click();
	await page.keyboard.press('Escape');
	await expect(nav).toHaveCount(0);
	await expect(bio).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 740 });
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.setViewportSize({ width: 320, height: 740 });
	await page.reload();
	await button(page, 'Preview').click();
	await expect(page.getByText('Small books about big questions')).toBeVisible();
	await expect(nav).toHaveCount(0);
	await page.screenshot({ path: info.outputPath('compact.png'), animations: 'disabled' });
	await button(page, 'Edit').click();
	await button(page, 'Header and menu').click();
	await button(page, 'Horizontal').click();
	await page.keyboard.press('Escape');
	await button(page, 'About').click();
	await expect(page.locator('header[data-layout=floating]')).toBeVisible();
	await button(page, 'Header and menu').click();
	await button(page, 'Use site default').click();
	await page.keyboard.press('Escape');
	await expect(page.locator('header[data-layout=bar]')).toBeVisible();
});
