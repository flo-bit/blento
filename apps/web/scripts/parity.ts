/**
 * Parity check for the page.atmo renderer (docs/phase-2.md): renders each site with the previous
 * renderer (`/<handle>`, needs PUBLIC_LEGACY_VIEW=1) and the new one (`/p/<handle>`) from the
 * same dev server, and compares screenshots and computed styles of every card.
 *
 *   PUBLIC_LEGACY_VIEW=1 pnpm dev --port 5191
 *   pnpm exec tsx scripts/parity.ts --out <dir> [--origin http://127.0.0.1:5191] handle…
 *
 * Before/after a change to the new renderer: `--new-only` records only `/p/<handle>` (screenshots
 * and `<handle>.<view>.json`); `--against <dir>` compares it with such a recording instead.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args.splice(index, 2)[1] : fallback;
};
const origin = flag('origin', 'http://127.0.0.1:5191');
const out = flag('out', 'parity');
const against = flag('against', '');
const newOnly = args.includes('--new-only') || !!against;
const handles = args.filter((arg) => arg !== '--new-only');

const PROPS = [
	'display',
	'position',
	'color',
	'background-color',
	'font-family',
	'font-size',
	'font-weight',
	'line-height',
	'text-align',
	'border-radius',
	'border-top-width',
	'border-top-color',
	'box-shadow',
	'opacity',
	'padding-top',
	'padding-left',
	'overflow-x',
	'object-fit',
	'rotate'
];

interface Snapshot {
	title: string;
	height: number;
	cards: Record<string, { rect: number[]; text: string; elements: string[] }>;
	profile: string[];
	htmlClass: string;
	body: string[];
	errors: string[];
}

/** Every card, by id: where it is, what it says, and the computed styles of all its elements. */
async function snapshot(page: Page, errors: string[]): Promise<Snapshot> {
	const data = await page.evaluate((props) => {
		const describe = (el: Element) => {
			const style = getComputedStyle(el);
			const rect = el.getBoundingClientRect();
			return [
				el.tagName.toLowerCase(),
				`${Math.round(rect.width)}x${Math.round(rect.height)}`,
				...props.map((prop) => style.getPropertyValue(prop))
			].join('|');
		};
		const cards: Snapshot['cards'] = {};
		for (const card of document.querySelectorAll<HTMLElement>('.card[id]')) {
			const rect = card.getBoundingClientRect();
			cards[card.id] = {
				rect: [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round),
				text: (card.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
				elements: [card, ...card.querySelectorAll('*')]
					.filter((el) => !el.closest('svg') || el.tagName === 'svg')
					.map(describe)
			};
		}
		// The profile block, wherever it sits: the element around the avatar, name and description.
		const profile = document.querySelector('div:has(> div > div.text-4xl.font-bold)');
		return {
			title: document.title,
			height: document.documentElement.scrollHeight,
			cards,
			profile: profile ? [profile, ...profile.querySelectorAll('*')].map(describe) : [],
			htmlClass: [...document.documentElement.classList].sort().join(' '),
			body: [describe(document.body)]
		};
	}, PROPS);
	return { ...data, errors: [...errors] };
}

async function capture(page: Page, url: string, file: string): Promise<Snapshot | undefined> {
	const errors: string[] = [];
	const onError = (error: Error) => errors.push(error.message);
	page.on('pageerror', onError);
	try {
		const response = await page.goto(url, { waitUntil: 'load', timeout: 60_000 });
		if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
		// Cards that poll never go idle; give the page a moment and move on.
		await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
		// Freeze what moves, so two screenshots of the same page are the same.
		await page.addStyleTag({
			content:
				'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
				'video,canvas,iframe,.maplibregl-map{visibility:hidden!important}'
		});
		page.setDefaultTimeout(30_000);
		await page.evaluate(async () => {
			for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
				scrollTo(0, y);
				await new Promise((done) => setTimeout(done, 60));
			}
			scrollTo(0, 0);
			await Promise.race([
				Promise.all(
					[...document.images].map((image) =>
						image.complete
							? undefined
							: new Promise((done) => (image.onload = image.onerror = done))
					)
				),
				new Promise((done) => setTimeout(done, 5000))
			]);
		});
		await page.waitForTimeout(500);
		await page.screenshot({ path: file, fullPage: true, timeout: 20_000 });
		return await snapshot(page, errors);
	} catch (error) {
		console.error(`  ${url}: ${(error as Error).message}`);
		return undefined;
	} finally {
		page.off('pageerror', onError);
	}
}

