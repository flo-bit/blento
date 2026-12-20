import { start } from './fixtures/start.ts';
import { expect, test, type Page } from '@playwright/test';

// Editing a connected section in place: every valid choice changes the page at once.
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const actor = {
	did: 'did:plc:abcdefghijklmnopqrstuvwx',
	handle: 'river.example',
	displayName: 'River Lane'
};
const second = {
	did: 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb',
	handle: 'harbor.example',
	displayName: 'Harbor'
};
const late = {
	did: 'did:plc:cccccccccccccccccccccccc',
	handle: 'late.example',
	displayName: 'Late'
};
const origin = 'https://journal.example';
const photo = 'https://cdn.bsky.app/studio.webp';
const items = [
	'A walk through Kyoto',
	'Notes from the ferry',
	'Spring in the studio',
	'A quiet afternoon',
	'Late trains'
].map((title, i) => ({
	title,
	link: `${origin}/entry/${i}`,
	date: `2026-04-0${9 - i}T00:00:00Z`,
	summary: 'A pocket sketchbook and a camera, just before sunset.',
	...(i < 3 && { image: photo })
}));
const shots = '/tmp/atmo-connected-layouts';
const shot = (page: Page, name: string) =>
	page.screenshot({ path: `${shots}/${name}.png` }).catch(() => {});

function post(who: typeof actor, i: number, media: boolean) {
	return {
		post: {
			uri: `at://${who.did}/app.bsky.feed.post/p${i}${media ? 'm' : ''}`,
			cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
			author: who,
			embed: media
				? {
						$type: 'app.bsky.embed.images#view',
						images: [{ thumb: photo, fullsize: photo, alt: `Photo ${i}` }]
					}
				: undefined,
			record: {
				$type: 'app.bsky.feed.post',
				text: `${media ? 'Photo' : 'Post'} ${i} from ${who.displayName}`,
				createdAt: `2026-04-0${5 - i}T10:00:00Z`
			},
			indexedAt: `2026-04-0${5 - i}T10:00:00Z`
		}
	};
}

test.skip(!!process.env.E2E_PDS, 'Offline guest suite only.');
test.beforeEach(async ({ page, baseURL }) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local Vite only');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request(),
			url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (url.origin === new URL(baseURL!).origin) return route.continue();
		if (url.href === photo)
			return route.fulfill({ path: 'static/home/lisbon.webp', contentType: 'image/webp' });
		if (url.pathname.endsWith('getRssFeed'))
			return route.fulfill({ json: { feed: { url: `${origin}/rss` }, items } });
		if (url.pathname.endsWith('searchActorsTypeahead'))
			return route.fulfill({
				json: { actors: url.searchParams.get('q')?.startsWith('har') ? [second] : [actor] }
			});
		if (url.pathname.endsWith('getProfile')) {
			const id = url.searchParams.get('actor');
			// A slow lookup, answered only after the test has moved on.
			if (id === late.handle)
				return new Promise<void>((resolve) =>
					setTimeout(() => resolve(route.fulfill({ json: late }).catch(() => {})), 2500)
				);
			if (id === late.did) return route.fulfill({ json: late });
			return route.fulfill({
				json: id === second.did || id === second.handle ? second : actor
			});
		}
		if (url.pathname.endsWith('getAuthorFeed')) {
			const who = url.searchParams.get('actor') === second.did ? second : actor;
			const media = url.searchParams.get('filter') === 'posts_with_media';
			return route.fulfill({ json: { feed: [0, 1, 2, 3].map((i) => post(who, i, media)) } });
		}
		return route.abort();
	});
	await page.goto('/edit/try');
	await start(page, 'Blank');
});

