/**
 * Editor vs published page: opens each site in the page.atmo editor (`/<did>/edit`) and on its
 * public page (`/p/<did>`) from the same dev server, and compares where every card is (the
 * DOM box of each node id, relative to its grid) and what it shows (screenshots of both, and of
 * each card). Run against a dev server whose editor opens any site (a local preview switch);
 * nothing is saved.
 *
 *   pnpm exec tsx scripts/editor-parity.ts --origin http://127.0.0.1:5193 --out <dir> did…
 *
 * Writes `<dir>/<did>.<width>.{editor,page}.png`, per-card crops, and `<dir>/report.json`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args.splice(index, 2)[1] : fallback;
};
const origin = flag('origin', 'http://127.0.0.1:5193');
const out = flag('out', 'editor-parity');
const sites = args;

type Box = { x: number; y: number; w: number; h: number };

/** The box of every grid card, relative to its grid, plus its text. */
async function cards(page: Page, root: string) {
	return page.evaluate((root) => {
		const out: Record<string, { box: Box; text: string }> = {};
		for (const el of document.querySelectorAll<HTMLElement>(`${root} [data-flip-id]`)) {
			const id = el.dataset.flipId!;
			if (out[id]) continue;
			const rect = el.getBoundingClientRect();
			if (!rect.width || !rect.height) continue;
			out[id] = {
				box: {
					x: Math.round(rect.left + scrollX),
					y: Math.round(rect.top + scrollY),
					w: Math.round(rect.width),
					h: Math.round(rect.height)
				},
				text: (el.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
			};
		}
		return out;
	}, root);
}

async function settle(page: Page) {
	await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
	await page.addStyleTag({
		content:
			'*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' +
			'video,canvas,iframe,.maplibregl-map{visibility:hidden!important}'
	});
	await page.evaluate(async () => {
		for (let y = 0; y < document.documentElement.scrollHeight; y += 600) {
			scrollTo(0, y);
			await new Promise((done) => setTimeout(done, 50));
		}
		scrollTo(0, 0);
	});
	await page.waitForTimeout(800);
}

const browser = await chromium.launch();
mkdirSync(out, { recursive: true });
const report: Record<string, unknown> = {};
for (const did of sites) {
	for (const width of [1440, 390]) {
		const context = await browser.newContext({ viewport: { width, height: 900 } });
		const page = await context.newPage();
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		try {
			const edit = await page.goto(`${origin}/${did}/edit`, { timeout: 90_000 });
			if (!edit?.ok()) throw new Error(`editor HTTP ${edit?.status()}`);
			const kind = await page
				.locator('[data-atmo-editor]')
				.getAttribute('data-atmo-editor', { timeout: 30_000 })
				.catch(() => null);
			if (!kind) throw new Error('not the page.atmo editor (legacy editor or error)');
			// The phone-size warning and the selection are editor chrome, not the page.
			await page.keyboard.press('Escape');
			await page
				.getByRole('button', { name: /continue|got it|ok/i })
				.first()
				.click({ timeout: 2000 })
				.catch(() => {});
			await settle(page);
			const editor = await cards(page, '[data-atmo-editor]');
			await page.screenshot({ path: `${out}/${did}.${width}.editor.png`, fullPage: true });

			const view = await page.goto(`${origin}/p/${did}`, { timeout: 90_000 });
			if (!view?.ok()) throw new Error(`page HTTP ${view?.status()}`);
			await settle(page);
			const published = await cards(page, '[data-atmo-site]');
			await page.screenshot({ path: `${out}/${did}.${width}.page.png`, fullPage: true });

			// Positions relative to the first card of each, so the editor's top bar and margins
			// do not count; sizes as they are.
			const ids = Object.keys(editor);
			const origin0 = (set: typeof editor) => {
				const boxes = Object.values(set).map((card) => card.box);
				return {
					x: Math.min(...boxes.map((b) => b.x)),
					y: Math.min(...boxes.map((b) => b.y))
				};
			};
			const e0 = origin0(editor);
			const p0 = origin0(
				Object.fromEntries(ids.filter((id) => published[id]).map((id) => [id, published[id]]))
			);
			const cardsReport = ids.map((id) => {
				const a = editor[id].box;
				const b = published[id]?.box;
				return {
					id,
					missing: !b,
					dx: b ? a.x - e0.x - (b.x - p0.x) : null,
					dy: b ? a.y - e0.y - (b.y - p0.y) : null,
					dw: b ? a.w - b.w : null,
					dh: b ? a.h - b.h : null,
					text:
						b && editor[id].text !== published[id].text
							? [editor[id].text, published[id].text]
							: undefined
				};
			});
			const off = cardsReport.filter(
				(card) =>
					card.missing ||
					Math.abs(card.dx!) > 2 ||
					Math.abs(card.dy!) > 2 ||
					Math.abs(card.dw!) > 2 ||
					Math.abs(card.dh!) > 2
			);
			// Text the page adds around a link (its screen-reader label, "Learn more") is not in the
			// editor, where cards are not links; any other difference in text is reported.
			const strip = (text: string) =>
				text.replace(/^(open \S+|Learn more)\s*/i, '').replace(/\s*(Learn more|open \S+)$/i, '');
			const textDiffs = cardsReport.filter(
				(card) => card.text && strip(card.text[0]) !== strip(card.text[1]) && card.text[0] !== ''
			);
			report[`${did}@${width}`] = {
				textDiffs,
				editor: kind,
				cards: ids.length,
				published: Object.keys(published).filter((id) => editor[id]).length,
				off,
				errors
			};
			console.log(
				did,
				width,
				kind,
				`${ids.length} cards`,
				`${off.length} off`,
				`${textDiffs.length} text`,
				errors.length ? errors : ''
			);
		} catch (error) {
			report[`${did}@${width}`] = { failed: String(error), errors };
			console.log(did, width, 'FAILED', String(error));
		}
		await context.close();
	}
}
await browser.close();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, '\t'));
