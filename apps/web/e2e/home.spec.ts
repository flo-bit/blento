import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
	const origin = new URL(baseURL!).origin;
	await page.route(
		(url) => url.origin !== origin && /^https?:/.test(url.protocol),
		(route) => route.abort()
	);
	page.on('request', (request) => {
		if (request.method() === 'POST' && !request.url().endsWith('/api/csp-report'))
			throw new Error(`Unexpected request: ${request.url()}`);
	});
	await page.goto('/');
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled({
		timeout: 60000
	});
});

test('scroll and drag between editor examples and inspect a full page', async ({ page }) => {
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const rail = page.getByRole('group', { name: 'Website previews' });
	const position = () =>
		rail.evaluate(
			(el) =>
				Math.round(
					(el.scrollLeft * (el.childElementCount - 1) * 100) / (el.scrollWidth - el.clientWidth)
				) / 100
		);
	await expect.poll(position).toBe(3);
	await button('Preview Mina Mori').click();
	const preview = page.getByRole('dialog', { name: 'Mina Mori' });
	await expect(preview.getByRole('img')).toHaveAttribute('src', '/home/sites/mina-1360.webp');
	await page.keyboard.press('Escape');
	await expect(preview).toBeHidden();
	await rail.hover();
	const box = (await rail.boundingBox())!;
	const x = box.width * 0.3,
		y = box.y + box.height * 0.5;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 175, y, { steps: 5 });
	expect(await position()).toBeGreaterThan(2);
	expect(await position()).toBeLessThan(3);
	await page.mouse.move(x + 415, y, { steps: 6 });
	await page.mouse.up();
	await expect.poll(position).toBe(2);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await button('View full page: Salt air').press('Enter');
	await expect(page.getByRole('dialog', { name: 'Salt air' })).toBeVisible();
	await button('Close dialog').click();
	await button('Previous website').press('Enter');
	await expect.poll(position).toBe(1);
	await rail.hover();
	const before = await page.evaluate(() => window.scrollY);
	await page.mouse.wheel(0, 200);
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
	expect(await position()).toBe(1);
	// Native wheel momentum can carry past one site, especially in WebKit.
	await rail.hover();
	await page.mouse.wheel(420, 0);
	await expect.poll(position).toBeGreaterThanOrEqual(2);
});

test('edit the sample in place, move individual cards and undo without changing the site', async ({
	page
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const site = page.getByRole('region', { name: 'Example website editor' });
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const name = site.getByRole('textbox', { name: 'Example name' });
	const bio = site.getByRole('textbox', { name: 'Example bio' });
	const undo = button('Undo');
	await expect(undo).toBeDisabled();
	await name.fill('Theo Park');
	await name.press('Enter');
	await bio.fill('Changed my mind');
	await bio.press('Escape');
	await expect(bio).toHaveValue('Film nerd, dog dad, Lisbon.');
	await button('Latest post').click();
	await expect(site).toContainText('Theo Park');
	await expect(
		page.getByRole('region', { name: 'Live cards from Atmosphere apps' })
	).not.toContainText('Theo Park');
	const tram = button('Move tram photo');
	const map = button('Move map');
	const dog = button('Move dog photo');
	const x = async (target: typeof tram) => (await target.boundingBox())!.x;
	const before = await x(tram);
	const left = await x(map);
	const right = await x(dog);
	await dog.click();
	await map.click();
	await expect.poll(() => x(dog)).toBeCloseTo(left, 0);
	await expect.poll(() => x(map)).toBeCloseTo(right, 0);
	await expect.poll(() => x(tram)).toBe(before);
	await undo.click();
	await expect.poll(() => x(dog)).toBe(right);
	await tram.press('ArrowRight');
	await expect.poll(() => x(tram)).toBeGreaterThan(before);
	await undo.click();
	await expect.poll(() => x(tram)).toBe(before);
	await undo.click();
	await expect(button('Film ratings')).toHaveAttribute('aria-pressed', 'true');
	await undo.click();
	await expect(name).toHaveValue('Leo Santos');
	await expect(undo).toBeDisabled();
});

test('choose a live card, see the app wall and its sources, and start a guest draft', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 680 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	const site = page.getByRole('region', { name: 'Example website editor' });
	const story = page.getByRole('region', { name: 'Live cards from Atmosphere apps' });
	for (const [name, href] of Object.entries({
		Bluesky: 'https://bsky.app',
		'atmo.social': 'https://atmo.social',
		'atmo.watch': 'https://atmo.watch',
		Popfeed: 'https://popfeed.social',
		'atmo.rsvp': 'https://atmo.rsvp',
		'teal.fm': 'https://teal.fm',
		Rocksky: 'https://rocksky.app',
		Leaflet: 'https://leaflet.pub',
		pckt: 'https://pckt.blog',
		Grain: 'https://grain.social',
		Streamplace: 'https://stream.place',
		'plyr.fm': 'https://plyr.fm',
		npmx: 'https://npmx.dev'
	})) {
		await expect(story.getByRole('link', { name, exact: true }).first()).toHaveAttribute(
			'href',
			href
		);
	}
	await button('View full page: Mina Mori').click();
	await expect
		.poll(() =>
			page
				.getByRole('dialog')
				.getByRole('img')
				.evaluate((img: HTMLImageElement) => img.currentSrc)
		)
		.toContain('/mina-390.webp');
	await button('Close dialog').click();
	await expect(story.getByRole('img', { name: 'Night Bus' })).toBeVisible();
	// On a phone the wall is a short rail that scrolls sideways, not a long column.
	const wall = story.getByRole('figure');
	await expect(wall).toHaveCount(12);
	for (const [name, sources] of Object.entries({
		'Film ratings': ['atmo.watch', 'Popfeed'],
		'Latest post': ['Bluesky', 'atmo.social'],
		'Recent plays': ['teal.fm', 'Rocksky'],
		'Blog posts': ['Leaflet', 'pckt'],
		'Account collections': ['Bluesky', 'Grain', 'teal.fm']
	})) {
		await expect(story.getByRole('figure', { name }).getByRole('link')).toHaveText(sources);
	}
	const rail = await wall.evaluateAll((items) => {
		const parent = items[0].parentElement!;
		return { height: parent.clientHeight, scrolls: parent.scrollWidth > parent.clientWidth * 2 };
	});
	expect(rail.scrolls).toBe(true);
	expect(rail.height).toBeLessThan(680);
	await expect(site.getByRole('img', { name: 'Night Bus' })).toHaveCount(0);
	const live = button('Move live card');
	await live.evaluate((el) => el.scrollIntoView({ block: 'center' }));
	const first = (await live.boundingBox())!;
	await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
	await page.mouse.down();
	await page.mouse.move(first.x - first.width / 2, first.y - first.height / 2, { steps: 6 });
	await page.mouse.up();
	await expect.poll(async () => (await live.boundingBox())!.x).toBeLessThan(first.x);
	await button('Shuffle layout').click();
	await button('Latest post').press('Enter');
	await expect(site).toContainText('last tram home');
	await expect(story.getByText('I found a cinema that lets you bring your dog.')).toBeVisible();
	await expect(story.getByText('Rooftop film club', { exact: true })).toBeVisible();
	await button('Events').click();
	await expect(site).toContainText('Summer screenings');
	expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
	await page.reload();
	await expect(button('Film ratings')).toHaveAttribute('aria-pressed', 'true');
	await button('Sign in').click();
	await expect(page.getByRole('dialog')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Make yours for free' }).first().click();
	await expect(page.getByRole('heading', { name: 'Let’s make your page.' })).toBeVisible({
		timeout: 60000
	});
});