/** A Bluesky section for River, made through the existing creation flow. */
async function blueskySection(page: Page) {
	await page.locator('[data-plus]').click();
	await button(page, 'Posts').click();
	const input = page.getByPlaceholder(/Handle/);
	await input.fill(actor.handle);
	await input.press('Enter');
	await page.locator('[data-action-row]').filter({ hasText: 'Recent posts' }).click();
	const section = page.locator('[data-section]').first();
	await expect(section).toContainText('Post 0 from River');
	return section;
}

async function openSources(page: Page, section: ReturnType<Page['locator']>) {
	await section.hover().catch(() => {});
	await section.locator('[data-source-button]').click();
	return page.locator('[data-source-editor]');
}

for (const size of [
	{ name: 'desktop', viewport: { width: 1360, height: 900 } },
	{ name: 'phone-390', viewport: { width: 390, height: 844 }, touch: true },
	{ name: 'phone-320', viewport: { width: 320, height: 640 }, touch: true }
])
	test.describe(size.name, () => {
		test.use({
			viewport: size.viewport,
			hasTouch: !!size.touch,
			isMobile: !!size.touch,
			colorScheme: size.name === 'phone-390' ? 'dark' : 'light'
		});
		test('source and layout change the page at once, with Undo', async ({ page }) => {
			const section = await blueskySection(page);
			await section.click({ position: { x: 20, y: 40 } });
			const trigger = section.locator('[data-source-button]');
			await expect(trigger).toContainText('@river.example');
			await expect(trigger).toHaveAccessibleName('Source: Bluesky @river.example');
			const handle = section.locator('[data-section-handle]');
			expect((await handle.boundingBox())!.width).toBeLessThanOrEqual(size.viewport.width);
			await shot(page, `${size.name}-handle`);

			// Layout: visual choices drawn from the current posts.
			await section.locator('[data-layout-button]').click();
			const layouts = page.locator('[data-layout-choice]');
			await expect(layouts).toHaveCount(5);
			await expect(page.locator('[data-layout-choice=gallery]')).toHaveCount(0);
			await shot(page, `${size.name}-layouts`);
			await page.locator('[data-layout-choice=list]').click();
			await expect(section.locator('[data-feed-layout=list]')).toBeVisible();
			await page.locator('[data-layout-choice=featured]').click();
			await expect(section.locator('[data-feed-layout=featured]')).toBeVisible();
			await page.keyboard.press('Escape');
			await expect(section.locator('[data-layout-button]')).toHaveAccessibleName(
				'Layout: Featured'
			);
			await shot(page, `${size.name}-featured`);

			// Source: count and kind apply at once; Undo restores each step.
			const editor = await openSources(page, section);
			await expect(editor).toContainText('@river.example');
			await editor.getByRole('button', { name: 'Show fewer' }).first().click();
			await editor.getByRole('button', { name: 'Show fewer' }).first().click();
			await expect(editor.locator('output').first()).toHaveText('3');
			await expect(section.locator('[data-feed-layout=featured] article')).toHaveCount(3);
			await editor.getByRole('button', { name: 'Photos', exact: true }).click();
			await expect(section).toContainText('Photo 0 from River');
			await shot(page, `${size.name}-sources`);
			await page.keyboard.press('Escape');
			await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
			await expect(section).toContainText('Post 0 from River');
			await expect(section.locator('[data-feed-layout=featured] article')).toHaveCount(3);
			await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
			await expect(section.locator('[data-feed-layout=featured] article')).toHaveCount(4);
		});
	});

