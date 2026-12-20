/**
 * Native publishing on the test PDS, with `E2E_EDITOR=v3` selecting this suite.
 * Every test clears its disposable account's records first.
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
	const reuse = page.getByRole('button', { name: 'Reuse my Blento' });
	await expect(reuse.or(page.locator('[data-page-editor][data-ready]'))).toBeAttached({
		timeout: 120_000
	});
	if (await reuse.isVisible()) {
		expect(await records(person, 'page.atmo.site')).toEqual([]);
		await reuse.click();
	}
	// FirstPage is fixed and its ready wrapper has no height until a layout is chosen.
	await expect(page.locator('[data-page-editor="v3"][data-ready]')).toBeAttached({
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
	await page.getByRole('button', { name: 'Card', exact: true }).click();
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
	await choice.getByRole('button', { name: 'Start editing' }).click();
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
	await page.reload();
	await expect(page.getByText('Hello from the legacy site')).toBeVisible();
	for (const collection of ATMO) expect(await records(person, collection)).toEqual([]);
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
	await shot(page, '61-add-menu');
	await page.getByRole('button', { name: 'Card', exact: true }).click();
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
	// One per group, including a live blog card.
	for (const name of ['Heading', 'Clock', 'teal.fm plays', 'My records', 'Blog posts', 'Drawing']) {
		await addElement(page, name);
		if (name === 'Blog posts')
			await page.getByRole('dialog').getByRole('button', { name: 'Add card' }).click();
		if (name === 'Drawing') {
			await page.getByRole('img', { name: 'Drawing canvas' }).click();
			await page.getByRole('button', { name: 'Add drawing' }).click();
		}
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
	// A routine Save shortcut must never make unfinished work public.
	await page.keyboard.press('ControlOrMeta+s');
	await expect(page.getByText('Use Publish to make your changes public.')).toBeVisible();
	await publish(page);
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
	await page.getByRole('button', { name: 'Structure' }).click();
	await shot(page, '65-sections-simple');
	await page.getByRole('radio', { name: 'Advanced' }).click();
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await page.getByRole('button', { name: 'Sections', exact: true }).click();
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
	// Site settings stay separate from the page structure.
	await page.getByRole('button', { name: 'Structure' }).click();
	await page.getByRole('tab', { name: 'Pages' }).click();
	await shot(page, '71-sidebar-pages');
	await page.getByRole('button', { name: 'Site settings' }).click();
	await shot(page, '68-site-settings');
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Design', exact: true }).click();
	await page.getByRole('button', { name: 'Paperback', exact: true }).press('Enter');
	const dark = page.getByRole('button', { name: 'Use dark colors' });
	if (await dark.isVisible()) await dark.click();
	await page.getByRole('button', { name: 'Done', exact: true }).click();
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
	await page.getByRole('button', { name: 'Card', exact: true }).click();
	await expect(page.getByRole('dialog', { name: 'Add' })).toBeVisible();
	await shot(page, '62-elements-phone');
	await page.getByRole('dialog').getByRole('button', { name: 'Clock', exact: true }).click();
	// Size presets are secondary settings on touch screens.
	await page.locator('[data-settings-button]').click();
	const bar = page.getByRole('toolbar', { name: 'Card size' });
	await expect(bar).toBeVisible();
	await bar.getByRole('button', { name: 'Wide' }).click();
	await shot(page, '85-card-bar-phone');
	await page.keyboard.press('Escape');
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

/** A legacy site with two text cards side by side (each 4×2 on desktop). */
async function twoTexts(person: Person) {
	await legacySite(person);
	await putRecord(person, 'app.blento.card', 'second', {
		cardType: 'text',
		cardData: { text: 'The second card' },
		page: 'blento.self',
		version: 2,
		...{ x: 4, y: 0, w: 4, h: 2, mobileX: 0, mobileY: 4, mobileW: 8, mobileH: 4 }
	});
}

const wideCell = (node: Node | undefined) =>
	(node?.placement as { wide: Record<string, number> }).wide;

