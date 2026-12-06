/**
 * classic-1 against today's Blento.
 *
 * Left: today's app (built, under `wrangler dev`, see README) rendering real sites from the local
 * snapshot. Right: the demo renderer with the variables from `themeToCss`. Both are read with the
 * same probe in the same browser; this script compares the computed values.
 *
 * 1. Ramps: for every palette name, the 11 steps the app resolves for its `accent-*`/`base-*`
 *    utilities against `--accent-*`/`--base-*` from this package.
 * 2. Sites: page, avatar, every card (position, size, background, radius, shadow, border, text
 *    colour) and every piece of text both sides show (colour, size, weight, font), in light and
 *    dark, wide and narrow.
 *
 * Usage: tsx compare/compare.ts [outDir]   (app on APP_ORIGIN, default http://127.0.0.1:5631)
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import { serve } from '../demo/serve.ts';
import { STEPS, accentNames, baseNames, palettes, resolveTheme, themeToCss } from '../src/index.ts';
import { network } from './network.ts';
import { probe, type Probe } from './probe.ts';

const APP = process.env.APP_ORIGIN ?? 'http://127.0.0.1:5631';
const NETWORK_PORT = 5632;
const DEMO_PORT = 5633;
const out = process.argv[2] ?? new URL('./out/', import.meta.url).pathname;

/** Real sites from the snapshot: one per base in use where a simple one exists. */
const SITES: [did: string, note: string][] = [
	[
		'did:plc:yi3mv6oyftjonzvd3sarkoeb',
		'pink / slate; buttons in accent, rose, cyan, blue; no profile'
	],
	['did:plc:r6n74uerpl7ynhzgyretba26', 'blue / gray; text cards in accent, yellow, violet, orange'],
	['did:plc:jlaibhta67ejehgdrfeiwlgb', 'violet / mauve; headings in accent and pink'],
	['did:plc:hlptvv52grlnbry3ad53cjkm', 'blue / zinc; cards in rose, violet'],
	['did:plc:ij5zglrfaoyeil65tq4ajptn', 'red / stone; links and images'],
	['did:plc:benlro2gm7nk4vds6qoddpw5', 'teal / slate; side profile, long text']
];

async function open(browser: Browser, url: string, scheme: 'light' | 'dark', width: number) {
	const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
	// tsx wraps functions with a helper that does not exist in the page.
	await page.addInitScript('globalThis.__name = (f) => f');
	await page.goto(url);
	await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
	await page.evaluate(() => document.fonts.ready);
	await page.waitForTimeout(500);
	return page;
}

/** The 22 ramp colours the page resolves, as sRGB numbers. */
function readRamps(page: Page, prefix: string) {
	return page.evaluate(
		({ prefix, steps }) => {
			const holder = document.createElement('i');
			document.body.append(holder);
			const result: Record<string, string> = {};
			for (const role of ['accent', 'base']) {
				for (const step of steps) {
					holder.style.color = `color-mix(in srgb, var(${prefix}${role}-${step}), var(${prefix}${role}-${step}))`;
					result[`${role}-${step}`] = getComputedStyle(holder).color;
				}
			}
			holder.remove();
			return result;
		},
		{ prefix, steps: [...STEPS] }
	);
}

interface Difference {
	where: string;
	field: string;
	app: string;
	theme: string;
}

function compareProbes(
	app: Probe,
	theme: Probe,
	where: string
): { checked: number; differences: Difference[] } {
	const differences: Difference[] = [];
	let checked = 0;
	const same = (
		section: string,
		a: Record<string, string> | undefined,
		b: Record<string, string> | undefined
	) => {
		if (!a || !b) {
			if (a || b)
				differences.push({
					where,
					field: section,
					app: a ? 'present' : 'missing',
					theme: b ? 'present' : 'missing'
				});
			return;
		}
		for (const key of Object.keys(a)) {
			checked++;
			if (a[key] !== b[key])
				differences.push({ where, field: `${section}.${key}`, app: a[key], theme: b[key] });
		}
	};
	same('page', app.page, theme.page);
	if (app.avatar || theme.avatar) same('avatar', app.avatar, theme.avatar);
	for (const id of new Set([...Object.keys(app.cards), ...Object.keys(theme.cards)])) {
		same(`card ${id}`, app.cards[id], theme.cards[id]);
	}
	for (const key of Object.keys(app.boxes)) {
		if (theme.boxes[key]) same(`box ${key}`, app.boxes[key], theme.boxes[key]);
	}
	for (const key of Object.keys(app.texts)) {
		if (theme.texts[key]) same(`text "${key}"`, app.texts[key], theme.texts[key]);
	}
	return { checked, differences };
}