test('Back keeps the selected tile, search and nested source controls in reach', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await page.locator('[data-plus]').click();
	const tile = page.locator('[data-tile="app-articles"]');
	await tile.scrollIntoViewIfNeeded();
	const top = (await tile.boundingBox())!.y;
	await tile.click();
	await button(page, 'Back').click();
	await expect(tile).toBeFocused();
	expect(Math.abs((await tile.boundingBox())!.y - top)).toBeLessThan(2);
	const search = page.getByLabel('Search, or paste a link');
	await search.fill('rss');
	await search.press('Enter');
	await button(page, 'Back').click();
	await expect(search).toHaveValue('rss');
	await expect(search).toBeFocused();
	await page.keyboard.press('Enter');
	await page.route('**/api/article-discovery?*', (route) =>
		route.fulfill({ json: { kind: 'feed', url: `${origin}/rss`, feed: `${origin}/rss` } })
	);
	const article = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await article.fill(`${origin}/rss`);
	await article.press('Enter');
	await button(page, 'Recent articles').click();
	const section = page.locator('[data-section]').first();
	const editor = await openSources(page, section);
	await button(page, 'Add another source').click();
	await button(page, 'RSS').click();
	await button(page, 'Back').click();
	await expect(button(page, 'RSS')).toBeFocused();
	await button(page, 'Back').click();
	await expect(button(page, 'Add another source')).toBeFocused();
	await editor.getByRole('button', { name: 'Show fewer' }).click();
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await openSources(page, section);
	await expect(editor.locator('output')).toHaveText('4');
	const fewer = editor.getByRole('button', { name: 'Show fewer' });
	const more = editor.getByRole('button', { name: 'Show more' });
	for (let i = 4; i > 1; i--) await fewer.click();
	await expect(fewer).toBeDisabled();
	await expect(editor.locator('output')).toHaveText('1');
	for (let i = 1; i < 20; i++) await more.click();
	await expect(more).toBeDisabled();
	await expect(editor.locator('output')).toHaveText('20');
});

test('Back returns keyboard navigation to the active search result', async ({ page }) => {
	await page.locator('[data-plus]').click();
	const search = page.getByLabel('Search, or paste a link');
	await search.fill('feed');
	await page.locator('[data-choice="app-articles"]').click();
	const article = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await expect(article).toBeFocused();
	await button(page, 'Back').click();
	await expect(search).toBeFocused();
	const selected = page.getByRole('option', { selected: true });
	await expect(selected).toContainText('RSS');
	await page.keyboard.press('ArrowDown');
	await expect(selected).not.toContainText('RSS');
	await page.keyboard.press('ArrowUp');
	await expect(selected).toContainText('RSS');
	await page.keyboard.press('Enter');
	await expect(article).toBeFocused();
});

test('main search suggests cards without a lookup and hands the chosen address to Articles', async ({
	page
}) => {
	const reads: string[] = [];
	await page.route('**/api/article-discovery?*', (route) => {
		const url = new URL(route.request().url()).searchParams.get('url')!;
		reads.push(url);
		return route.fulfill({ json: { kind: 'article', url, title: 'Notebook' } });
	});
	await page.locator('[data-plus]').click();
	await expect(page.getByRole('heading', { name: 'Your content' })).toHaveCount(0);
	await expect(button(page, 'teal.fm')).toHaveCount(0);
	await button(page, 'More apps').click();
	await expect(button(page, 'teal.fm')).toBeVisible();
	await button(page, 'Back').click();
	await expect(button(page, 'More apps')).toBeFocused();
	const search = page.getByPlaceholder('Search or paste a link');
	for (const [url, type] of [
		['https://open.spotify.com/album/abc', 'Spotify'],
		['https://youtu.be/abcd1234XYZ', 'YouTube'],
		['https://bsky.app/profile/a.example/post/abc?share=123', 'Bluesky post']
	]) {
		await search.fill(url);
		await expect(page.getByRole('option')).toHaveText([`Add as ${type}`, 'Add as Link']);
	}
	const input = `${origin}/blog/first`;
	await search.fill(input);
	await expect(page.getByRole('option').first()).toContainText('Find articles');
	expect(reads).toEqual([]);
	await search.press('Enter');
	await expect(page.getByLabel('Article, blog, feed or Atmosphere handle')).toHaveValue(input);
	await expect(button(page, 'Notebook')).toBeVisible();
	expect(reads).toEqual([input]);
	await button(page, 'Back').click();
	await expect(search).toHaveValue(input);
	await expect(search).toBeFocused();
	await expect(page.locator('[data-section]')).toHaveCount(0);
	await search.press('ArrowDown');
	await search.press('Enter');
	await expect(page.locator('[data-row]')).toHaveCount(1);
});