test('a text card drags from its text; a click still edits it', async ({ page }) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await twoTexts(person);
	await open(page, person);
	const hello = page.locator('[data-node="hello"]');
	const second = page.locator('[data-node="second"]');
	await expect(hello.getByText('Hello from the legacy site')).toBeVisible();
	// A click without movement puts the caret in, as before.
	await hello.getByText('Hello from the legacy site').click();
	await expect(hello.locator('[contenteditable=true]')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.keyboard.press('Escape');
	await expect(hello.locator('[contenteditable=true]')).toHaveCount(0);
	// Grab the text itself and drop it on the card of the same size: the two swap.
	const from = (await hello.getByText('Hello from the legacy site').boundingBox())!;
	const to = (await second.boundingBox())!;
	const grabbed = (await hello.boundingBox())!;
	await page.mouse.move(from.x + 10, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(from.x + 20, from.y + from.height / 2, { steps: 3 });
	await page.mouse.move(to.x + (from.x + 10 - grabbed.x), from.y + from.height / 2, { steps: 12 });
	await shot(page, '90-text-drag');
	await page.mouse.up();
	// The drag was not a caret.
	await expect(page.locator('[contenteditable=true]')).toHaveCount(0);
	await publish(page);
	const all = leaves((await stored(person)).sections);
	expect(wideCell(all.find((node) => node.id === 'hello'))).toMatchObject({ x: 4, y: 0 });
	expect(wideCell(all.find((node) => node.id === 'second'))).toMatchObject({ x: 0, y: 0 });
	// One undo step puts both back.
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect
		.poll(async () => ((await hello.boundingBox())!.x < (await second.boundingBox())!.x ? 1 : 0))
		.toBe(1);
});

test('a card gets a palette colour and a label; both are stored and published', async ({
	page
}) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await legacySite(person);
	await open(page, person);
	// Select the text card without typing into it (its frame), then its settings.
	await page.locator('[data-node="hello"]').focus();
	await page.keyboard.press('Enter');
	const colour = page.getByRole('group', { name: 'Colour' });
	await expect(colour).toBeVisible();
	await colour.getByRole('radio', { name: 'Custom' }).click();
	await page
		.getByRole('radiogroup', { name: 'Card colour' })
		.locator('label[title=emerald]')
		.click();
	await expect(page.locator('.card#hello')).toHaveClass(/\bemerald\b/);
	await shot(page, '91-palette');
	await page.keyboard.press('Escape');
	// A Clock has a caption.
	await addElement(page, 'Clock');
	await page.getByRole('button', { name: 'Add label', exact: true }).click();
	await page.getByLabel('Label', { exact: true }).fill('Berlin');
	await page.getByLabel('Label', { exact: true }).press('Enter');
	await publish(page);
	const all = leaves((await stored(person)).sections);
	expect(all.find((node) => node.id === 'hello')?.style).toMatchObject({
		surface: 'accent',
		color: { name: 'emerald' }
	});
	const clock = all.find(
		(node) => (node.content as { $type?: string })?.$type === 'page.atmo.card#clock'
	);
	expect(clock?.label).toBe('Berlin');
	const tab = await page.context().newPage();
	await tab.goto(`/p/${person.handle}`);
	await expect(tab.locator('.card#hello')).toHaveClass(/\bemerald\b/);
	await expect(tab.getByText('Berlin')).toBeVisible();
	await tab.close();
});

test('phone: the move handle drags in row pairs; presets follow the type', async ({ page }) => {
	test.setTimeout(300_000);
	const person = await atmoPerson('KINDS');
	await clearRecords(person, [...LEGACY, ...ATMO]);
	await twoTexts(person);
	await page.setViewportSize({ width: 390, height: 844 });
	await open(page, person);
	const second = page.locator('[data-node="second"]');
	const hello = page.locator('[data-node="hello"]');
	// Select the lower card by its frame (a tap on a card selects it on touch), then its handle.
	await second.focus();
	await second.click({ position: { x: 4, y: 4 } });
	const handle = second.locator('[data-handle="move"]');
	await expect(handle).toBeVisible();
	const grip = (await handle.boundingBox())!;
	const top = (await hello.boundingBox())!;
	await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
	await page.mouse.down();
	await page.mouse.move(grip.x + grip.width / 2, grip.y + 20, { steps: 3 });
	await page.mouse.move(grip.x + grip.width / 2, top.y + 8, { steps: 15 });
	await page.mouse.up();
	await shot(page, '92-phone-drag');
	// It went above the first card, at an even row.
	await expect
		.poll(async () => ((await second.boundingBox())!.y < (await hello.boundingBox())!.y ? 1 : 0))
		.toBe(1);
	await second.locator('[data-settings-button]').click();
	const bar = page.getByRole('toolbar', { name: 'Card size' });
	await expect(bar.getByRole('button', { name: 'Large' })).toBeVisible();
	await page.keyboard.press('Escape');
	await publish(page);
	const all = leaves((await stored(person)).sections);
	const narrow = (id: string) =>
		(all.find((node) => node.id === id)?.placement as { default: Record<string, number> }).default;
	expect(narrow('second').y).toBe(0);
	expect(narrow('hello').y % 2).toBe(0);
	expect(narrow('hello').y).toBeGreaterThanOrEqual(narrow('second').height);
});
