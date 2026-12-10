/**
 * The v3 editor (spec §6.3 step 1, E5) end to end on the test PDS, with `E2E_EDITOR=v3`
 * (`PUBLIC_EDITOR=v3` for the allowlisted accounts). Every test clears its account's records first.
 *
 * Run on its own: `E2E_EDITOR=v3 pnpm exec snowglobe run --app e2e -- pnpm --filter @blento/web
 * exec playwright test e2e/v3.spec.ts`. Skipped otherwise (the other specs expect the atmo editor).
 */
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { atmoPerson, clearRecords, getRecord, putRecord, records, type Person } from './network';

test.skip(process.env.E2E_EDITOR !== 'v3', 'needs E2E_EDITOR=v3');

const LEGACY = ['app.blento.card', 'app.blento.page', 'app.blento.section'];
const ATMO = ['page.atmo.site', 'page.atmo.page'];
const SHOTS = process.env.E2E_SHOTS;
type Node = { id: string; children?: Node[]; [key: string]: unknown };

async function shot(page: Page, name: string) {
	if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** Signs in (real OAuth at the test PDS) and waits for v3 or its first-page question. */
async function open(page: Page, person: Person) {
	await page.goto('/login', { waitUntil: 'networkidle' });
	await page.getByPlaceholder('Handle').fill(person.handle);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await page.locator('input[name=password]').fill(person.password);
	await page.locator('button[type=submit]').last().click();
	await page.getByRole('button', { name: /^authorize$/i }).click();
	await page.waitForURL((url) => url.pathname.endsWith('/edit'));
	await expect(page.locator('[data-page-editor="v3"][data-ready]')).toBeVisible({
		timeout: 120_000
	});
}

async function publish(page: Page) {
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Published', exact: true })).toBeVisible({
		timeout: 60_000
	});
}

async function stored(person: Person) {
	const site = await getRecord(person, 'page.atmo.site', 'self');
	const rkey = String(site!.value.home).split('/').pop()!;
	const home = (await getRecord(person, 'page.atmo.page', rkey))!;
	return { site: site!, rkey, home, sections: home.value.sections as Node[] };
}

const leaves = (nodes: Node[]): Node[] =>
	nodes.flatMap((node) => (node.children ? leaves(node.children) : [node]));

async function addElement(page: Page, name: string) {
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Elements', exact: true }).click();
	const search = page.getByLabel('Search, or paste a link');
	await search.fill(name);
	await page.getByRole('option').filter({ hasText: name }).first().click();
}

async function legacySite(person: Person) {
	await putRecord(person, 'app.blento.page', 'blento.self', {
		name: 'Legacy site',
		preferences: { profilePosition: 'top' }
	});
	await putRecord(person, 'app.blento.card', 'hello', {
		cardType: 'text',
		cardData: { text: 'Hello from the legacy site' },
		page: 'blento.self',
		version: 2,
		...{ x: 0, y: 0, w: 4, h: 2, mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 4 }
	});
}

test('first visit: pick a kind, edit, publish', async ({ page }) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await open(page, person);
	const choice = page.locator('[data-atmo-first-page][data-ready]');
	await expect(choice).toBeVisible();
	await shot(page, '80-first-visit');
	await choice.getByRole('button', { name: /^Bento/ }).click();
	await expect(choice).toHaveCount(0);
	// An empty grid shows its dashed block slots.
	await expect(page.locator('[data-free]').first()).toBeVisible();
	await shot(page, '81-empty-grid');
	await page.locator('[data-free]').first().click();
	await page.getByLabel('Search, or paste a link').fill('text');
	await page.getByRole('option').filter({ hasText: 'Text' }).first().click();
	await page.keyboard.type('My first words');
	await page.keyboard.press('Escape');
	await publish(page);
	const { site, sections, home } = await stored(person);
	expect(site.value.$type).toBe('page.atmo.site');
	expect(home.value.preset).toBe('bento');
	expect(
		leaves(sections).some((node) => (node.content as { text?: string })?.text === 'My first words')
	).toBe(true);
	await shot(page, '82-first-published');
});

