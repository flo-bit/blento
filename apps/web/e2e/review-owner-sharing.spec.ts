import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';

test.skip(!!process.env.E2E_PDS, 'Local guest suite only.');
const owner = 'did:example:noor';
const base = '/p/noor.example.com';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

// The real renderer, session hint and layout gift. Serve the offline guest
// shell at the public address, replacing only its initial route component.
async function fixture(page: Page, baseURL: string | undefined, viewer?: string) {
	const { origin, hostname } = new URL(baseURL!);
	if (hostname !== '127.0.0.1') throw Error('Loopback only');
	if (viewer)
		await page.addInitScript(() => {
			document.cookie = 'signed_in=1; Path=/';
		});
	const log = {
		viewer,
		published: true,
		sessions: 0,
		images: 0,
		unavailable: false,
		shares: 0,
		errors: [] as string[]
	};
	page.on('pageerror', (error) => log.errors.push(error.message));
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		const path = url.pathname;
		if (url.origin !== origin || path === '/api/csp-report') return route.abort();
		if (request.method() !== 'GET') {
			log.errors.push(path);
			return route.abort();
		}
		if (path.startsWith(base) && request.isNavigationRequest()) {
			return route.fulfill({ response: await route.fetch({ url: `${origin}/edit/try` }) });
		}
		if (log.published && path === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/PublishedSite.svelte'`
			});
		if (path === '/api/session') {
			log.sessions++;
			return route.fulfill({ json: { did: log.viewer } });
		}
		if (path === '/api/share-address') {
			log.shares++;
			if (
				request.headers()['x-expected-did'] !== owner ||
				url.searchParams.get('host') !== 'noor.example.org'
			)
				log.errors.push('wrong address request');
			return route.fulfill({ json: 'https://noor.example.org/' });
		}
		if (path === `/${owner}/og.jpg`) {
			log.images++;
			if (log.unavailable) return route.fulfill({ status: 404 });
			return route.fulfill({
				path: 'src/lib/og/fixtures/bento-bento.jpg',
				contentType: 'image/jpeg'
			});
		}
		return route.continue();
	});
	return log;
}

for (const width of [1280, 320]) {
	test(`verified owner can share only the public link and download both PNGs at ${width}px`, async ({
		page,
		baseURL
	}, info) => {
		await page.setViewportSize({ width, height: width === 320 ? 660 : 850 });
		await page.emulateMedia({
			colorScheme: width === 320 ? 'dark' : 'light',
			reducedMotion: 'reduce'
		});
		await page.addInitScript((native) => {
			Object.defineProperty(navigator, 'clipboard', {
				value: {
					writeText: async (url: string) => {
						document.body.dataset.clip = url;
					}
				}
			});
			Object.defineProperty(navigator, 'share', {
				value: native
					? async (data: ShareData) => {
							document.body.dataset.shared = data.url;
						}
					: undefined
			});
		}, width === 320);
		const log = await fixture(page, baseURL, owner);
		await page.goto(`${base}/gallery?secret=token#draft`);
		const edit = page.getByRole('link', { name: 'Edit website' });
		await expect(edit).toHaveAttribute('href', '/noor.example.com/edit', { timeout: 45000 });
		await expect(edit).toBeInViewport({ ratio: 1 });
		const share = button(page, 'Share');
		await expect(share).toBeInViewport({ ratio: 1 });
		await expect(page.getByText('Build a page like this')).toHaveCount(0);
		expect(log).toMatchObject({ sessions: 1, images: 0, shares: 0 });
		await page.screenshot({ path: info.outputPath('owner.png') });
		await share.click();
		const dialog = page.getByRole('dialog', { name: 'Share website' });
		const href = 'https://noor.example.org/gallery';
		await expect(dialog).toContainText(href);
		await expect(dialog.getByAltText('Story preview')).toBeVisible();
		await expect(dialog.getByAltText('QR code')).toBeVisible();
		await expect(dialog).toBeInViewport({ ratio: 1 });
		expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
		await page.screenshot({ path: info.outputPath('share.png') });
		await button(page, 'Copy link').click();
		await expect(page.locator('body')).toHaveAttribute('data-clip', href);
		const native = dialog.getByRole('button', { name: 'Share', exact: true });
		if (width === 320) {
			await native.click();
			await expect(page.locator('body')).toHaveAttribute('data-shared', href);
		} else await expect(native).toHaveCount(0);
		await expect(dialog.getByRole('link', { name: 'Share on Bluesky' })).toHaveAttribute(
			'href',
			`https://bsky.app/intent/compose?text=${encodeURIComponent(href)}`
		);
		for (const [name, w, h] of [
			['QR code', 1024, 1024],
			['story image', 1080, 1920]
		] as const) {
			const pending = page.waitForEvent('download');
			await dialog.getByRole('link', { name: `Download ${name}` }).click();
			const download = await pending;
			const image = await readFile(await download.path());
			expect(image.toString('ascii', 1, 4)).toBe('PNG');
			expect([image.readUInt32BE(16), image.readUInt32BE(20)]).toEqual([w, h]);
			await download.saveAs(info.outputPath(download.suggestedFilename()));
		}
		await page.keyboard.press('Escape');
		await expect(share).toBeFocused();
		expect(log).toMatchObject({ sessions: 1, images: 1, shares: 1, errors: [] });
	});
}

