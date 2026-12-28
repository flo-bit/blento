import { expect, test, type Locator, type Page } from '@playwright/test';
import { addCarousel } from './fixtures/gallery.ts';
import { start } from './fixtures/start.ts';

test.skip(!!process.env.E2E_PDS, 'Local writes-off picker tests only.');
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const pds = 'https://pds.example';
const documents = 'site.standard.document';
const publications = 'site.standard.publication';
const bufo = 'io.zzstoatzz.status.record';
const statusphere = 'xyz.statusphere.status';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const record = (collection: string, value: object) => ({
	uri: `at://${did}/${collection}/note`,
	cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
	value: { $type: collection, ...value }
});

// Neither the discovery route nor any external read may reach the network.
async function intercept(
	page: Page,
	baseURL: string | undefined,
	collections?: string[],
	failed = false
) {
	const origin = new URL(baseURL!).origin;
	if (new URL(origin).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const calls = { discovery: [] as string[], reads: [] as string[], external: [] as string[] };
	await page.routeWebSocket(/.*/, () => {});
	await page.route(/^https?:/, async (route) => {
		const request = route.request();
		const url = new URL(request.url());
		if (request.method() !== 'GET') {
			await route.abort();
			if (url.pathname !== '/api/csp-report') throw Error(`Unexpected request: ${url}`);
			return;
		}
		if (url.origin === origin) {
			if (collections && url.pathname === '/src/routes/edit/try/+page.svelte')
				return route.fulfill({
					contentType: 'text/javascript',
					body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
				});
			if (url.pathname === '/api/article-discovery') {
				const address = url.searchParams.get('url')!;
				calls.discovery.push(address);
				return route.fulfill({ json: { kind: 'article', url: address, title: 'Mock article' } });
			}
			if (url.pathname === '/api/session')
				return route.fulfill({ json: { did: collections ? did : null } });
			if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_app/remote/')) {
				await route.abort();
				throw Error(`Unexpected lookup: ${url}`);
			}
			return route.continue();
		}
		if (collections && url.href === `https://plc.directory/${did}`)
			return route.fulfill({
				json: { id: did, service: [{ id: '#atproto_pds', serviceEndpoint: pds }] }
			});
		if (collections && url.origin === pds && url.searchParams.get('repo') === did) {
			if (url.pathname.endsWith('.describeRepo'))
				return route.fulfill({
					json: { did, handle: 'owner.example', didDoc: {}, handleIsCorrect: true, collections }
				});
			if (url.pathname.endsWith('.listRecords')) {
				const type = url.searchParams.get('collection')!;
				calls.reads.push(type);
				if (type === publications && failed) return route.fulfill({ status: 503, json: {} });
				const records =
					type === documents
						? [
								record(type, {
									site: 'https://garden.example',
									path: '/note',
									title: 'A standalone note',
									publishedAt: '2026-01-01T00:00:00.000Z'
								})
							]
						: type === bufo
							? [record(type, { emoji: '🐸' })]
							: [];
				return route.fulfill({ json: { records } });
			}
		}
		if (['fetch', 'xhr'].includes(request.resourceType())) calls.external.push(url.href);
		return route.abort();
	});
	return calls;
}

async function open(
	page: Page,
	baseURL: string | undefined,
	collections?: string[],
	failed = false
) {
	const calls = await intercept(page, baseURL, collections, failed);
	await page.goto(collections ? '/edit/try?picker' : '/edit/try?layout=blank');
	if (!collections) await start(page, 'Grid');
	await page.locator('[data-section=grid] [data-free]').first().click();
	return calls;
}

