/**
 * The Multipage editor (docs/phase-2.md, PR 9) end to end on the test PDS: a Bento site gets an
 * About page, a Links page (edited with the Links editor), and a Blog page whose posts open on a
 * post page, a menu with an outside link, and is saved; the published site serves every page; then a page is deleted and the site saved again,
 * which deletes its record after the site record no longer names it.
 *
 * The account (`atmomultipage` in snowglobe.yml) is on the allowlist and used by this file only.
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { clearRecords, getRecord, putRecord, records, signIn, type Person } from './network';

const LEGACY = ['app.blento.card', 'app.blento.page', 'app.blento.section'];
const ATMO = ['page.atmo.site', 'page.atmo.page'];
const DOCUMENT = 'site.standard.document';

async function multipagePerson(): Promise<Person> {
	const handle = process.env.E2E_MULTIPAGE_HANDLE;
	const password = process.env.E2E_MULTIPAGE_PASSWORD;
	if (!handle || !password) throw new Error('E2E_MULTIPAGE_* missing. Run pnpm test:e2e.');
	const pds = process.env.E2E_PDS!;
	const response = await fetch(new URL('/xrpc/com.atproto.server.createSession', pds), {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: handle, password }),
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`createSession: ${response.status}`);
	const { did, accessJwt } = (await response.json()) as { did: string; accessJwt: string };
	return { did, handle, password, token: accessJwt };
}

async function save(page: Page) {
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Saved', exact: true })).toBeVisible({
		timeout: 30_000
	});
	await page.keyboard.press('Escape');
}

/** Opens the pages panel; a click before the editor has hydrated does nothing, so it is repeated. */
async function openPages(page: Page) {
	const panel = page.getByRole('complementary', { name: 'Pages' });
	await expect(async () => {
		if (!(await panel.isVisible())) {
			await page.getByRole('button', { name: 'Pages', exact: true }).click();
		}
		await expect(panel).toBeVisible({ timeout: 1000 });
	}).toPass({ timeout: 90_000 });
	return panel;
}

async function newPage(page: Page, title: string, path: string, kind?: string) {
	await page.getByRole('button', { name: 'New page' }).click();
	const form = page.getByRole('form', { name: 'New page' });
	await form.getByLabel('Title').fill(title);
	if ((await form.getByLabel('Address').inputValue()) !== path) {
		await form.getByLabel('Address').fill(path);
	}
	if (kind) await form.getByRole('radio', { name: kind }).click();
	await form.getByRole('button', { name: 'Add page' }).click();
	await expect(page.locator('[data-atmo-current-page]')).toHaveText(title);
}