test('Articles keeps typing local and adds only the chosen result', async ({ page }) => {
	const reads: string[] = [];
	await page.route('**/api/article-discovery?*', (route) => {
		const url = new URL(route.request().url()).searchParams.get('url')!;
		reads.push(url);
		return route.fulfill({
			json:
				url === origin + '/rss'
					? { kind: 'feed', url, feed: url }
					: { kind: 'article', url, title: 'Notebook' }
		});
	});
	await page.locator('[data-plus]').click();
	await button(page, 'Articles').click();
	const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await expect(field).toBeFocused();
	await expect(page.getByText('Your publications')).toHaveCount(0);
	await field.fill('http://127.0.0.1/feed');
	await field.press('Enter');
	await expect(page.getByRole('status').filter({ hasText: 'public link' })).toBeVisible();
	await field.fill(origin + '/rss');
	expect(reads).toEqual([]);
	await field.press('Enter');
	await expect(button(page, 'Latest article')).toBeVisible();
	await expect(button(page, items[0].title)).toBeVisible();
	await field.fill(origin + '/entry');
	await expect(button(page, 'Latest article')).toHaveCount(0);
	await field.press('Enter');
	await expect(button(page, 'Notebook')).toBeVisible();
	expect(reads).toEqual([origin + '/rss', origin + '/entry']);
	await expect(page.locator('[data-section]')).toHaveCount(0);
	await button(page, 'Notebook').click();
	await expect(page.locator('[data-section]')).toContainText('Notebook');
	await button(page, 'Undo').click();
	await expect(page.locator('[data-section]')).toHaveCount(0);
});

test('a single publication is suggested on add but replacing a source needs an explicit choice', async ({
	page
}) => {
	await page.route('**/xrpc/com.atproto.identity.resolveHandle?*', (route) =>
		route.fulfill({ json: { did: actor.did } })
	);
	const uri = (did: string) => `at://${did}/site.standard.publication/notes`;
	for (const who of [actor, second]) {
		const endpoint = `https://pds.${who.handle}`;
		await page.route(`https://plc.directory/${who.did}`, (route) =>
			route.fulfill({
				json: {
					id: who.did,
					service: [{ id: '#atproto_pds', serviceEndpoint: endpoint }]
				}
			})
		);
		await page.route(`${endpoint}/**`, (route) => {
			const url = new URL(route.request().url());
			const publication = {
				cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
				uri: uri(who.did),
				value: { $type: 'site.standard.publication', name: who.displayName, url: origin }
			};
			return route.fulfill({
				json: url.pathname.endsWith('getRecord')
					? publication
					: {
							records:
								url.searchParams.get('collection') === 'site.standard.publication'
									? [publication]
									: []
						}
			});
		});
	}
	await page.locator('[data-plus]').click();
	await button(page, 'Articles').click();
	const article = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await article.fill(actor.handle);
	await article.press('Enter');
	await expect(button(page, 'Recent articles')).toBeVisible();
	await expect(page.locator('[data-section]')).toHaveCount(0);
	await button(page, 'Recent articles').click();
	const section = page.locator('[data-section]').first();
	const editor = await openSources(page, section);
	const change = editor.locator('[data-change]');
	const publication = editor.getByLabel('Publication 1');
	async function switchAccount() {
		await change.click();
		await expect(publication).toHaveValue(uri(actor.did));
		await button(page, 'Change').click();
		const handle = page.getByPlaceholder(/Handle/);
		await handle.fill(second.handle);
		await handle.press('Enter');
		await expect(publication.locator('option')).toHaveText([
			'Choose a publication',
			second.displayName
		]);
		await expect(publication).toHaveValue('');
	}
	await switchAccount();
	await button(page, 'Back').click();
	await switchAccount();
	await publication.selectOption(uri(second.did));
	await expect(change).toBeVisible();
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await openSources(page, section);
	await change.click();
	await expect(publication).toHaveValue(uri(second.did));
});