// Dispatch the browser's two events together, including single-line sanitization, without
// reading or changing the machine's clipboard. Also simulate missing and inconsistent data.
async function paste(field: Locator, raw: string | null, inserted = raw!, replace = true) {
	await field.evaluate(
		(node: HTMLInputElement, { raw, inserted, replace }) => {
			if (replace) node.select();
			else node.setSelectionRange(node.value.length, node.value.length);
			const clipboardData = raw === null ? null : new DataTransfer();
			if (raw !== null) clipboardData!.setData('text/plain', raw);
			if (
				!node.dispatchEvent(
					new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData })
				)
			)
				return;
			node.setRangeText(inserted, node.selectionStart!, node.selectionEnd!, 'end');
			node.dispatchEvent(
				new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: inserted })
			);
		},
		{ raw, inserted, replace }
	);
}

for (const layout of ['List', 'Grid'] as const) {
	test(`${layout} filters pasted profiles and keeps the original Link fallback`, async ({
		page,
		baseURL
	}) => {
		const calls = await intercept(page, baseURL);
		await page.goto('/edit/try');
		await start(page, layout);
		const search = page.getByLabel('Search, or paste a link');
		const add = button(page, 'Add content');
		const profile = 'https://www.instagram.com/example';
		const option = (name: string) => page.getByRole('option').filter({ hasText: name });
		await add.click();
		await paste(search, profile);
		await expect(option('Add as Big social icon')).toHaveCount(layout === 'List' ? 0 : 1);
		await expect(option('Add as Link')).toBeVisible();
		await option('Add as Social icons').click();
		await expect(page.locator('[data-social-icons] [data-icon-index]')).toHaveCount(1);
		await button(page, 'Undo').click();
		await expect(page.locator('[data-node]')).toHaveCount(0);
		await add.click();
		await paste(search, profile);
		await option('Add as Link').click();
		await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Link');
		await button(page, 'Preview').click();
		await expect(page.locator(`[data-preview] a[href="${profile}"]`)).toBeVisible();
		expect(calls).toEqual({ discovery: [], reads: [], external: [] });
	});
}

test('Carousel picker inserts links before, between and after slides in paste order', async ({
	page,
	baseURL
}) => {
	const calls = await intercept(page, baseURL);
	await page.goto('/edit/try');
	await start(page);
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await addCarousel(page);
	const rail = page.locator('[data-layout=carousel]');
	const cards = rail.locator('[data-node]');
	const urls = ['one', 'two', 'three', 'four', 'five'].map((id) => `https://example.org/${id}`);
	async function insert(trigger: string, ...addresses: string[]) {
		await button(page, trigger).click();
		await paste(page.getByLabel('Search, or paste a link'), addresses.join('\n'));
		await page
			.getByRole('option', { name: addresses.length > 1 ? /^Add 2 items/ : /^Add as Link/ })
			.click();
	}
	await insert('Add content', urls[3]);
	await expect(button(page, 'Insert before slide 1')).toBeInViewport({ ratio: 1 });
	await insert('Insert before slide 1', urls[0]);
	await insert('Insert before slide 2', urls[1], urls[2]);
	await expect(cards).toHaveCount(4);
	await page.getByRole('banner').getByRole('button', { name: 'Undo' }).click();
	await expect(cards).toHaveCount(2);
	await button(page, 'Redo').click();
	await expect(cards).toHaveCount(4);
	await insert('Add content', urls[4]);
	await expect(cards).toHaveCount(5);
	await button(page, 'Preview').click();
	await expect
		.poll(() =>
			rail.locator('a[href]').evaluateAll((links) => links.map((a) => a.getAttribute('href')))
		)
		.toEqual(urls);
	expect(calls).toEqual({ discovery: [], reads: [], external: [] });
});