test('a Bento site becomes a site with pages, a menu and post pages; a page is deleted', async ({
	page
}) => {
	// Many steps, each a round of the dev server.
	test.setTimeout(600_000);
	const person = await multipagePerson();
	await clearRecords(person, [...LEGACY, ...ATMO, DOCUMENT]);
	// A Bento site (legacy, converted on read) and two posts.
	await putRecord(person, 'app.blento.page', 'blento.self', {
		name: 'Multipage test',
		preferences: { profilePosition: 'top' }
	});
	await putRecord(person, 'app.blento.card', 'hello', {
		cardType: 'text',
		cardData: { text: 'Hello from the home page' },
		page: 'blento.self',
		version: 2,
		...{ x: 0, y: 0, w: 4, h: 2, mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 2 }
	});
	const posts = ['3mfpostaaaa2a', '3mfpostaaaa2b'];
	await putRecord(person, DOCUMENT, posts[0], {
		site: 'https://multipage.example',
		path: `/blog/${posts[0]}`,
		title: 'First post',
		publishedAt: '2026-11-01T10:00:00.000Z',
		textContent: 'The body of the first post.'
	});
	await putRecord(person, DOCUMENT, posts[1], {
		site: 'https://multipage.example',
		path: `/blog/${posts[1]}`,
		title: 'Second post',
		publishedAt: '2026-11-02T10:00:00.000Z',
		textContent: 'The body of the second post.'
	});

	await signIn(page, person);
	await expect(page.locator('[data-atmo-current-page]')).toHaveText('Home');
	// The text card is drawn in the browser: the editor is running.
	await expect(page.getByText('Hello from the home page')).toBeVisible({ timeout: 120_000 });

	// --- About: a grid page ---------------------------------------------------------------------
	const panel = await openPages(page);
	await newPage(page, 'About', '/about');
	// The address is checked as it is typed: reserved, taken, bad characters.
	await panel.getByRole('button', { name: 'New page' }).click();
	const form = panel.getByRole('form', { name: 'New page' });
	await form.getByLabel('Title').fill('Edit');
	await expect(form.getByText('/edit is taken')).toBeVisible();
	await form.getByLabel('Address').fill('/about');
	await expect(form.getByText('About is already at /about.')).toBeVisible();
	// The old blog and event routes still win on a site's own domain.
	await form.getByLabel('Address').fill('/blog');
	await expect(form.getByText('/blog is still taken')).toBeVisible();
	await form.getByLabel('Address').fill('/a b?');
	await expect(form.getByRole('button', { name: 'Add page' })).toBeDisabled();
	await form.getByRole('button', { name: 'Cancel' }).click();

	// A card on the About page, in its own grid.
	await page.route('**/api/links**', (route) =>
		route.fulfill({ json: { title: 'About link', description: '', images: [], favicons: [] } })
	);
	await page.getByRole('button', { name: 'Close pages' }).click();
	await page.evaluate(() => {
		const data = new DataTransfer();
		data.setData('text/plain', 'https://example.org/about-me');
		document.body.dispatchEvent(
			new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
		);
	});
	await expect(page.getByText('example.org').first()).toBeVisible();

	// --- Links: a page of the Links kind, in the Links editor -----------------------------------
	await openPages(page);
	await newPage(page, 'Links', '/links', 'Links');
	await page.getByRole('button', { name: 'Close pages' }).click();
	await expect(page.getByRole('radio', { name: 'Links', exact: true })).toBeChecked();
	const add = page.getByRole('textbox', { name: 'Add a link' });
	await add.fill('example.com/shop');
	await add.press('Enter');
	await expect(page.locator('[data-section-editor=links]')).toBeVisible();

	// --- Blog: a list of posts, each on its own page --------------------------------------------
	await openPages(page);
	await newPage(page, 'Blog', '/writing', 'Posts');
	await expect(panel.locator('[data-atmo-pages] li')).toHaveCount(5);
	await expect(panel.getByText('/writing/:rkey')).toBeVisible();

	// --- The menu: Home, Blog, About, Links, and an outside link --------------------------------
	const menu = panel.locator('[data-atmo-menu] li');
	await expect(menu).toHaveCount(4);
	await panel.getByRole('button', { name: 'Move Blog up' }).click();
	await panel.getByRole('button', { name: 'Move Blog up' }).click();
	await menu.nth(1).getByLabel('Menu label').fill('Writing');
	await panel.getByRole('button', { name: 'Link', exact: true }).click();
	const link = panel.getByRole('form', { name: 'New link' });
	await link.getByLabel('Link').fill('javascript:alert(1)');
	await link.getByRole('button', { name: 'Add link' }).click();
	await expect(link.getByText('Use a web address')).toBeVisible();
	await link.getByLabel('Link').fill('github.com/multipage');
	await link.getByLabel('Label').fill('GitHub');
	await link.getByRole('button', { name: 'Add link' }).click();
	await expect(menu).toHaveCount(5);

	// The menu in the editor switches pages.
	await page.getByRole('button', { name: 'Close pages' }).click();
	const siteMenu = page.getByRole('navigation', { name: 'Site menu' });
	await siteMenu.getByRole('button', { name: 'Home' }).click();
	await expect(page.locator('[data-atmo-current-page]')).toHaveText('Home');
	await expect(page.getByText('Hello from the home page')).toBeVisible();
	await siteMenu.getByRole('button', { name: 'About' }).click();
	await expect(page.getByText('example.org').first()).toBeVisible();

	await save(page);

	// --- What was written -----------------------------------------------------------------------
	const site = (await getRecord(person, 'page.atmo.site', 'self'))!;
	const stored = await records(person, 'page.atmo.page');
	expect(stored).toHaveLength(5);
	const byPath = Object.fromEntries(stored.map((record) => [record.value.path, record]));
	expect(Object.keys(byPath).sort()).toEqual([
		'/',
		'/about',
		'/links',
		'/writing',
		'/writing/:rkey'
	]);
	expect(site.value.home).toBe(byPath['/'].uri);
	expect(site.value.navigation).toEqual([
		{ label: 'Home', uri: byPath['/'].uri },
		{ label: 'Writing', uri: byPath['/writing'].uri },
		{ label: 'About', uri: byPath['/about'].uri },
		{ label: 'Links', uri: byPath['/links'].uri },
		{ label: 'GitHub', uri: 'https://github.com/multipage' }
	]);
	expect(byPath['/about'].value).toMatchObject({ title: 'About', preset: 'bento' });
	expect(byPath['/links'].value).toMatchObject({ title: 'Links', preset: 'links' });
	expect(JSON.stringify(byPath['/links'].value.sections)).toContain('https://example.com/shop');
	const list = (
		byPath['/writing'].value.sections as { generatedChildren?: { binding?: object } }[]
	)[0];
	expect(list.generatedChildren?.binding).toEqual({
		$type: 'page.atmo.binding#documents',
		itemPage: byPath['/writing/:rkey'].uri
	});

	// --- The published site ---------------------------------------------------------------------
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}/about`);
	await expect(tab.getByText('example.org').first()).toBeVisible();
	const nav = tab.getByRole('navigation');
	await expect(nav.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
		'href',
		'https://github.com/multipage'
	);
	await tab.goto(`/p/${person.handle}/links`);
	await expect(tab.locator('a[href="https://example.com/shop"]')).toBeVisible();
	await tab.goto(`/p/${person.handle}/writing`);
	const first = tab.getByRole('link', { name: 'First post' });
	await expect(first).toHaveAttribute('href', `/p/${person.handle}/writing/${posts[0]}`);
	await expect(tab.getByRole('link', { name: 'Second post' })).toBeVisible();
	await first.click();
	await expect(tab).toHaveURL(new RegExp(`/p/${person.handle}/writing/${posts[0]}$`));
	await expect(tab.getByRole('heading', { name: 'First post' })).toBeVisible();
	await expect(tab.getByText('The body of the first post.')).toBeVisible();
	// Back to the list, as a full page load like every link inside a published site.
	await expect(
		tab.locator('[data-sveltekit-reload]').getByRole('link', { name: '← Blog' })
	).toBeVisible();
	await expect(
		tab
			.locator('[data-sveltekit-reload]')
			.getByRole('navigation')
			.getByRole('link', { name: 'About' })
	).toBeVisible();
	await tab.getByRole('link', { name: '← Blog' }).click();
	await expect(tab).toHaveURL(new RegExp(`/p/${person.handle}/writing$`));
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.getByText('Hello from the home page')).toBeVisible();

	// --- Delete the About page and save again ---------------------------------------------------
	await openPages(page);
	await panel.getByRole('button', { name: 'About settings' }).click();
	await panel.getByRole('button', { name: 'Delete', exact: true }).click();
	await panel.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(panel.locator('[data-atmo-pages] li')).toHaveCount(4);
	await expect(menu).toHaveCount(4);
	// It was open: the editor is on the home page now.
	await expect(page.locator('[data-atmo-current-page]')).toHaveText('Home');
	await save(page);

	expect(
		(await records(person, 'page.atmo.page')).map((record) => record.value.path).sort()
	).toEqual(['/', '/links', '/writing', '/writing/:rkey']);
	expect((await getRecord(person, 'page.atmo.site', 'self'))!.value.navigation).toEqual([
		{ label: 'Home', uri: byPath['/'].uri },
		{ label: 'Writing', uri: byPath['/writing'].uri },
		{ label: 'Links', uri: byPath['/links'].uri },
		{ label: 'GitHub', uri: 'https://github.com/multipage' }
	]);
	const gone = await tab.goto(`/p/${person.handle}/about`);
	expect(gone?.status()).toBe(404);
	await tab.goto(`/p/${person.handle}/writing/${posts[1]}`);
	await expect(tab.getByRole('heading', { name: 'Second post' })).toBeVisible();
	await tab.close();

	// Nothing legacy was changed.
	expect(await records(person, 'app.blento.card')).toHaveLength(1);
});