test('a legacy site migrates on its first save; legacy records stay', async ({ page }) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	const before = JSON.stringify(
		await Promise.all(LEGACY.map((collection) => records(person, collection)))
	);
	await open(page, person);
	await expect(page.getByText('Hello from the legacy site')).toBeVisible();
	// Nothing edited yet, still something to publish: the site is not stored as page.atmo.
	await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeEnabled();
	await publish(page);
	const { sections } = await stored(person);
	expect(leaves(sections).find((node) => node.id === 'hello')?.content).toMatchObject({
		text: 'Hello from the legacy site'
	});
	const after = JSON.stringify(
		await Promise.all(LEGACY.map((collection) => records(person, collection)))
	);
	expect(after).toBe(before);
	// The published site renders from page.atmo now.
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('[data-atmo-site]')).toHaveAttribute('data-atmo-site', 'stored');
	await expect(tab.getByText('Hello from the legacy site')).toBeVisible();
	await tab.close();
});

test('adds an element of each group, edits text inline, undoes', async ({ page }) => {
	test.setTimeout(400_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	await open(page, person);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await shot(page, '61-three-buttons');
	await page.getByRole('button', { name: 'Elements', exact: true }).click();
	await shot(page, '62-elements');
	await page.getByLabel('Search, or paste a link').fill('music');
	await expect(page.getByRole('option').filter({ hasText: 'Spotify' })).toBeVisible();
	await shot(page, '63-elements-search');
	await page
		.getByLabel('Search, or paste a link')
		.fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
	await expect(page.getByRole('option').filter({ hasText: 'Add as YouTube' })).toBeVisible();
	await shot(page, '64-elements-paste');
	await page.keyboard.press('Enter');
	// One per group, the ones that need no dialog.
	for (const name of ['Heading', 'Clock', 'teal.fm plays', 'My records', 'Blog posts', 'Drawing']) {
		await addElement(page, name);
		await page.keyboard.press('Escape');
	}
	// Inline: the heading, the profile name.
	const heading = page
		.locator('[data-node]')
		.filter({ has: page.locator('.section-card') })
		.first();
	await heading.locator('[data-inline]').click();
	await page.keyboard.type('Selected work');
	await page.keyboard.press('Enter');
	await page.getByLabel('Site name').fill('Renamed site');
	// Undo the name, redo it.
	await page.locator('main').click({ position: { x: 5, y: 5 } });
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByLabel('Site name')).toHaveValue('Legacy site');
	await page.getByRole('button', { name: 'Redo' }).click();
	await expect(page.getByLabel('Site name')).toHaveValue('Renamed site');
	// Cmd/Ctrl+S publishes.
	await page.keyboard.press('ControlOrMeta+s');
	await expect(page.getByRole('button', { name: 'Published', exact: true })).toBeVisible({
		timeout: 60_000
	});
	await shot(page, '83-elements-added');
	const { site, sections } = await stored(person);
	expect(site.value.name).toBe('Renamed site');
	const all = leaves(sections);
	const text = (node: Node) => (node.content as { text?: string } | undefined)?.text;
	expect(all.some((node) => text(node) === 'Selected work')).toBe(true);
	expect(
		all.some((node) => (node.content as { $type?: string })?.$type === 'page.atmo.content#embed')
	).toBe(true);
	expect(all.length).toBeGreaterThanOrEqual(8);
});

