import { test, expect } from '@playwright/test';
import { stories, origin } from './fixtures/writing.ts';
import { presentation } from './fixtures/gallery.ts';
import { start } from './fixtures/start.ts';
const shots = process.env.WRITING_SHOTS;
test.skip(!!process.env.E2E_PDS, 'Guest only');
test.beforeEach(async ({ page, baseURL }) => {
	if (new URL(baseURL!).hostname !== '127.0.0.1') throw Error('Local only');
	await page.routeWebSocket('**/*', (socket) => socket.close());
	await page.route('**/*', (route) => {
		const req = route.request(),
			url = new URL(req.url());
		if (req.method() !== 'GET') return route.abort();
		if (url.pathname === '/api/article-discovery')
			return route.fulfill({ json: { kind: 'feed', url: `${origin}/rss`, feed: `${origin}/rss` } });
		if (url.origin === baseURL) return route.continue();
		const did = 'did:plc:abcdefghijklmnopqrstuvwx';
		const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
		if (url.pathname.endsWith('resolveHandle')) return route.fulfill({ json: { did } });
		if (url.href === `https://plc.directory/${did}`)
			return route.fulfill({
				json: {
					id: did,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.journal.example' }]
				}
			});
		if (url.hostname === 'pds.journal.example') {
			const publication = {
				cid,
				uri: `at://${did}/site.standard.publication/notes`,
				value: { $type: 'site.standard.publication', name: 'Field notes', url: origin }
			};
			const documents = stories.slice(0, 5).map((story, i) => ({
				cid,
				uri: `at://${did}/site.standard.document/story${i}`,
				value: {
					$type: 'site.standard.document',
					site: publication.uri,
					// An original article and four syndicated duplicates from the RSS feed.
					path: i ? `/story/${i}` : '/notes/original',
					title: i ? story.title : 'A letter from the coast',
					description: story.summary,
					publishedAt: i ? story.date : '2026-09-10T12:00:00Z'
				}
			}));
			return route.fulfill({
				json: url.pathname.endsWith('getRecord')
					? publication
					: {
							records:
								url.searchParams.get('collection') === 'site.standard.publication'
									? [publication]
									: documents
						}
			});
		}
		if (url.pathname.endsWith('getRssFeed'))
			return route.fulfill({ json: { feed: { url: `${origin}/rss` }, items: stories } });
		if (stories.some((s) => s.image === url.href))
			return route.fulfill({
				path: `static/home/preview${url.pathname}`,
				contentType: 'image/webp'
			});
		return route.abort();
	});
});
test('a stack of articles converted to Carousel keeps the published slide style', async ({
	page
}) => {
	await page.goto('/edit/try');
	await start(page, 'Grid');
	const grid = page.locator('[data-section=grid]');
	const button = (name: string) => page.getByRole('button', { name, exact: true });
	await grid.locator('[data-free]').first().click();
	await button('Articles').click();
	const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
	await field.fill(`${origin}/rss`);
	await field.press('Enter');
	await button('Recent articles').click();
	await grid.locator('[data-node]').press('Enter');
	await page.locator('[data-layout-choice=stack]').click();
	await page.keyboard.press('Escape');
	await button('Edit grid').press('Enter');
	const layout = page.getByRole('group', { name: 'Layout', exact: true });
	await expect(layout.getByRole('radio', { name: 'Grid', exact: true })).toBeChecked();
	await layout.getByRole('radio', { name: 'Gallery', exact: true }).click();
	await expect(page.locator('[data-layout=Grid] [data-feed-layout=featured]')).toHaveCount(5);
	await presentation(page, 'Masonry').click();
	await expect(page.locator('[data-layout=Masonry] [data-feed-layout=featured]')).toHaveCount(5);
	await presentation(page, 'Carousel').click();
	await page.keyboard.press('Escape');
	const slides = page.locator('[data-layout=carousel] [data-feed-layout=featured]');
	for (const mode of ['Editor', 'Preview']) {
		if (mode === 'Preview') await button('Preview').click();
		await expect(slides).toHaveCount(5);
		await expect(slides.first()).toContainText(stories[0].title);
		await expect(slides.first()).not.toHaveClass(/writing/);
	}
});