test('mixed sources in Add keep single-link choices out of a batch', async ({ page, baseURL }) => {
	const calls = await open(page, baseURL);
	const field = page.getByLabel('Search, or paste a link');
	const channel = 'https://www.youtube.com/@example';
	const article = 'https://example.org/blog/story';
	await paste(field, channel);
	await expect(page.locator('[data-choice=channel]')).toBeVisible();
	await paste(field, article);
	await expect(page.locator('[data-choice=channel]')).toHaveCount(0);
	await expect(page.locator('[data-choice=lookup-articles]')).toBeVisible();
	await paste(
		field,
		[
			'https://open.spotify.com/track/abc',
			'https://youtu.be/abcd1234XYZ?si=secret',
			article,
			channel
		].join('\n')
	);
	await expect(page.locator('[data-choice=lookup-articles]')).toHaveCount(0);
	await expect(page.locator('[data-choice=batch]')).toContainText('Add 4 items');
	expect(calls.discovery).toEqual([]);
	await field.press('Enter');
	const cards = page.locator('[data-section=grid] [data-node]');
	await expect(cards).toHaveCount(4);
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(cards).toHaveCount(0);
	await page.getByTitle('Redo', { exact: true }).click();
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
	await expect(cards).toHaveCount(4);
	const saved = await page.evaluate(async () => {
		const guest = '/src/lib/page-editor/guest.ts';
		const { readTrial } = await import(guest);
		return (await readTrial()).doc;
	});
	const grid = saved.pages[0].value.sections.find((s: { preset?: string }) => s.preset === 'grid');
	expect(grid.children).toMatchObject([
		{ content: { provider: 'spotify' } },
		{ content: { provider: 'youtube' } },
		{ content: { $type: 'page.atmo.content#link', uri: article } },
		{ content: { $type: 'page.atmo.content#link', uri: channel } }
	]);
	expect(JSON.stringify(grid)).not.toContain('secret');
});

const album = 'https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';
const musicField = (page: Page) => page.getByLabel('Song, album or playlist link');

test('Music accepts links without a lookup and preserves keyboard navigation and Undo', async ({
	page,
	baseURL
}) => {
	const calls = await open(page, baseURL);
	const music = page.locator('[data-tile=music]');
	const field = musicField(page);
	const cards = page.locator('[data-section=grid] [data-node]');
	const options = page.getByRole('option');
	await music.press('Enter');
	await expect(field).toBeFocused();
	await expect(page.getByRole('link', { name: /Share your music/ })).toHaveAttribute(
		'href',
		'https://plyr.fm/'
	);
	await expect(page.getByRole('dialog').locator('iframe,audio,video')).toHaveCount(0);
	await expect(button(page, 'Try album')).toHaveCount(0);
	await field.fill(album);
	await expect(options).toHaveText([/Add as Album/, /Add as plyr.fm player/, 'Add as Link']);
	await field.fill('https://plyr.fm/album/');
	const suffix = album.split('/').at(-1)!;
	await paste(field, suffix, suffix, false);
	await expect(options.first()).toHaveText(/Add as Album/);
	await field.fill('https://user:pass@plyr.fm/track/1');
	await expect(options).toHaveCount(0);
	await field.fill('Spotify');
	await expect(options).toHaveText([/Spotify/]);
	for (const url of [
		'https://example.org/song',
		'https://example.org/open.spotify.com/album/abc',
		'https://example.org/?next=https://music.apple.com/us/album/demo/1234'
	]) {
		await field.fill(url);
		await expect(options).toHaveText(['Add as Link']);
	}
	await field.fill('https://open.spotify.com/album/abc');
	await expect(options).toHaveText(['Add as Spotify', 'Add as Link']);
	await field.press('ArrowDown');
	await expect(options.last()).toHaveAttribute('aria-selected', 'true');
	await button(page, 'Back').click();
	await expect(music).toBeFocused();
	await expect(page.getByLabel('Search, or paste a link')).toHaveValue('');
	await music.press('Enter');
	await paste(
		field,
		'https://open.spotify.com/album/abc\nhttps://music.apple.com/us/album/demo/1234'
	);
	await expect(options).toHaveText([/Add 2 items.*Spotify, Apple Music/]);
	await expect(cards).toHaveCount(0);
	expect(calls).toEqual({ discovery: [], reads: [], external: [] });
	await field.press('Enter');
	await expect(cards).toHaveCount(2);
	await page.getByRole('banner').getByRole('button', { name: 'Undo' }).click();
	await expect(cards).toHaveCount(0);
});