test('a second section, a second page, the look', async ({ page }) => {
	test.setTimeout(400_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	await open(page, person);
	// Sections: simple mode asks for the switch first.
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Sections', exact: true }).click();
	await shot(page, '65-sections-simple');
	await page.getByRole('dialog').getByLabel('Several sections').click();
	await shot(page, '66-sections-more');
	await page.getByRole('button', { name: 'Links', exact: true }).click();
	await expect(page.locator('[data-section]')).toHaveCount(2);
	// A link in the new column, by pasting anywhere.
	await page.locator('[data-section]').nth(1).click();
	await page.evaluate(() => {
		const data = new DataTransfer();
		data.setData('text/plain', 'https://example.com/about');
		window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true }));
	});
	await page.keyboard.press('Escape');
	// A page.
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Page', exact: true }).click();
	await page.getByLabel('Page title').fill('About');
	await shot(page, '67-add-page');
	await page.getByRole('button', { name: 'Add page' }).click();
	await expect(page.getByRole('navigation', { name: 'Pages' })).toContainText('About');
	// The look, in the sidebar's Site tab.
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('tab', { name: 'Pages' }).click();
	await shot(page, '71-sidebar-pages');
	await page.getByRole('tab', { name: 'Site' }).click();
	await page.getByRole('radio', { name: 'Minimal' }).click();
	await page.getByRole('radio', { name: 'Dark' }).click();
	await shot(page, '68-site-tab');
	await publish(page);
	const { site, sections } = await stored(person);
	expect((site.value.theme as { preset?: string; scheme?: string }).preset).not.toBe('classic-1');
	expect((site.value.theme as { scheme?: string }).scheme).toBe('dark');
	expect(sections.filter((node) => node.preset === 'links')).toHaveLength(1);
	expect(
		leaves(sections).some(
			(node) => (node.content as { uri?: string })?.uri === 'https://example.com/about'
		)
	).toBe(true);
	const pages = await records(person, 'page.atmo.page');
	expect(
		pages.some((record) => record.value.title === 'About' && record.value.path === '/about')
	).toBe(true);
	expect((site.value.navigation as unknown[]).length).toBe(2);
});

test('a conflict between two tabs: Overwrite, then Reload and Reapply', async ({ page }) => {
	test.setTimeout(400_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	await open(page, person);
	await publish(page);
	const second = await page.context().newPage();
	await second.goto(page.url());
	await expect(second.locator('[data-page-editor="v3"][data-ready]')).toBeVisible({
		timeout: 120_000
	});
	// Tab one publishes a name; tab two, opened before, publishes another.
	await page.getByLabel('Site name').fill('From tab one');
	await publish(page);
	await second.getByLabel('Site name').fill('From tab two');
	await second.getByRole('button', { name: 'Publish', exact: true }).click();
	const conflict = second.getByRole('dialog', { name: 'This site changed somewhere else' });
	await expect(conflict).toBeVisible({ timeout: 60_000 });
	await shot(second, '84-conflict');
	await conflict.getByRole('button', { name: 'Overwrite' }).click();
	await expect(second.getByRole('button', { name: 'Published', exact: true })).toBeVisible({
		timeout: 60_000
	});
	expect((await stored(person)).site.value.name).toBe('From tab two');
	// Tab one is stale now: Reload keeps its edit to reapply.
	await page.getByLabel('Site name').fill('Back in tab one');
	await page.getByRole('button', { name: 'Publish', exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Reload' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'newer version' })).toBeVisible();
	await expect(page.getByLabel('Site name')).toHaveValue('From tab two');
	await page.getByRole('button', { name: 'Reapply' }).click();
	await expect(page.getByLabel('Site name')).toHaveValue('Back in tab one');
	await publish(page);
	expect((await stored(person)).site.value.name).toBe('Back in tab one');
	await second.close();
});

test('phone width: the drawer, the sheet, the card bar', async ({ page }) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, person);
	await shot(page, '60-phone');
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Elements', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'Add' })).toBeVisible();
	await shot(page, '62-elements-phone');
	await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).click();
	// The new element is selected; the card bar shows its sizes.
	const bar = page.getByRole('toolbar');
	await expect(bar).toBeVisible();
	await bar.getByRole('button', { name: 'Wide' }).click();
	await shot(page, '85-card-bar-phone');
	await page.getByRole('button', { name: 'Structure' }).click();
	await expect(page.getByRole('tab', { name: 'Sections' })).toBeVisible();
	await shot(page, '70-sidebar-phone');
	await page.keyboard.press('Escape');
	await publish(page);
	const clock = leaves((await stored(person)).sections).find(
		(node) => (node.content as { $type?: string })?.$type === 'page.atmo.card#clock'
	);
	expect(clock).toBeTruthy();
	expect((clock!.placement as { default: { width: number } }).default.width).toBe(8);
});