for (const width of [1360, 390])
	test.describe(`${width}`, () => {
		test.use({
			viewport: { width, height: width === 390 ? 844 : 900 },
			hasTouch: width === 390,
			isMobile: width === 390
		});
		test('Articles layout survives Undo, reload and Preview', async ({ page }) => {
			await page.goto('/edit/try');
			await start(page, 'Blank');
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await page.locator('[data-plus]').click();
			await button('Articles').click();
			const input = page.getByLabel('Article, blog, feed or Atmosphere handle');
			await input.fill(width === 390 ? 'journal.example' : `${origin}/rss`);
			await input.press('Enter');
			await button('Recent articles').click();
			const section = page.locator('[data-section]').first();
			await expect(section.locator('[data-feed-layout=featured]')).toContainText(stories[0].title);
			if (shots) await page.screenshot({ path: `${shots}/${width}-featured-editor.png` });
			await section.click({ position: { x: 20, y: 40 } });
			const trigger = section.locator('[data-layout-button]');
			if (width === 390) await trigger.tap();
			else await trigger.click();
			await page.locator('[data-layout-choice=headlines]').click();
			await page.locator('[data-layout-choice=list]').click();
			await page.keyboard.press('Escape');
			await expect(section.locator('[data-feed-layout=list]')).toBeVisible();
			await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
			await expect(section.locator('[data-feed-layout=headlines]')).toContainText('2026');
			if (shots) await page.screenshot({ path: `${shots}/${width}-editor.png` });
			await page.reload();
			await expect(section.locator('[data-feed-layout=headlines]')).toContainText(stories[0].title);
			await button('Preview').click();
			await expect(page.locator('[data-preview] [data-feed-layout=headlines]')).toContainText(
				stories[0].title
			);
			if (shots) await page.screenshot({ path: `${shots}/${width}-preview.png` });
		});
		test('one grid tile combines a blog and publication with one limit', async ({ page }) => {
			await page.goto('/edit/try');
			await start(page, 'Grid');
			const grid = page.locator('[data-section=grid]');
			const button = (name: string) => page.getByRole('button', { name, exact: true });
			await grid.locator('[data-free]').first().click();
			await button('Articles').click();
			const field = page.getByLabel('Article, blog, feed or Atmosphere handle');
			await field.fill(`${origin}/rss`);
			await field.press('Enter');
			await button('Recent articles').click();
			const card = grid.locator('[data-node]');
			await expect(card).toHaveCount(1);
			await expect(card).toContainText(stories[0].title);
			await card.press('Enter');
			const editor = page.locator('[data-source-editor]');
			await button('Add another blog').click();
			await field.fill('http://127.0.0.1/private?token=secret');
			await field.press('Enter');
			await expect(editor).toContainText('public link');
			await field.fill('@journal.example');
			await field.press('Enter');
			await button('Add blog').click();
			await expect(editor.locator('[data-change]')).toHaveCount(2);
			await expect(editor.locator('output')).toHaveText('5');
			await button('Show fewer').click();
			await expect(editor.locator('output')).toHaveText('4');
			for (const view of ['grid', 'list', 'carousel', 'headlines', 'featured']) {
				await editor.locator(`[data-layout-choice=${view}]`).click();
				await expect(card.locator(`.writing[data-feed-layout=${view}] article`)).toHaveCount(4);
			}
			if (shots) await page.screenshot({ path: `${shots}/${width}-two-blogs.png` });
			await page.keyboard.press('Escape');
			await page.locator('[data-guest-draft=saved]').waitFor({ state: 'attached' });
			await page.reload();
			await expect(card).toHaveCount(1);
			await expect(card.locator('.writing article')).toHaveCount(4);
			await expect(card.locator('.writing article h4')).toHaveText([
				'A letter from the coast',
				...stories.slice(0, 3).map((story) => story.title)
			]);
			await button('Preview').click();
			await expect(page.locator('[data-preview] .writing article')).toHaveCount(4);
		});
		test('published writing', async ({ page }) => {
			await page.route('**/src/routes/edit/try/+page.svelte*', (route) =>
				route.fulfill({
					contentType: 'text/javascript',
					body: `export {default} from '/e2e/fixtures/Writing.svelte'`
				})
			);
			for (const layout of [
				'featured',
				'article',
				'list',
				'carousel',
				'headlines',
				'grid',
				'featured&plain'
			]) {
				const dark = ['list', 'article', 'featured&plain'].includes(layout);
				await page.goto(`/edit/try?layout=${layout}${dark ? '&scheme=dark&preset=mono-1' : ''}`);
				const writing = page.locator('#writing');
				await expect(writing).toContainText(stories[0].title);
				await page.evaluate(async () => {
					await document.fonts.ready;
					await Promise.all(
						[...document.images].map((img) => {
							img.loading = 'eager';
							return img.decode().catch(() => {});
						})
					);
				});
				if (shots)
					await page.screenshot({ path: `${shots}/${width}-${layout}.png`, fullPage: true });
				if (layout === 'carousel') {
					const last = writing.getByRole('link').last();
					await last.focus();
					await expect(last).toBeInViewport();
				}
				if (layout === 'featured&plain') await expect(writing.locator('img')).toHaveCount(0);
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					width
				);
			}
		});
	});
