import { test, expect } from '@playwright/test';

test.beforeEach(async ({ context, baseURL }) => {
	await context.routeWebSocket('**/*', (socket) => socket.close());
	const origin = new URL(baseURL!).origin;
	await context.route('**/*', (route) => {
		const request = route.request();
		const url = new URL(request.url());
		return request.method() === 'GET' &&
			url.origin === origin &&
			!/^\/(api|xrpc)(\/|$)/.test(url.pathname)
			? route.continue()
			: route.abort();
	});
});

test('Structure names a page before adding it and keeps its custom menu label independent', async ({
	page
}, info) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const input = (name: string) => page.getByRole('textbox', { name, exact: true });
	const nav = page.getByRole('navigation', { name: 'Pages' });
	const current = nav.locator('[aria-current=page]');
	const cue = page.getByText('Switch to Advanced to add more sections.');
	await page.goto('/edit/try');
	await button('Start editing').click();
	await button('Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(cue).toBeVisible();
	await expect(button('Add section')).toHaveCount(0);
	await expect(page.getByRole('radio', { name: 'Simple' })).toBeChecked();
	await page.screenshot({ path: info.outputPath('simple.png') });
	await page.getByRole('tab', { name: 'Pages' }).click();
	await button('Add page').click();
	await input('Page title').fill('Studio visits');
	await input('Page title').press('Enter');
	await expect(current).toHaveText('Studio visits');
	await button('Studio visits settings').click();
	await expect(input('Address')).toHaveValue('/studio-visits');
	await nav.hover();
	await button('Edit header').click();
	await input('Menu label 2').fill('Visit');
	await input('Menu label 2').press('Enter');
	await page.screenshot({ path: info.outputPath('menu.png') });
	await page.keyboard.press('Escape');
	await input('Title').selectText();
	await input('Title').pressSequentially('Visiting hours');
	await expect(input('Title')).toHaveValue('Visiting hours');
	await expect(current).toHaveText('Visit');
	await current.click();
	await input('Menu label').fill('Open');
	await input('Menu label').press('Enter');
	await expect(current).toHaveText('Open');
	await expect(input('Title')).toHaveValue('Visiting hours');
	await expect(input('Address')).toHaveValue('/studio-visits');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(nav).toContainText('Open');
	await page.setViewportSize({ width: 360, height: 740 });
	await button('Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await expect(cue).toBeInViewport();
	await page.screenshot({ path: info.outputPath('phone-simple.png'), animations: 'disabled' });
});

test('header choices keep page content, menu order, hidden pages and safe links across devices', async ({
	page
}, info) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const input = (name: string) => page.getByRole('textbox', { name, exact: true });
	const nav = page.getByRole('navigation', { name: 'Pages' });
	const sheet = page.getByRole('dialog');
	const shot = (name: string) =>
		page.screenshot({ path: info.outputPath(`${name}.png`), animations: 'disabled' });
	await page.goto('/edit/try');
	await page.getByRole('button', { name: /^Several pages/ }).click({ timeout: 60000 });
	await button('Start editing').click();
	await nav.hover();
	await button('Edit header').click();
	await button('Centered').click();
	await page.keyboard.press('Escape');
	await input('Site name').fill('Lucent Press');
	await input('Description').fill('An independent publisher of essays and field guides.');
	await nav.locator('[aria-current=page]').click();
	await input('Page name').fill('Journal');
	await input('Page name').press('Enter');
	await nav.hover();
	await button('Edit header').click();
	await button('Horizontal').click();
	await sheet.getByRole('button', { name: 'Add page' }).click();
	await input('New page name').fill('Editions');
	await button('Create page').click();
	await expect(nav.locator('[aria-current=page]')).toHaveText('Editions');
	await expect(page.locator('header[data-layout=bar]')).toBeVisible();
	await nav.hover();
	await button('Edit header').click();
	await button('Move Editions').press('ArrowUp');
	await expect(input('Menu label 2')).toHaveValue('Editions');
	await sheet.getByRole('button', { name: 'Add link', exact: true }).click();
	await input('Link label').fill('Store');
	await input('Web address').fill('javascript:alert(1)');
	await button('Add to menu').click();
	await expect(sheet.getByRole('alert')).toBeVisible();
	await input('Web address').fill('shop.example.org');
	await button('Add to menu').click();
	await button('Edit Store link').click();
	await input('Web address').fill('shop.example.org/editions');
	await button('Save link').click();
	await button('Move Store').press('ArrowUp');
	await expect(input('Menu label 3')).toHaveValue('Store');
	await button('Remove Editions from menu').click();
	await expect(button('Show Editions in menu')).toBeVisible();
	await shot('options');
	await page.keyboard.press('Escape');
	await nav.getByText('Journal').click();
	await expect(page.locator('header[data-layout=bar]')).toBeVisible();
	await expect(input('Site name')).toHaveValue('Lucent Press');
	await button('Structure').click();
	await page.getByRole('tab', { name: 'Sections' }).click();
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await page.getByRole('radio', { name: 'Hero', exact: true }).click();
	await button('Structure').click();
	await input('Hero title').fill('Where the dunes begin');
	await page
		.locator('[data-story=hero]')
		.getByRole('textbox', { name: 'Description' })
		.fill('Field notes from the shifting shores of the North Sea.');
	await button('Preview').click();
	await expect(nav.getByRole('link', { name: 'Store' })).toHaveAttribute(
		'href',
		'https://shop.example.org/editions'
	);
	await expect(nav).not.toContainText('Editions');
	await shot('horizontal');
	await button('Edit').click();
	await nav.hover();
	await button('Edit header').click();
	await button('Sidebar').click();
	await page.keyboard.press('Escape');
	await expect(
		page.locator('[data-profile]').getByRole('textbox', { name: 'Description' })
	).toHaveValue('An independent publisher of essays and field guides.');
	await button('Preview').click();
	await shot('rail');
	await button('Edit').click();
	await nav.hover();
	await button('Edit header').click();
	await button('No header').click();
	await page.keyboard.press('Escape');
	await expect(nav).toHaveCount(0);
	await button('Undo').click();
	await expect(nav).toContainText('Journal');
	await page.locator('[data-guest-draft="saved"]').waitFor();
	await page.reload();
	await expect(nav).toContainText('Store', { timeout: 60000 });
	await expect(nav).not.toContainText('Editions');
	await page.setViewportSize({ width: 320, height: 740 });
	await nav.hover();
	await button('Edit header').click();
	await button('Centered').click();
	await page.keyboard.press('Escape');
	await button('Preview').click();
	await expect(page.locator('[data-layout=center]')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Lucent Press' })).toBeVisible();
	await shot('phone');
	await button('Edit').click();
	await nav.hover();
	await button('Edit header').click();
	await button('Floating').click();
	await page.getByText('Fade in on arrival').click();
	await page.keyboard.press('Escape');
	await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
	await button('Preview').click();
	await expect(page.locator('[data-layout=floating]')).toBeVisible();
	const menu = await nav.boundingBox();
	const heading = await page.getByRole('heading', { name: 'Where the dunes begin' }).boundingBox();
	expect(menu!.y + menu!.height).toBeLessThan(heading!.y);
	await expect(page.locator('[data-header-fade]')).toHaveCSS('animation-name', 'none');
	await shot('floating');
});
