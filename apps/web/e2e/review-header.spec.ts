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

async function layouts(page: Page) {
	await page.locator('[data-plus]').click({ timeout: 60000 });
	await page.getByRole('tab', { name: 'Layouts' }).click();
}

async function addFixed(page: Page, name: 'Profile' | 'Header') {
	await layouts(page);
	await button(page, name).and(page.locator('[data-tile]')).click();
	await expect(button(page, `Edit ${name.toLowerCase()}`)).toBeInViewport();
}

for (const starter of ['Blank', 'Links']) {
	test.describe(`Single-page ${starter}`, () => {
		test.use(
			starter === 'Links'
				? { viewport: { width: 390, height: 720 }, hasTouch: true, isMobile: true }
				: {}
		);
		test('Layouts adds a real header, with undo, restore and no duplicate entries', async ({
			page
		}, info) => {
			if (starter !== 'Blank') await page.goto('/?layout=links', { waitUntil: 'networkidle' });
			else await page.locator('#switcher-layout[data-ready]').waitFor({ timeout: 60000 });
			await button(page, `Start editing: ${starter}`).click();
			const nav = page.getByRole('navigation', { name: 'Pages' });
			await expect(page.locator('[data-plus]')).toBeVisible({ timeout: 60000 });
			await expect(nav).toHaveCount(0);
			await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
			await layouts(page);
			await expect(page.locator('[data-tile="layout-profile"]')).toHaveCount(0);
			const header = page.locator('[data-tile="layout-header"]');
			await page.screenshot({ path: info.outputPath('layouts.png') });
			if (starter === 'Blank') await header.press('Enter');
			else await header.tap();
			await expect(nav.getByRole('button')).toHaveCount(1);
			await expect(nav).toBeInViewport();
			await expect(button(page, 'Edit header')).toBeFocused();
			await button(page, 'Undo').click();
			await expect(nav).toHaveCount(0);
			await button(page, 'Redo').click();
			await nav.getByRole('button').click();
			const title = nav.getByRole('textbox');
			await title.fill('Studio');
			await title.press('Enter');
			await layouts(page);
			await expect(header).toHaveCount(0);
			await page.keyboard.press('Escape');
			await button(page, 'Structure').click();
			await page.getByRole('tab', { name: 'Sections' }).click();
			await button(page, 'Hide header').click();
			await page.keyboard.press('Escape');
			await expect(nav).toHaveCount(0);
			await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
			await page.reload();
			await addFixed(page, 'Header');
			await expect(nav.getByRole('button')).toHaveText('Studio');
			await page.screenshot({ path: info.outputPath('restored.png') });
			await button(page, 'Preview').click();
			await expect(nav.getByRole('button')).toHaveText('Studio');
			await expect(button(page, 'Edit header')).toHaveCount(0);
		});
	});
}