test('Music batches keep unrelated URLs as Links without uploads or nested provider requests', async ({
	page,
	baseURL
}) => {
	const calls = await open(page, baseURL);
	const cover = 'https://example.org/cover.jpg';
	const nested = 'https://example.org/share?next=https://youtu.be/abcd1234XYZ';
	const unexpected: string[] = [];
	page.on('request', (request) => {
		const url = new URL(request.url());
		if (url.href === cover || /(?:youtube\.com|youtu\.be|ytimg\.com)$/.test(url.hostname))
			unexpected.push(url.href);
	});
	await page.locator('[data-tile=music]').click();
	const field = musicField(page);
	const options = page.getByRole('option');
	await field.fill(nested);
	await expect(options).toHaveText(['Add as Link']);
	await paste(field, `${album}\n${cover}`);
	await expect(options).toHaveText([/Add 2 items.*plyr.fm playlist, Link/]);
	await paste(field, `${album}\n${cover}\n${nested}`);
	await expect(options).toHaveText([/Add 3 items.*plyr.fm playlist, 2 × Link/]);
	expect(calls).toEqual({ discovery: [], reads: [], external: [] });
	await field.press('Enter');
	const cards = page.locator('[data-section=grid] [data-node]');
	await expect(cards).toHaveCount(3);
	await page.getByTitle('Undo', { exact: true }).click();
	await expect(cards).toHaveCount(0);
	await page.getByTitle('Redo', { exact: true }).click();
	await expect(cards).toHaveCount(3);
	await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
	await page.reload();
	await expect(cards).toHaveCount(3);
	const saved = await page.evaluate(async () => {
		const guest = '/src/lib/page-editor/guest.ts';
		const { readTrial } = await import(guest);
		return (await readTrial()).doc;
	});
	expect(saved.tasks).toEqual([]);
	const grid = saved.pages[0].value.sections.find((s: { preset?: string }) => s.preset === 'grid');
	expect(grid.children).toMatchObject([
		{ content: { provider: 'plyrfm', uri: album } },
		{ content: { $type: 'page.atmo.content#link', uri: cover } },
		{ content: { $type: 'page.atmo.content#link', uri: nested } }
	]);
	expect(unexpected).toEqual([]);
	expect(calls.external.every((href) => new URL(href).pathname.endsWith('.getAlbum'))).toBe(true);
});

test('Music keeps owner listening shortcuts and limits Carousel to fitting providers', async ({
	page,
	baseURL
}) => {
	const calls = await open(page, baseURL, ['fm.teal.alpha.feed.play', 'app.rocksky.scrobble']);
	await page.locator('[data-tile=music]').click();
	const listening = page.locator('[data-group="Listening history"]');
	await expect(
		listening.locator('[data-tile=recentTealFMPlays][title="On your account"]')
	).toBeVisible();
	await expect(
		listening.locator('[data-tile=recentRockskyPlays][title="On your account"]')
	).toBeVisible();
	await musicField(page).fill('https://soundcloud.com/artist/track');
	await expect(page.getByRole('option')).toHaveText(['Add as SoundCloud', 'Add as Link']);
	await musicField(page).clear();
	await page.locator('[data-tile=listenbrainz]').click();
	await button(page, 'Back').click();
	await expect(page.locator('[data-tile=listenbrainz]')).toBeFocused();
	await page.keyboard.press('Escape');
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await addCarousel(page);
	await page.locator('[data-layout=carousel]').getByRole('button', { name: 'Add content' }).click();
	await page.locator('[data-tile=music]').click();
	await expect(button(page, 'Try album')).toHaveCount(0);
	await expect(page.locator('[data-tile=recentRockskyPlays]')).toHaveCount(0);
	await musicField(page).fill(album);
	await expect(page.getByRole('option')).toHaveText(['Add as Link']);
	await musicField(page).fill('https://open.spotify.com/playlist/abc');
	await expect(page.getByRole('option')).toHaveText(['Add as Spotify', 'Add as Link']);
	await paste(musicField(page), `${album}\nhttps://open.spotify.com/playlist/abc`);
	await expect(page.getByRole('option')).toHaveText([/Add 2 items.*Link, Spotify/]);
	expect(calls).toEqual({ discovery: [], reads: [], external: [] });
});