test('change account: cancelling keeps the original, choosing replaces it', async ({ page }) => {
	const section = await blueskySection(page);
	const editor = await openSources(page, section);
	await editor.getByRole('button', { name: 'Change @river.example' }).click();
	const field = editor.getByPlaceholder(/Handle/);
	await field.fill('harbor');
	await editor.getByRole('button', { name: 'Back' }).click();
	await expect(section).toContainText('Post 0 from River');
	await editor.getByRole('button', { name: 'Change @river.example' }).click();
	await editor.getByPlaceholder(/Handle/).fill(second.handle);
	await editor.getByRole('button', { name: 'Use' }).click();
	await expect(section).toContainText('Post 0 from Harbor');
	await expect(editor).toContainText('@harbor.example');
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await expect(section.locator('[data-source-button]')).toContainText('@harbor.example');
});

test('add another source, remove it, and keep Gallery protected', async ({ page }) => {
	const section = await blueskySection(page);
	let editor = await openSources(page, section);
	await editor.getByRole('button', { name: 'Add another source' }).click();
	await editor.getByRole('button', { name: 'RSS', exact: true }).click();
	await editor.getByLabel('RSS feed URL').fill(`${origin}/rss`);
	await editor.getByRole('button', { name: 'Back', exact: true }).click();
	await expect(section.locator('[data-source-button]')).toContainText('@river');
	await editor.getByRole('button', { name: 'RSS', exact: true }).click();
	await editor.getByLabel('RSS feed URL').fill(`${origin}/rss`);
	await editor.getByRole('button', { name: /Recent items/ }).click();
	await expect(section.locator('[data-source-button]')).toContainText('2 sources');
	await expect(section).toContainText(items[0].title);
	await expect(editor).toContainText('Total');
	await shot(page, 'desktop-mixed');
	await page.keyboard.press('Escape');
	await section.locator('[data-layout-button]').click();
	await expect(page.locator('[data-layout-choice=gallery]')).toHaveCount(0);
	await expect(page.locator('[data-layout-choice=headlines]')).toHaveCount(0);
	await page.keyboard.press('Escape');
	editor = await openSources(page, section);
	await editor.getByRole('button', { name: /^Remove @river/ }).click();
	await expect(section.locator('[data-source-button]')).toContainText('journal.example');
	await expect(section).not.toContainText('Post 0 from River');
	await page.keyboard.press('Escape');
	await section.locator('[data-layout-button]').click();
	await page.locator('[data-layout-choice=headlines]').click();
	await page.keyboard.press('Escape');
	await button(page, 'Preview').click();
	await expect(page.locator('[data-preview]')).toContainText(items[0].title);
	await expect(page.locator('[data-preview]')).not.toContainText(items[0].summary);
	await button(page, 'Edit').click();
	// Undo brings River back with the mixed list.
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
	await expect(section.locator('[data-source-button]')).toContainText('2 sources');
});

test('a photo gallery switches to Grid only when photos are turned off', async ({ page }) => {
	const section = await blueskySection(page);
	let editor = await openSources(page, section);
	await editor.getByRole('button', { name: 'Photos', exact: true }).click();
	await page.keyboard.press('Escape');
	await section.locator('[data-layout-button]').click();
	await page.locator('[data-layout-choice=gallery]').click();
	await page.keyboard.press('Escape');
	await expect(section.locator('img[alt="Photo 0"]')).toBeVisible();
	editor = await openSources(page, section);
	await editor.getByRole('button', { name: 'Posts', exact: true }).click();
	await expect(section.locator('[data-layout-button]')).toHaveAccessibleName('Layout: Grid');
	await expect(page.getByText('Gallery only shows photos')).toBeVisible();
});