test('contextual profile and header actions follow visibility and preserve the draft', async ({
	page
}) => {
	await page.getByRole('button', { name: /^Start editing/ }).click();
	const profile = page.locator('[data-profile]');
	const nav = page.getByRole('navigation', { name: 'Pages' });
	const sections = page.getByRole('tabpanel', { name: 'Sections' });
	await profile.getByRole('textbox', { name: 'Site name' }).fill('Print Studio');
	await profile.getByRole('textbox', { name: 'Description' }).fill('Field notes');
	await profile.hover();
	await button(page, 'Edit profile').click();
	await page.getByRole('radio', { name: 'Compact', exact: true }).click();
	await page.keyboard.press('Escape');
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await button(page, 'Hide profile').click();
	await expect(profile).toHaveCount(0);
	await button(page, 'Structure').click();
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await addFixed(page, 'Profile');
	await expect(page.locator('[data-profile-layout="bar"]')).toBeVisible();
	await addFixed(page, 'Header');
	await nav.hover();
	await button(page, 'Edit header').click();
	const sheet = page.getByRole('dialog', { name: 'Header and menu' });
	await sheet.getByRole('button', { name: 'Add link', exact: true }).click();
	await sheet.getByLabel('Link label').fill('Editions');
	await sheet.getByLabel('Web address').fill('https://example.org');
	await button(page, 'Add to menu').click();
	await page.keyboard.press('Escape');
	await button(page, 'Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(sections.getByRole('button').first()).toHaveAccessibleName('Edit header');
	await button(page, 'Hide header').click();
	await expect(nav).toHaveCount(0);
	await button(page, 'Structure').click();
	await addFixed(page, 'Header');
	await expect(nav).toContainText('Editions');
	await nav.hover();
	await button(page, 'Edit header').click();
	await expect(sheet.getByLabel('Menu label 2')).toHaveValue('Editions');
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await expect(profile).toContainText('Field notes');
	await expect(profile.getByRole('button')).toHaveCount(0);
	await expect(button(page, 'Edit header')).toHaveCount(0);
});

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
		await button(page, 'Edit header').tap();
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
	await nav.hover();
	await button(page, 'Edit header').click();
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
	await button(page, 'Start editing: Blank').click();
	await page.locator('[data-profile]').hover();
	await choose('Edit profile', 'Center');
	const bio = page.getByRole('textbox', { name: 'Description' });
	await bio.fill('Small books about big questions');
	await expect(button(page, 'Edit header')).toHaveCount(0);
	await addFixed(page, 'Header');
	await page.locator('[data-edit-region]').hover();
	await button(page, 'Edit header').click();
	await button(page, 'Centered').click();
	await page
		.getByRole('dialog', { name: 'Header and menu' })
		.getByRole('button', { name: 'Add page' })
		.click();
	await page.getByLabel('New page name').fill('About');
	await button(page, 'Create page').click();
	await expect(page.locator('[data-profile]')).toHaveCount(0);
	await addFixed(page, 'Profile');
	await expect(page.locator('[data-profile]')).toHaveCount(1);
	await button(page, 'Undo').click();
	await expect(page.locator('[data-profile]')).toHaveCount(0);
	await expect(page.locator('header[data-layout=center]')).toBeVisible();
	await page.locator('[data-edit-region]').hover();
	await button(page, 'Edit header').click();
	await page.getByRole('radio', { name: 'This page' }).click();
	await button(page, 'Floating').click();
	await page.keyboard.press('Escape');
	await button(page, 'Home').click();
	await expect(page.locator('header[data-layout=center]')).toBeVisible();
	await expect(page.locator('[data-profile-layout=center]')).toBeVisible();
	const nav = page.getByRole('navigation', { name: 'Pages' });
	expect((await nav.boundingBox())!.y).toBeLessThan((await bio.boundingBox())!.y);
	await page.locator('[data-profile]').hover();
	await choose('Edit profile', 'Off');
	await expect(bio).toHaveCount(0);
	await expect(nav).toBeVisible();
	await page.setViewportSize({ width: 320, height: 740 });
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	await addFixed(page, 'Profile');
	await page.locator('[data-profile]').hover();
	await choose('Edit profile', 'Compact');
	await expect(bio).toHaveValue('Small books about big questions');
	await nav.hover();
	await button(page, 'Edit header').click();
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
	await addFixed(page, 'Header');
	await nav.hover();
	await button(page, 'Edit header').click();
	// Sections restores this page only. Change the site default explicitly.
	await page.getByRole('radio', { name: 'Site default' }).click();
	await button(page, 'Horizontal').click();
	await page.keyboard.press('Escape');
	await button(page, 'About').click();
	await expect(page.locator('header[data-layout=floating]')).toBeVisible();
	await nav.hover();
	await button(page, 'Edit header').click();
	await button(page, 'Use site default').click();
	await page.keyboard.press('Escape');
	await expect(page.locator('header[data-layout=bar]')).toBeVisible();
});