test.describe('Music on touch screens', () => {
	test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
	test('opens without the keyboard and saves an explicit plain link choice', async ({
		page,
		baseURL
	}) => {
		await open(page, baseURL);
		await page.locator('[data-tile=music]').tap();
		await expect(musicField(page)).not.toBeFocused();
		await musicField(page).tap();
		await paste(musicField(page), album);
		await page.getByRole('option', { name: 'Add as Link' }).tap();
		await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Link');
		await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
		await page.reload();
		await button(page, 'Preview').tap();
		await expect(page.locator(`[data-preview] a[href="${album}"]`)).toBeVisible();
	});
});

for (const width of [1360, 390])
	test.describe(`Article at ${width}`, () => {
		test.use({ viewport: { width, height: 850 }, hasTouch: width === 390 });
		test('guest pastes a blog and reloads recent articles without repeating discovery', async ({
			page,
			baseURL
		}) => {
			const calls = await open(page, baseURL);
			const url = 'https://garden.example/blog';
			const feed = `${url}/feed/`;
			const items = [
				{ title: 'The orchard', link: `${url}/spring`, publishedAt: '2026-03-01T00:00:00Z' }
			];
			await page.route('**/api/article-discovery?*', (route) => {
				calls.discovery.push(new URL(route.request().url()).searchParams.get('url')!);
				return route.fulfill({ json: { kind: 'site', url, feed, title: 'Garden' } });
			});
			await page.route('https://api.atmo.tools/xrpc/tools.atmo.api.getRssFeed?*', (route) => {
				calls.reads.push(new URL(route.request().url()).searchParams.get('url')!);
				return route.fulfill({ json: { feed: { url: feed }, items } });
			});
			await page.locator('[data-tile=app-articles]').click();
			const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
			await paste(field, `${url}?token=private`);
			await field.press('Enter');
			await expect(page.getByText('Enter a public link or an Atmosphere handle.')).toBeVisible();
			await paste(field, url);
			await expect(button(page, items[0].title)).toBeVisible();
			await expect(button(page, 'Add as article')).toBeVisible();
			await button(page, 'Recent articles').click();
			const card = page.locator('[data-section=grid] [data-node]').first();
			await expect(card).toContainText(items[0].title);
			await expect(page.locator('[data-guest-draft=saved]')).toBeAttached();
			calls.reads.length = 0;
			await page.reload();
			await expect(card).toContainText(items[0].title);
			expect(calls.discovery).toEqual([url]);
			expect(new Set(calls.reads)).toEqual(new Set([feed]));
			expect(calls.external).toEqual([]);
		});
		test('guest adds, cancels and replaces a public article, then undoes and reloads', async ({
			page,
			baseURL
		}) => {
			const calls = await open(page, baseURL);
			const first = 'https://notes.substack.com/p/spring';
			const second = 'https://medium.com/@notes/autumn';
			await paste(page.getByLabel('Search, or paste a link'), first);
			await page.locator('[data-choice=lookup-articles]').click();
			await button(page, 'Mock article').click();
			const card = page.locator('[data-section=grid] [data-node]').first();
			await expect(card).toContainText('Mock article');
			const change = async () => {
				if (!(await button(page, 'Change article').isVisible())) await card.click();
				await button(page, 'Change article').click();
				await paste(page.getByLabel('Article, blog, feed or Atmosphere handle'), second);
				await expect(button(page, 'Mock article')).toBeVisible();
			};
			await change();
			await page.keyboard.press('Escape');
			await expect(card).toContainText('notes.substack.com');
			await change();
			await button(page, 'Mock article').click();
			await expect(card).toContainText('medium.com');
			await button(page, 'Undo').click();
			await expect(card).toContainText('notes.substack.com');
			await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
			await page.reload();
			await expect(card).toContainText('notes.substack.com', { timeout: 30000 });
			await button(page, 'Preview').click();
			await expect(page.locator(`a[href="${first}"]`)).toBeVisible();
			expect(calls.discovery).toEqual([first, second, second]);
			expect(calls.external).toEqual([]);
		});
	});