mkdirSync(out, { recursive: true });
const servers = [
	await network(NETWORK_PORT),
	await serve(DEMO_PORT, `http://127.0.0.1:${NETWORK_PORT}`)
];
const browser = await chromium.launch();
const lines: string[] = [];
const log = (line: string) => {
	console.log(line);
	lines.push(line);
};
let failed = false;

// 1. Ramps -----------------------------------------------------------------------------------
{
	const app = await open(browser, `${APP}/${SITES[0][0]}`, 'light', 1280);
	const blank = await browser.newPage();
	let checked = 0;
	const wrong: string[] = [];
	// Every palette as accent and as base: the app accepts each role's own list, the theme any.
	const pairs: [string, string][] = accentNames.map((accent, i) => [
		accent,
		baseNames[i % baseNames.length]
	]);
	for (const [accent, base] of pairs) {
		await app.evaluate(
			([a, b]) => (document.documentElement.className = `${a} ${b}`),
			[accent, base]
		);
		const expected = await readRamps(app, '--color-');
		const theme = resolveTheme({
			accent: { r: 0, g: 0, b: 0, name: accent },
			base: { r: 0, g: 0, b: 0, name: base }
		});
		await blank.setContent(`<style>${themeToCss(theme)}</style><body></body>`);
		const actual = await readRamps(blank, '--');
		for (const key of Object.keys(expected)) {
			checked++;
			if (expected[key] !== actual[key])
				wrong.push(`${accent}/${base} ${key}: app ${expected[key]}, theme ${actual[key]}`);
		}
	}
	log(
		`Ramps: ${pairs.length} accent/base pairs (all ${accentNames.length} accents, all ${baseNames.length} bases), ${checked} colours compared with the app's computed values, ${wrong.length} differ.`
	);
	for (const line of wrong.slice(0, 20)) log(`  ${line}`);
	log(`Palettes in the package: ${Object.keys(palettes).length}.`);
	failed ||= wrong.length > 0;
	await app.close();
	await blank.close();
}

// 2. Sites -----------------------------------------------------------------------------------
const report: Record<string, unknown> = {};
for (const [did, note] of SITES) {
	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [1280, 420]) {
			const where = `${did} ${scheme} ${width}`;
			const [app, theme] = await Promise.all([
				open(browser, `${APP}/${did}`, scheme, width),
				open(browser, `http://127.0.0.1:${DEMO_PORT}/site/${did}`, scheme, width)
			]);
			const [a, b] = [await app.evaluate(probe), await theme.evaluate(probe)];
			const { checked, differences } = compareProbes(a, b, where);
			const shared = Object.keys(a.texts).filter((key) => b.texts[key]).length;
			const boxes = Object.keys(a.boxes).filter((key) => b.boxes[key]).length;
			log(
				`${where}: ${Object.keys(a.cards).length} cards, ${shared}/${Object.keys(a.texts).length} texts, ${boxes} inner boxes, ${checked} values, ${differences.length} differ  (${note})`
			);
			for (const d of differences.slice(0, 12))
				log(`  ${d.field}: app ${d.app} | theme ${d.theme}`);
			failed ||= differences.length > 0;
			report[where] = { checked, differences, app: a, theme: b };
			if (width === 1280) {
				const name = `${did.slice(-6)}-${scheme}`;
				await app.screenshot({ path: `${out}/${name}-app.png`, fullPage: true });
				await theme.screenshot({ path: `${out}/${name}-theme.png`, fullPage: true });
			}
			await app.close();
			await theme.close();
		}
	}
}

writeFileSync(`${out}/compare.json`, JSON.stringify(report, null, '\t'));
writeFileSync(`${out}/compare.txt`, lines.join('\n') + '\n');
await browser.close();
for (const server of servers) server.close();
process.exit(failed ? 1 : 0);
