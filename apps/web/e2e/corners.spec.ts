import { expect, test, type Page } from '@playwright/test';
import { BODIES, FIXTURES, plyrAlbum, plyrTrack } from './fixtures/corners/cards.ts';
import { audit, type Problem } from './fixtures/corners/audit.ts';

// Corner matrix: every card renderer in the published renderer's shell, across built-in presets
// and custom extremes, at desktop and phone widths. A card paints one outer shape. Anything
// inside that reaches a corner must not be rounder than the card's inner corner (that leaves
// wedges of the card's own fill between the border and the media), and nothing may paint past
// the card's rounded outline. Intentionally inset rounding is not at a corner and is allowed.
// Local only: the page is a fixture module, every non-GET or foreign request is refused.

const themes: Record<string, string> = {
	classic: 'preset=classic-1',
	'classic-dark': 'preset=classic-1&scheme=dark',
	minimal: 'preset=minimal-1',
	playful: 'preset=playful-1',
	'playful-dark': 'preset=playful-1&scheme=dark',
	mono: 'preset=mono-1',
	'mono-dark': 'preset=mono-1&scheme=dark',
	'mono-elevated': 'preset=mono-1&surface=elevated',
	'square-thick': 'preset=classic-1&cardRadius=none&surface=bordered&border=3',
	'round-thick': 'preset=classic-1&cardRadius=full&surface=bordered&border=3',
	'small-bordered': 'preset=minimal-1&cardRadius=sm&surface=bordered',
	'square-accent': 'preset=mono-1&color=accent',
	'round-accent': 'preset=playful-1&color=accent&border=2'
};
const sections = ['grid', 'card', 'bleed', 'paper'];
const widths = [1360, 390];
const players = FIXTURES.filter(({ type }) => type.startsWith('plyr-fm')).length;
function metadata(url: URL, origin: string) {
	if (url.origin !== 'https://api.plyr.fm') return;
	if (url.pathname.endsWith('.getTrack')) return plyrTrack(origin);
	if (url.pathname.endsWith('.getAlbum')) return plyrAlbum(origin);
}

async function open(page: Page, query: string) {
	await page.goto(`/edit/try?${query}`);
	await expect(page.locator('[data-atmo-site]')).toBeVisible({ timeout: 45_000 });
	await page.evaluate(async () => {
		for (const image of document.images) image.loading = 'eager';
		const settled = Promise.all([
			document.fonts.ready,
			...[...document.images].map((image) => image.decode().catch(() => {}))
		]);
		await Promise.race([settled, new Promise((resolve) => setTimeout(resolve, 4000))]);
	});
	// Plyr reads metadata on its own (stubbed below): wait for every native player.
	await expect(page.locator("[data-atmo-site] [data-plyr='native']")).toHaveCount(players);
	await expect(page.locator('[data-plyr] .album')).toContainText('Right angles');
	await page.waitForTimeout(400);
}

// Every frame on the extremes; the grid on the rest (CORNERS_FULL=1 runs every pair).
const extremes = new Set(['mono', 'playful-dark', 'square-thick', 'round-thick', 'round-accent']);
test.describe.configure({ mode: 'parallel' });
for (const [name, query] of Object.entries(themes))
	for (const section of sections)
		if (process.env.CORNERS_FULL || extremes.has(name) || section === 'grid')
			test(`corners: ${name} / ${section}`, async ({ page, baseURL }) => {
				const origin = new URL(baseURL!).origin;
				await page.routeWebSocket(/.*/, () => {});
				await page.route(/^https?:/, (route) => {
					const url = new URL(route.request().url());
					// The Plyr player's metadata read, answered locally. Artwork is a same-origin file
					// (Kit only accepts images.plyr.fm, so the art itself stays a placeholder).
					const json = metadata(url, origin);
					if (json)
						return route.fulfill({
							json,
							headers: { 'access-control-allow-origin': '*' }
						});
					if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
					if (url.pathname === '/src/routes/edit/try/+page.svelte')
						return route.fulfill({
							contentType: 'text/javascript',
							body: `export {default} from '/e2e/fixtures/corners/Corners.svelte'`
						});
					return route.continue();
				});
				const errors: string[] = [];
				page.on('pageerror', (e) => errors.push(e.message));
				const found: Problem[] = [];
				for (const width of widths) {
					await page.setViewportSize({ width, height: 900 });
					await open(page, `${query}&section=${section}`);
					for (const problem of await page.evaluate(audit))
						found.push({
							...problem,
							type:
								FIXTURES[Number(problem.card.slice(1))]?.type ??
								BODIES[Number(problem.card.slice(1)) - FIXTURES.length]?.kind ??
								'',
							problem: `${width}px ${problem.problem}`
						});
					if (process.env.CORNERS_SHOTS)
						await page.screenshot({
							path: `${process.env.CORNERS_SHOTS}/${name}-${section}-${width}.png`,
							fullPage: true,
							animations: 'disabled'
						});
				}
				expect(errors).toEqual([]);
				// One line per card type and element, so a regression reads at a glance.
				const summary = [
					...new Set(
						found.map(({ type, problem }) => `${type}: ${problem.replace(/ corner \d.*$/, '')}`)
					)
				];
				if (process.env.CORNERS_REPORT)
					console.log(`REPORT ${name}/${section} ${JSON.stringify(summary)}`);
				expect(summary).toEqual([]);
			});

// The editor draws the same cards through its own canvas (`[data-atmo-site='editor']`).
const editorThemes = [
	'classic',
	'mono',
	'playful-dark',
	'square-thick',
	'round-thick',
	'round-accent'
];
for (const name of editorThemes)
	test(`corners in the editor: ${name}`, async ({ page, baseURL }) => {
		const origin = new URL(baseURL!).origin;
		await page.routeWebSocket(/.*/, () => {});
		await page.route(/^https?:/, (route) => {
			const url = new URL(route.request().url());
			const json = metadata(url, origin);
			if (json)
				return route.fulfill({
					json,
					headers: { 'access-control-allow-origin': '*' }
				});
			if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
			if (url.pathname === '/src/routes/edit/try/+page.svelte')
				return route.fulfill({
					contentType: 'text/javascript',
					body: `export {default} from '/e2e/fixtures/corners/EditorCorners.svelte'`
				});
			return route.continue();
		});
		const found: string[] = [];
		for (const width of widths) {
			await page.setViewportSize({ width, height: 900 });
			await page.goto(`/edit/try?${themes[name]}`);
			const canvas = page.locator("[data-atmo-site='editor']");
			await expect(canvas).toBeVisible({ timeout: 45_000 });
			await expect(canvas.locator('.card > .card-inner').first()).toBeVisible();
			await expect(canvas.locator("[data-plyr='native']")).toHaveCount(players);
			await page.waitForTimeout(600);
			for (const { card, problem } of await page.evaluate(audit))
				found.push(`${width}px ${card} ${problem.replace(/ corner \d.*$/, '')}`);
			if (process.env.CORNERS_SHOTS)
				await page.screenshot({
					path: `${process.env.CORNERS_SHOTS}/editor-${name}-${width}.png`,
					fullPage: true,
					animations: 'disabled'
				});
		}
		if (process.env.CORNERS_REPORT)
			console.log(`REPORT editor/${name} ${JSON.stringify([...new Set(found)])}`);
		expect([...new Set(found)]).toEqual([]);
	});