async function canvasPaste(page: Page, href: string) {
	await page.evaluate((href) => {
		const data = new DataTransfer();
		data.setData('text/plain', href);
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })
		);
	}, href);
}

test('canvas paste distinguishes Substack and Medium articles from profiles', async ({
	page,
	baseURL
}) => {
	const calls = await intercept(page, baseURL);
	await page.goto('/edit/try');
	await start(page, 'Grid');
	const lookup = page.locator('[data-choice=lookup-articles]');
	for (const [article, profile] of [
		['https://notes.substack.com/p/my-article', 'https://notes.substack.com/'],
		['https://medium.com/@author/my-article-123', 'https://medium.com/@author']
	]) {
		await canvasPaste(page, article);
		await expect(lookup).toBeVisible();
		await expect(page.locator('[data-node]')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(lookup).toHaveCount(0);
		await canvasPaste(page, profile);
		await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Big social icon');
		await button(page, 'Undo').click();
	}
	expect(calls.discovery).toEqual([]);
});

test('private addresses require a deliberate public link choice', async ({ page, baseURL }) => {
	const calls = await intercept(page, baseURL);
	await page.goto('/edit/try');
	await start(page, 'Grid');
	const field = page.getByLabel('Search, or paste a link');
	const secret = 'https://example.org/blog/post?token=secret';
	await canvasPaste(page, `https://example.org/\n${secret}`);
	await expect(page.locator('[data-node]')).toHaveCount(0);
	await canvasPaste(page, secret);
	await expect(field).toHaveValue(secret);
	for (const href of [
		'https://vimeo.com/123/hash',
		'https://player.vimeo.com/video/123?h=secret',
		'https://youtube.com/@Example#access_token=secret',
		`https://example.org/\n${secret}`,
		secret
	]) {
		await paste(field, href);
		await field.press('Enter');
		await expect(page.getByText(/Anyone can see the full address/)).toBeVisible();
		await expect(page.locator('[data-node], [data-choice]')).toHaveCount(0);
	}
	await button(page, 'Add as public link').click();
	await expect(page.locator('[data-node]')).toHaveAttribute('aria-label', 'Link');
	await button(page, 'Preview').click();
	await expect(page.locator(`[data-preview] a[href="${secret}"]`)).toBeVisible();
	expect(calls).toEqual({ discovery: [], reads: [], external: [] });
});

test('channel paste respects implicit and selected Lists and a selected Carousel', async ({
	page,
	baseURL
}) => {
	await intercept(page, baseURL);
	await page.goto('/edit/try');
	await start(page, 'List');
	const href = 'https://youtube.com/channel/UCabcdefghijklmnopqrstuv';
	await page.route('**/tools.atmo.api.getRssFeed*', (route) =>
		route.fulfill({ json: { items: [] } })
	);
	const latest = button(page, 'Latest video');
	await page.reload();
	await expect(page.locator('[data-plus]')).toBeVisible();
	await canvasPaste(page, href);
	await latest.click();
	await expect(page.locator('[data-row]')).toHaveCount(1);
	await button(page, 'Undo').click();
	await canvasPaste(page, 'https://example.org/');
	await expect(page.locator('[data-row]')).toHaveCount(1);
	await canvasPaste(page, href);
	await expect(latest).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(latest).toHaveCount(0);
	await button(page, 'Add content').click();
	await paste(page.getByLabel('Search, or paste a link'), href);
	await page.locator('[data-choice=channel]').click();
	await latest.click();
	await expect(page.locator('[data-row]')).toHaveCount(2);
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await addCarousel(page);
	const rail = page.locator('[data-layout=carousel]');
	await expect(rail).toBeVisible();
	await canvasPaste(page, href);
	await expect(button(page, 'Recent videos')).toBeVisible();
	await expect(button(page, 'Carousel')).toHaveCount(0);
	await latest.click();
	await expect(rail.locator('[data-node]')).toHaveCount(1);
	await expect(page.getByLabel('Public video link')).toHaveCount(0);
});

test('canvas paste offers article or plain link before any lookup', async ({ page, baseURL }) => {
	const calls = await intercept(page, baseURL);
	await page.goto('/edit/try');
	await start(page);
	await canvasPaste(page, 'https://garden.example/posts/one');
	await expect(page.locator('[data-choice=lookup-articles]')).toBeVisible();
	expect(calls.discovery).toEqual([]);
	await page.locator('[data-choice=link]').click();
	await expect(page.locator('[data-row]')).toHaveCount(1);
	expect(calls.discovery).toEqual([]);
});

test('guest article lookup requires one verified replacement or explicit Find', async ({
	page,
	baseURL
}) => {
	const calls = await open(page, baseURL);
	const search = page.getByLabel('Search, or paste a link');
	const prefix = 'https://garden.example/posts/';
	const address = 'https://other.example/note';
	await search.fill(prefix);
	await paste(search, address, address, false);
	await expect(page.getByRole('button', { name: /^Find articles/ })).toHaveCount(0);
	await search.fill(prefix);
	await paste(search, 'other.example', 'other.example', false);
	await expect(page.locator('[data-choice=lookup-articles]')).toHaveCount(0);
	await paste(search, `${prefix}\n${address}`);
	await expect(page.getByRole('button', { name: /^Add 2 items/ })).toBeVisible();
	await search.clear();
	await button(page, 'Articles').click();
	const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await paste(field, address);
	await expect(button(page, 'Mock article')).toBeVisible();
	await field.fill(prefix);
	await paste(field, address, address, false);
	await expect(field).toHaveValue(prefix + address);
	await expect(button(page, 'Mock article')).toHaveCount(0);
	await paste(field, `${prefix}\nprivate`);
	await expect(field).toHaveValue(prefix + 'private');
	await paste(field, null, address);
	await field.evaluate((node: HTMLInputElement) => {
		node.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }));
	});
	await paste(field, address, prefix + 'changed');
	await paste(field, prefix + address);
	await field.fill(prefix);
	await paste(field, 'other.example', 'other.example', false);
	await page.waitForTimeout(500);
	expect(calls.discovery).toEqual([address]);
	await button(page, 'Find').click();
	await expect(button(page, 'Mock article')).toBeVisible();
	await paste(field, prefix + 'replacement');
	await expect
		.poll(() => calls.discovery)
		.toEqual([address, prefix + 'other.example', prefix + 'replacement']);
	expect(calls.external).toEqual([]);
	await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(0);
});

