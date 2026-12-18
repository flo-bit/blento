import { start } from './fixtures/start.ts';
import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const actor = {
	did: 'did:plc:abcdefghijklmnopqrstuvwx',
	handle: 'river.example',
	displayName: 'River Lane'
};
const origin = 'https://journal.example';
const items = [
	'A walk through Kyoto',
	'Notes from the ferry',
	'Spring in the studio',
	'A quiet afternoon'
].map((title, i) => ({
	title,
	link: `${origin}/entry/${i}`,
	publishedAt: `2026-04-0${9 - i}T00:00:00Z`,
	summary: 'A pocket sketchbook and a camera, just before sunset.'
}));
const shot = async (page: Page, name: string) => {
	if (process.env.LIVE_SHOTS)
		await page.screenshot({ path: `${process.env.LIVE_SHOTS}/${name}.png` });
};

test.skip(!!process.env.E2E_PDS, 'The fictional owner belongs to the offline guest suite only.');
test.beforeEach(async ({ page, baseURL }, info) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local Vite only');
	const owner = info.tags.includes('@owner');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const request = route.request(),
			url = new URL(request.url());
		if (request.method() !== 'GET') return route.abort();
		if (owner && url.pathname === '/src/routes/edit/try/+page.svelte')
			return route.fulfill({
				contentType: 'text/javascript',
				body: `export {default} from '/e2e/fixtures/OwnerEditor.svelte'`
			});
		if (url.origin === new URL(baseURL!).origin) return route.continue();
		if (url.hostname === 'plc.directory' && url.pathname === `/${actor.did}`)
			return route.fulfill({
				json: {
					id: actor.did,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
				}
			});
		if (url.hostname === 'pds.example') {
			const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
			const pubs = ['Studio Journal', 'Field Notes'].map((name, i) => ({
				cid,
				uri: `at://${actor.did}/site.standard.publication/pub${i}`,
				value: { $type: 'site.standard.publication', name, url: origin }
			}));
			if (url.pathname.endsWith('getRecord')) return route.fulfill({ json: pubs[1] });
			const docs = pubs.map((pub, i) => ({
				cid,
				uri: `at://${actor.did}/site.standard.document/doc${i}`,
				value: {
					$type: 'site.standard.document',
					site: pub.uri,
					title: items[i].title,
					publishedAt: items[i].publishedAt,
					path: `/entry/${i}`
				}
			}));
			return route.fulfill({
				json: {
					records: url.searchParams.get('collection') === 'site.standard.publication' ? pubs : docs
				}
			});
		}
		if (url.pathname.endsWith('getRssFeed'))
			return url.searchParams.get('url')?.includes('offline')
				? route.abort()
				: route.fulfill({ json: { feed: { url: `${origin}/rss` }, items } });
		if (url.pathname.endsWith('searchActorsTypeahead'))
			return route.fulfill({ json: { actors: [actor] } });
		if (url.pathname.endsWith('getProfile')) return route.fulfill({ json: actor });
		if (
			owner &&
			url.pathname.endsWith('getAuthorFeed') &&
			url.searchParams.get('actor') !== 'did:example:owner'
		)
			return route.abort();
		const photo = 'https://cdn.bsky.app/studio.webp';
		if (url.href === photo)
			return route.fulfill({ path: 'static/home/lisbon.webp', contentType: 'image/webp' });
		if (url.pathname.endsWith('getAuthorFeed'))
			return route.fulfill({
				json: {
					feed: [
						{
							post: {
								uri: `at://${actor.did}/app.bsky.feed.post/abc`,
								cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
								author: actor,
								embed:
									url.searchParams.get('filter') === 'posts_with_media'
										? {
												$type: 'app.bsky.embed.images#view',
												images: [{ thumb: photo, fullsize: photo, alt: 'Lisbon tram' }]
											}
										: undefined,
								record: {
									$type: 'app.bsky.feed.post',
									text:
										url.searchParams.get('filter') === 'posts_with_media'
											? 'Studio photos'
											: 'Public post from River',
									createdAt: '2026-04-01T10:00:00Z'
								},
								indexedAt: '2026-04-01T10:00:00Z'
							}
						}
					]
				}
			});
		return route.abort();
	});
	await page.goto('/edit/try');
	if (!owner) await start(page, 'Grid');
	if (info.tags.includes('@section')) return;
	await button(page, 'Add a card').click({ timeout: 45000 });
	await button(page, 'Live').click();
});