/** The properties that differ between two element descriptions, at most three elements. */
function detail(a: string[], b: string[]): string {
	const names = ['tag', 'size', ...PROPS];
	const out: string[] = [];
	for (let index = 0; index < Math.max(a.length, b.length) && out.length < 3; index++) {
		if (a[index] === b[index]) continue;
		const left = (a[index] ?? '').split('|');
		const right = (b[index] ?? '').split('|');
		const changed = names
			.map((name, at) => (left[at] === right[at] ? '' : `${name}: ${left[at]} → ${right[at]}`))
			.filter(Boolean);
		out.push(`[${index}] ${changed.join('; ')}`);
	}
	return out.join(' / ');
}

function compare(before: Snapshot, after: Snapshot): string[] {
	const diff: string[] = [];
	if (before.title !== after.title) diff.push(`title: "${before.title}" → "${after.title}"`);
	if (before.htmlClass !== after.htmlClass)
		diff.push(`html classes: "${before.htmlClass}" → "${after.htmlClass}"`);
	if (before.body[0] !== after.body[0]) diff.push(`body: ${detail(before.body, after.body)}`);
	if (before.profile.join('\n') !== after.profile.join('\n')) {
		const changed = before.profile.filter((line, index) => line !== after.profile[index]).length;
		diff.push(
			`profile: ${before.profile.length} → ${after.profile.length} elements, ${changed} differ: ${detail(before.profile, after.profile)}`
		);
	}
	const ids = new Set([...Object.keys(before.cards), ...Object.keys(after.cards)]);
	for (const id of ids) {
		const a = before.cards[id];
		const b = after.cards[id];
		if (!a) diff.push(`card ${id}: only in new ("${b.text.slice(0, 60)}")`);
		else if (!b) diff.push(`card ${id}: missing in new ("${a.text.slice(0, 60)}")`);
		else {
			if (a.rect.join() !== b.rect.join()) diff.push(`card ${id}: rect ${a.rect} → ${b.rect}`);
			if (a.elements[0] !== b.elements[0])
				diff.push(`card ${id}: surface: ${detail([a.elements[0]], [b.elements[0]])}`);
			if (a.text !== b.text)
				diff.push(`card ${id}: text "${a.text.slice(0, 70)}" → "${b.text.slice(0, 70)}"`);
			else if (a.elements.join('\n') !== b.elements.join('\n')) {
				const changed = a.elements.filter((line, index) => line !== b.elements[index]).length;
				diff.push(
					`card ${id}: ${a.elements.length} → ${b.elements.length} elements, ${changed} differ: ${detail(a.elements, b.elements)}`
				);
			}
		}
	}
	if (before.height !== after.height) diff.push(`height: ${before.height} → ${after.height}`);
	for (const error of after.errors) {
		if (!before.errors.includes(error)) diff.push(`page error only in new: ${error}`);
	}
	return diff;
}

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const results: Record<string, Record<string, string[] | string>> = {};
const views = {
	wide: { width: 1440, height: 900 },
	narrow: { width: 390, height: 844 }
} as const;
for (const handle of handles) {
	results[handle] = {};
	for (const [name, viewport] of Object.entries(views)) {
		for (const scheme of name === 'wide' ? (['light', 'dark'] as const) : (['light'] as const)) {
			const key = `${name}-${scheme}`;
			const context = await browser.newContext({
				viewport,
				colorScheme: scheme,
				reducedMotion: 'reduce'
			});
			// tsx wraps named functions in `__name(…)`; the page needs it for `evaluate` callbacks.
			await context.addInitScript('globalThis.__name = (fn) => fn');
			const page = await context.newPage();
			const file = (side: string) => `${out}/${handle}.${key}.${side}.png`;
			const recorded = `${against}/${handle}.${key}.json`;
			const before = !newOnly
				? await capture(page, `${origin}/${handle}`, file('old'))
				: against && existsSync(recorded)
					? (JSON.parse(readFileSync(recorded, 'utf8')) as Snapshot)
					: undefined;
			const after = await capture(page, `${origin}/p/${handle}`, file('new'));
			if (after && newOnly) writeFileSync(`${out}/${handle}.${key}.json`, JSON.stringify(after));
			results[handle][key] =
				newOnly && !against
					? after
						? []
						: 'failed to load'
					: before && after
						? compare(before, after)
						: 'failed to load';
			await context.close();
			const result = results[handle][key];
			console.log(`${handle} ${key}: ${Array.isArray(result) ? result.length : result}`);
			writeFileSync(`${out}/results.json`, JSON.stringify(results, null, '\t'));
		}
	}
}
await browser.close();
writeFileSync(`${out}/results.json`, JSON.stringify(results, null, '\t'));