test('explicit picker handoff and a superseded paste cannot start stale lookups', async ({
	page,
	baseURL
}) => {
	const calls = await open(page, baseURL);
	const address = 'https://garden.example/posts/one';
	await paste(page.getByLabel('Search, or paste a link'), address);
	const find = page.locator('[data-choice=lookup-articles]');
	await expect(find).toBeVisible();
	expect(calls.discovery).toEqual([]);
	await find.click();
	await expect(button(page, 'Mock article')).toBeVisible();
	const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
	// The next edit arrives while the lookup's dynamic import is still queued.
	await field.evaluate((node: HTMLInputElement) => {
		const raw = 'https://garden.example/posts/two';
		const data = new DataTransfer();
		data.setData('text/plain', raw);
		node.select();
		node.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: data }));
		node.value = raw;
		node.dispatchEvent(
			new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: raw })
		);
		node.value += 'x';
		node.dispatchEvent(
			new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'x' })
		);
	});
	await expect(button(page, 'Mock article')).toHaveCount(0);
	await button(page, 'Back').click();
	await expect(find).toBeVisible();
	expect(calls.discovery).toEqual([address]);
	expect(calls.external).toEqual([]);
});

for (const failed of [false, true]) {
	test(`owner documents without a publication: ${failed ? 'failed read' : 'empty read'}`, async ({
		page,
		baseURL
	}) => {
		const calls = await open(page, baseURL, [documents], failed);
		const articles = page.locator(
			'[data-group=Media] [data-tile=app-articles][title="On your account"]'
		);
		await expect(articles).toBeVisible();
		expect(calls).toEqual({ discovery: [], reads: [], external: [] });
		await articles.click();
		await expect.poll(() => calls.reads).toContain(publications);
		if (failed) {
			await page.waitForTimeout(500);
			await expect(button(page, 'Latest article')).toHaveCount(0);
			await expect(button(page, 'Recent articles')).toHaveCount(0);
			expect(calls.reads).not.toContain(documents);
		} else {
			await expect(button(page, 'Latest article')).toBeVisible();
			await expect(button(page, 'Recent articles')).toBeVisible();
			await expect(button(page, 'A standalone note')).toBeVisible();
			await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(0);
			await button(page, 'Latest article').click();
			await expect(page.locator('[data-section=grid] [data-node]')).toHaveCount(1);
		}
		expect(calls.discovery).toEqual([]);
		expect(calls.external).toEqual([]);
	});
}