for (const phone of [false, true])
	test.describe(phone ? 'touch' : 'desktop', () => {
		if (phone)
			test.use({
				viewport: { width: 390, height: 844 },
				hasTouch: true,
				isMobile: true,
				colorScheme: 'dark'
			});
		test('Bluesky carousel fills the card and opens the post reader', async ({ page }) => {
			await button(page, 'Bluesky media carousel').click();
			await page.getByPlaceholder('Handle or Bluesky profile link').fill(actor.handle);
			await button(page, 'Use').click();
			const fitted = page.locator('[data-post-carousel]');
			await expect(fitted).toContainText('Studio photos');
			await button(page, 'Grid').click();
			await expect(fitted).toHaveCount(0);
			await button(page, 'Carousel').click();
			await button(page, 'Add card').click();
			await expect(page.locator('[data-node] [data-post-carousel]')).toBeVisible();
			await button(page, 'Preview').click();
			const post = page.locator('[data-preview]').getByRole('button', { name: /Read River/ });
			await expect(post).toBeVisible();
			await expect
				.poll(() =>
					post
						.locator('img[alt="Lisbon tram"]')
						.evaluate((img: HTMLImageElement) => img.naturalWidth)
				)
				.toBeGreaterThan(0);
			expect((await post.boundingBox())!.height).toBeGreaterThan(100);
			await shot(page, phone ? 'mobile-card' : 'desktop-card');
			await post.click();
			await expect(page.getByRole('link', { name: 'Open on Bluesky' })).toHaveAttribute(
				'href',
				/\/post\/abc$/
			);
			await page.keyboard.press('Escape');
			await expect(post).toBeFocused();
		});
		test('RSS layout, reload and Preview use the same public items', async ({ page }) => {
			const label = phone ? 'mobile' : 'desktop';
			await expect(button(page, 'RSS feed')).toBeVisible();
			await shot(page, `${label}-discovery`);
			if (phone) await button(page, 'RSS feed').tap();
			else await button(page, 'RSS feed').click();
			const dialog = page.getByRole('dialog');
			await dialog.getByLabel('RSS feed URL').fill(`${origin}/offline`);
			await expect(dialog).toContainText('Preview unavailable');
			await dialog.getByLabel('RSS feed URL').fill(`${origin}/rss`);
			await expect(dialog).toContainText(items[0].title);
			await dialog.getByRole('button', { name: 'Grid', exact: true }).click();
			await dialog.getByLabel('Limit for source 1').selectOption('3');
			await expect(dialog).toContainText(items[0].title);
			await shot(page, `${label}-layout`);
			await button(page, 'Add card').click();
			const card = page.locator('[data-node]').first();
			await expect(card).toContainText(items[0].title);
			await expect(card).not.toContainText(items[3].title);
			await page.reload();
			await expect(card).toContainText(items[0].title);
			if (phone) {
				await card.tap();
				await button(page, 'Edit live content').tap();
			} else {
				await card.hover();
				await button(page, 'Edit live content').click();
			}
			await expect(dialog.getByRole('button', { name: 'Grid', exact: true })).toHaveAttribute(
				'aria-pressed',
				'true'
			);
			if (phone) await button(page, 'Carousel').tap();
			else await button(page, 'Carousel').click();
			await button(page, 'Save changes').click();
			await button(page, 'Preview').click();
			await expect(page.locator('[data-preview]')).toContainText(items[0].title);
			await shot(page, `${label}-preview`);
		});
	});

test(
	'a live section works independently of card placement',
	{ tag: '@section' },
	async ({ page }) => {
		await button(page, 'Add').click();
		await button(page, 'Below Grid').click();
		await button(page, 'Live').click();
		await button(page, 'RSS feed').click();
		await page.getByLabel('RSS feed URL').fill(`${origin}/rss`);
		await button(page, 'Titles').click();
		await button(page, 'Add section').click();
		await expect(page.locator('[data-section]').filter({ hasText: items[0].title })).toBeVisible();
		await button(page, 'Preview').click();
		await expect(page.locator('[data-preview]')).toContainText(items[0].title);
		await expect(page.locator('[data-preview]')).not.toContainText(items[0].summary);
	}
);

test(
	'implicit owner can preview public posts even without a previewPage response',
	{ tag: '@owner' },
	async ({ page }) => {
		await expect(page.getByRole('dialog')).toContainText('Public post from River');
		await shot(page, 'desktop-owner');
		await button(page, 'Bluesky posts').click();
		await expect(page.getByRole('dialog')).toContainText('@owner.example');
		await expect(page.getByRole('dialog')).toContainText('Public post from River');
		await button(page, 'Add card').click();
		await expect(page.locator('[data-node]').first()).toContainText('Public post from River');
	}
);

test('paste a profile link and choose a named publication', async ({ page }) => {
	await button(page, 'Blog posts').click();
	const dialog = page.getByRole('dialog');
	await dialog
		.getByPlaceholder('Handle or Bluesky profile link')
		.fill(`https://bsky.app/profile/${actor.handle}`);
	await button(page, 'Use').click();
	await dialog.getByLabel('Publication 1').selectOption({ label: 'Field Notes' });
	await expect(dialog).toContainText(items[1].title);
	await expect(dialog).not.toContainText(items[0].title);
	await expect(dialog.getByLabel('Publication URI')).toHaveCount(0);
	await shot(page, 'desktop-blog');
	await button(page, 'Add card').click();
	await expect(page.locator('[data-node]').first()).toContainText(items[1].title);
});

test('a pasted Bluesky profile opens a live preview without inserting until confirmed', async ({
	page
}) => {
	await page.getByLabel('Search, or paste a link').fill(`https://bsky.app/profile/${actor.handle}`);
	await page.getByRole('option', { name: /Show latest Bluesky posts/ }).click();
	await expect(page.getByRole('dialog')).toContainText('Public post from River');
	await button(page, 'Cancel').click();
	await expect(page.locator('[data-node]')).toHaveCount(0);
});

test('account search and media filter', async ({ page }) => {
	await button(page, 'Bluesky posts').click();
	const dialog = page.getByRole('dialog');
	await dialog.getByPlaceholder('Handle or Bluesky profile link').fill('river');
	await page.getByRole('option', { name: /River Lane/ }).click({ timeout: 8000 });
	await expect(dialog).toContainText('Public post from River');
	await button(page, 'Media').click();
	await expect(dialog).toContainText('Studio photos');
	await shot(page, 'desktop-account');
	await button(page, 'Add card').click();
	await expect(page.locator('[data-node]').first()).toContainText('Studio photos');
});