test('a missing preview still yields a downloadable story, even in landscape', async ({
	page,
	baseURL
}, info) => {
	const log = await fixture(page, baseURL, owner);
	log.unavailable = true;
	await page.setViewportSize({ width: 660, height: 320 });
	await page.goto(base);
	await button(page, 'Share').click({ timeout: 45000 });
	const story = page.getByRole('link', { name: 'Download story image' });
	await expect(story).toBeEnabled();
	const pending = page.waitForEvent('download');
	await story.click();
	await (await pending).saveAs(info.outputPath('fallback.png'));
	await expect(story).toBeInViewport({ ratio: 1 });
	await page.keyboard.press('Escape');
	expect(log).toMatchObject({ images: 1, errors: [] });
});

test('no controls for a different session, missing session or demo', async ({ page, baseURL }) => {
	const log = await fixture(page, baseURL, 'did:example:other');
	for (const [viewer, query] of [
		['did:example:other', ''],
		['', ''],
		[owner, '?demo'],
		[owner, '?preset=minimal-1'],
		[owner, '?og-render=test']
	]) {
		log.viewer = viewer;
		await page.goto(base + query, { waitUntil: 'networkidle' });
		await expect(page.locator('[data-atmo-site]')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Edit website' })).toHaveCount(0);
		await expect(button(page, 'Share')).toHaveCount(0);
	}
	expect(log).toMatchObject({ sessions: 5, images: 0, shares: 0, errors: [] });
});

test('generic profile link sharing stays a QR dialog for visitors', async ({ page, baseURL }) => {
	const log = await fixture(page, baseURL);
	await page.goto(base);
	await page
		.getByRole('link', { name: 'Noor Haddad' })
		.click({ modifiers: ['Shift'], timeout: 45000 });
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByRole('link', { name: 'Download QR code' })).toBeVisible();
	await expect(dialog.getByText('Share on Bluesky')).toHaveCount(0);
	await expect(dialog.getByAltText('Story preview')).toHaveCount(0);
	expect(log).toMatchObject({ sessions: 0, images: 0, shares: 0, errors: [] });
});

test('an anonymous visitor can accept an opted-in layout without copying the owner', async ({
	page,
	baseURL
}, info) => {
	const log = await fixture(page, baseURL);
	await page.goto(`${base}?opt-in`);
	const link = page.getByRole('link', { name: 'Build a page like this' });
	await link.scrollIntoViewIfNeeded({ timeout: 45000 });
	await expect(page.getByRole('link', { name: 'Edit website' })).toHaveCount(0);
	await expect(button(page, 'Share')).toHaveCount(0);
	await expect(page.getByText('made with')).toHaveCount(0);
	const code = new URL((await link.getAttribute('href'))!).hash.slice(8);
	expect(Buffer.from(code, 'base64url').toString()).not.toMatch(
		/Noor|Haddad|did:|https?:|\.webp|Osaka|preview-/
	);
	await page.screenshot({ path: info.outputPath('visitor.png') });
	log.published = false;
	await link.click();
	await expect(page.getByRole('dialog', { name: 'A layout for you' })).toBeVisible({
		timeout: 45000
	});
	await button(page, 'Use this layout').click();
	await expect(page.locator('[data-section=section-1]')).toBeVisible();
	await expect(page.locator('body')).not.toContainText('Noor Haddad');
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	expect(log).toMatchObject({ sessions: 0, images: 0, shares: 0, errors: [] });
});