for (const status of [bufo, statusphere]) {
	test(`Now keeps owner Latest and only eligible status shortcuts for ${status}`, async ({
		page,
		baseURL
	}) => {
		await open(page, baseURL, [status, 'app.bsky.feed.post']);
		await page.locator('[data-group=Social] [data-tile=status]').click();
		await expect(
			page
				.locator('[data-action-row]')
				.filter({ hasText: status === bufo ? 'Bufo' : 'Statusphere' })
		).toContainText('On your account');
		await page.keyboard.press('Escape');
		await page.locator('[data-plus]').click();
		const search = page.getByLabel('Search, or paste a link');
		await search.fill('Now');
		// Inserting the layout schedules the owner's local preview refresh after 900ms.
		// Block it even on slower runs, without permitting any other picker request.
		await page.route(`${baseURL}/_app/remote/*/previewPage`, (route) => route.abort());
		await page.getByRole('button', { name: /^Now Layout/ }).click();
		const now = page.locator('[data-section=now]');
		await now.hover();
		await now.getByRole('button', { name: '+ Card', exact: true }).click();
		const posts = page.locator(
			'[data-group=Media] [data-tile=app-bluesky][title="On your account"]'
		);
		await expect(posts).toBeVisible();
		await expect(page.locator('[data-tile=status][title="On your account"]')).toHaveCount(
			status === bufo ? 0 : 1
		);
		await expect(page.locator('[data-tile=bufoStatus]')).toHaveCount(0);
		for (const value of [
			'@other.example',
			'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb',
			'https://bsky.app/profile/other.example',
			'https://bsky.app/profile/other.example/post/abc'
		]) {
			await search.fill(value);
			await expect(page.getByRole('button', { name: /^Add from Bluesky/ })).toHaveCount(0);
		}
		await search.clear();
		await posts.click();
		await expect(button(page, 'Latest post')).toBeVisible();
		await expect(now.locator('[data-node]')).toHaveCount(0);
	});
}