test('a connected tile edits its source and layout in place', async ({ page }) => {
	await page.locator('[data-plus]').click();
	await page.getByRole('tab', { name: 'Layouts' }).click();
	await page.locator('[data-tile]').and(button(page, 'Grid')).click();
	await page.locator('[data-section=grid] [data-free]').first().click();
	await button(page, 'Posts').click();
	const input = page.getByPlaceholder(/Handle/);
	await input.fill(actor.handle);
	await input.press('Enter');
	await page.locator('[data-action-row]').filter({ hasText: 'Recent posts' }).click();
	const card = page.locator('[data-node]').filter({ hasText: 'Post 0 from River' });
	await expect(card).toBeVisible();
	await card.hover();
	await button(page, 'Edit live content').click();
	const editor = page.locator('[data-source-editor]');
	await expect(editor).toContainText('@river.example');
	await editor.locator('[data-layout-choice=list]').click();
	await expect(card.locator('[data-feed-layout=list]')).toBeVisible();
	await editor.getByRole('button', { name: 'Show fewer' }).click();
	await expect(card.locator('[data-feed-layout=list] li')).toHaveCount(4);
	await shot(page, 'desktop-tile');
	await page.keyboard.press('Escape');
	await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
	await page.reload();
	await expect(card.locator('[data-feed-layout=list] li')).toHaveCount(4);
	await button(page, 'Preview').click();
	await expect(page.locator('[data-preview] [data-feed-layout=list] li')).toHaveCount(4);
});

test('a slow account lookup never writes after Back or to another source', async ({ page }) => {
	const section = await blueskySection(page);
	const editor = await openSources(page, section);
	await editor.getByRole('button', { name: 'Add another source' }).click();
	await editor.getByRole('button', { name: 'Bluesky', exact: true }).click();
	await editor.getByRole('button', { name: 'Change', exact: true }).click();
	const field = editor.getByPlaceholder(/Handle/);
	await field.fill(second.handle);
	await field.press('Enter');
	await editor.locator('[data-action-row]').filter({ hasText: 'Recent posts' }).click();
	await expect(section.locator('[data-source-button]')).toContainText('2 sources');
	const sources = () => section.locator('[data-source-button]').getAttribute('aria-label');
	await expect(section.locator('[data-source-button]')).toHaveAttribute(
		'aria-label',
		'Sources: Bluesky @river.example, Bluesky @harbor.example'
	);
	const before = await sources();

	// Back while the lookup is pending: nothing changes when it answers.
	await editor.getByRole('button', { name: 'Change @river.example' }).click();
	await editor.getByPlaceholder(/Handle/).fill(late.handle);
	await editor.getByRole('button', { name: 'Use' }).click();
	await editor.getByRole('button', { name: 'Back' }).click();
	// Then change the other source before the first lookup returns.
	await editor.getByRole('button', { name: 'Change @harbor.example' }).click();
	await page.waitForTimeout(3500);
	expect(await sources()).toBe(before);
	await expect(section).not.toContainText('from Late');
	// Closing with a lookup pending changes nothing either.
	await editor.getByPlaceholder(/Handle/).fill(late.handle);
	await editor.getByRole('button', { name: 'Use' }).click();
	await page.keyboard.press('Escape');
	await page.waitForTimeout(3500);
	expect(await sources()).toBe(before);
	// The session that is still open does apply its own answer.
	const again = await openSources(page, section);
	await again.getByRole('button', { name: 'Change @harbor.example' }).click();
	await again.getByPlaceholder(/Handle/).fill(late.handle);
	await again.getByRole('button', { name: 'Use' }).click();
	await expect(section.locator('[data-source-button]')).toHaveAttribute(
		'aria-label',
		/@river\.example.*@late\.example/
	);
});
