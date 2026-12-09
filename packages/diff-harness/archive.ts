/**
 * Archive of an origin's rendering of the sample sites, to compare against after it is gone
 * (blento.app before the cutover). For each site and view: a full-page screenshot, the content
 * snapshot `live-parity.ts --archive` reads, the visual snapshot, the served HTML, and the site's
 * legacy records from the origin's public XRPC. Read-only: GET page loads and `listRecords`.
 *
 *   pnpm --filter @blento/diff-harness archive --out <dir>                 # blento.app, 4 views
 *   … --origin https://blento.app --sites a,b --limit N --parallel 2 --resume
 *
 * Layout: `<out>/manifest.json`, `<out>/sites/<site>/{records.json,page.<width>.html,
 * <view>.content.json,<view>.visual.json,<view>.png}`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright';
import {
	contentSnapshot,
	FAILED_IMAGES,
	load,
	shoot,
	switchScheme,
	viewsFor,
	visualSnapshot,
	type ContentSnapshot,
	type VisualSnapshot
} from './capture.ts';
import { listRecords, loadSites, safeName, type Site } from './sites-sample.ts';

const args = process.argv.slice(2);
const flag = (name: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args[index + 1] : undefined;
};
const ORIGIN = flag('origin') ?? 'https://blento.app';
const OUT = flag('out');
const PARALLEL = Math.min(2, Number(flag('parallel') ?? 2));
const RESUME = args.includes('--resume');
const PAUSE_MS = Number(flag('pause') ?? 500);
if (!OUT) throw new Error('--out <dir> is required');
const sites = loadSites(flag('sites'), Number(flag('limit') ?? Infinity));
const VIEWS = viewsFor(false);

interface Entry {
	site: string;
	did: string;
	status: Record<string, number>;
	cards: number;
	error?: string;
	seconds: number;
}

/** Full-page captures one at a time: two at once sometimes fail in headless Chromium. */
let shotQueue: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
	const next = shotQueue.then(task, task);
	shotQueue = next.catch(() => {});
	return next;
};

async function archiveSite(browser: Browser, site: Site): Promise<Entry> {
	const started = Date.now();
	const key = site.handle ?? site.did;
	const dir = `${OUT}/sites/${safeName(key)}`;
	mkdirSync(dir, { recursive: true });
	const entry: Entry = { site: key, did: site.did, status: {}, cards: 0, seconds: 0 };
	try {
		const [cards, sections, pages] = await Promise.all([
			listRecords(ORIGIN, site.did, 'app.blento.card'),
			listRecords(ORIGIN, site.did, 'app.blento.section').catch(() => []),
			listRecords(ORIGIN, site.did, 'app.blento.page').catch(() => [])
		]);
		writeFileSync(
			`${dir}/records.json`,
			JSON.stringify({ origin: ORIGIN, did: site.did, cards, sections, pages })
		);
		for (const view of VIEWS) {
			const context = await browser.newContext({
				viewport: { width: view.width, height: view.height },
				colorScheme: view.schemes[0],
				reducedMotion: 'reduce'
			});
			try {
				await context.addInitScript('globalThis.__name = (fn) => fn');
				await context.addInitScript(FAILED_IMAGES);
				const page = await context.newPage();
				const errors: string[] = [];
				page.on('pageerror', (error) => errors.push(error.message));
				const url = `${ORIGIN}/${key}`;
				const { status, html } = await load(page, url).catch(() => load(page, url));
				// The served HTML does not depend on the width; kept once unless it differs.
				const desktop = `${dir}/page.desktop.html`;
				if (
					view.name === 'desktop' ||
					!existsSync(desktop) ||
					readFileSync(desktop, 'utf8') !== html
				)
					writeFileSync(`${dir}/page.${view.name}.html`, html);
				for (const scheme of view.schemes) {
					const name = `${view.name}-${scheme}`;
					if (scheme !== view.schemes[0]) await switchScheme(page, scheme);
					const content: ContentSnapshot = {
						...(await contentSnapshot(page)),
						status,
						url
					};
					const visual: VisualSnapshot = {
						...(await visualSnapshot(page)),
						status,
						errors: [...errors]
					};
					writeFileSync(`${dir}/${name}.content.json`, JSON.stringify(content));
					writeFileSync(`${dir}/${name}.visual.json`, JSON.stringify(visual));
					if (status === 200) writeFileSync(`${dir}/${name}.png`, await serial(() => shoot(page)));
					entry.status[name] = status;
					entry.cards = Math.max(entry.cards, content.items.length);
				}
			} finally {
				await context.close();
			}
		}
	} catch (error) {
		entry.error = (error as Error).message.split('\n')[0];
	}
	entry.seconds = Math.round((Date.now() - started) / 1000);
	writeFileSync(`${dir}/entry.json`, JSON.stringify(entry, null, '\t'));
	return entry;
}

mkdirSync(`${OUT}/sites`, { recursive: true });
console.log(`archive ${ORIGIN}: ${sites.length} sites, ${PARALLEL} at a time → ${OUT}`);
const browser = await chromium.launch();
const entries: Entry[] = [];
let next = 0;
// A resumed archive keeps the time the first run started.
const previous = existsSync(`${OUT}/manifest.json`)
	? (JSON.parse(readFileSync(`${OUT}/manifest.json`, 'utf8')) as { started?: string })
	: undefined;
const started = (RESUME && previous?.started) || new Date().toISOString();
async function worker() {
	while (next < sites.length) {
		const index = next++;
		const site = sites[index];
		const done = `${OUT}/sites/${safeName(site.handle ?? site.did)}/entry.json`;
		if (RESUME && existsSync(done)) {
			const entry = JSON.parse(readFileSync(done, 'utf8')) as Entry;
			if (!entry.error) {
				entries.push(entry);
				continue;
			}
		}
		let entry = await archiveSite(browser, site);
		if (entry.error) entry = await archiveSite(browser, site);
		entries.push(entry);
		console.log(
			`[${index + 1}/${sites.length}] ${entry.site}: ${entry.error ?? Object.values(entry.status).join(',')} ${entry.cards} items ${entry.seconds}s`
		);
		await new Promise((done) => setTimeout(done, PAUSE_MS));
	}
}
await Promise.all(Array.from({ length: PARALLEL }, worker));
await browser.close();
const order = new Map(sites.map((site, index) => [site.handle ?? site.did, index]));
entries.sort((a, b) => order.get(a.site)! - order.get(b.site)!);
writeFileSync(
	`${OUT}/manifest.json`,
	JSON.stringify(
		{
			origin: ORIGIN,
			started,
			finished: new Date().toISOString(),
			views: VIEWS.flatMap((view) => view.schemes.map((scheme) => `${view.name}-${scheme}`)),
			sites: entries
		},
		null,
		'\t'
	)
);
const failed = entries.filter((entry) => entry.error);
console.log(`${entries.length - failed.length} archived, ${failed.length} failed`);
for (const entry of failed) console.log(`  ${entry.site}: ${entry.error}`);
process.exit(failed.length ? 1 : 0);
