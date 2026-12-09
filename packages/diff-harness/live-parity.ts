/**
 * Live parity: every site in `live-parity-sites.json`, rendered by a candidate (`--new`) against a
 * reference, in Chromium at 1440 and 390 px, light and dark. Two verdicts per site:
 *
 * - **content**: every card, text, link target, image source, embed and list item is still
 *   there, in the same order and grouping (`content-compare.ts`). Any loss is a regression.
 * - **visual**: positions, computed styles and pixels (`visual-compare.ts`). A deliberate change
 *   passes only through a rule in `accepted-changes.json`.
 *
 * Modes (README):
 *
 *   … live-parity --new http://127.0.0.1:8840                  # release: candidate vs atmo.page
 *   … live-parity --new https://atmo.page --old https://blento.app   # against blento.app
 *   … live-parity --new https://atmo.page --archive <dir>      # content vs the blento.app archive
 *
 *   --fast (1440 light only), --sites a,b, --limit N, --out <dir>, --pause <ms>,
 *   --accepted <file> (default accepted-changes.json), --content-only
 *
 * Writes `<out>/results.json`, `<out>/report.md` and old/new/diff screenshots for sites with a
 * visual finding in `<out>/shots/`. GET page loads and public XRPC reads only; two pages at a time.
 * Exits 1 on a regression in either verdict (content only with `--content-only` or `--archive`)
 * or when a site could not be checked.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from 'playwright';
import {
	contentSnapshot,
	FAILED_IMAGES,
	load,
	shoot,
	switchScheme,
	viewsFor,
	visualSnapshot,
	type ContentSnapshot,
	type Mark,
	type VisualSnapshot
} from './capture.ts';
import { compareContent } from './content-compare.ts';
import {
	blameIndex,
	fetchRecords,
	loadAccepted,
	rulesFor,
	siteRecords,
	type Finding,
	type Kind,
	type Layer,
	type RawRecords,
	type Records
} from './rules.ts';
import { loadSites, safeName, type Site } from './sites-sample.ts';
import { comparePixels, compareVisual } from './visual-compare.ts';

// --- Options --------------------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args[index + 1] : undefined;
};
const ARCHIVE = flag('archive');
const NEW = flag('new');
if (!NEW) throw new Error('--new <origin> is required (the candidate: a local build or a preview)');
const OLD = ARCHIVE
	? (JSON.parse(readFileSync(`${ARCHIVE}/manifest.json`, 'utf8')).origin as string)
	: (flag('old') ?? 'https://atmo.page');
/** blento.app (live or archived) is the old side: its paths have no `/p/`, decided differences apply. */
const LEGACY = new URL(OLD).host === 'blento.app';
const FAST = args.includes('--fast');
const CONTENT_ONLY = !!ARCHIVE || args.includes('--content-only');
const PAUSE_MS = Number(flag('pause') ?? 1000);
const ACCEPTED_FILE =
	flag('accepted') ?? new URL('./accepted-changes.json', import.meta.url).pathname;
const RULES = existsSync(ACCEPTED_FILE) ? loadAccepted(ACCEPTED_FILE) : [];
const MODE = ARCHIVE ? 'archive' : LEGACY ? 'blento.app' : 'release';
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
const OUT =
	flag('out') ??
	new URL(`./live-parity-runs/${stamp}-${MODE}${FAST ? '-fast' : ''}`, import.meta.url).pathname;
const sites = loadSites(flag('sites'), Number(flag('limit') ?? Infinity));
const VIEWS = viewsFor(FAST);

const pathOf = (origin: string, key: string) =>
	new URL(origin).host === 'blento.app' ? `${origin}/${key}` : `${origin}/p/${key}`;

/**
 * Every handle a did:plc has had (the PLC audit log), so a link by an old handle still counts as
 * a link to the site. Public PLC directory, read-only.
 */
async function currentHandles(did: string): Promise<string[]> {
	if (!did.startsWith('did:plc:')) return [];
	try {
		const response = await fetch(`https://plc.directory/${did}/log/audit`, {
			signal: AbortSignal.timeout(10_000)
		});
		if (!response.ok) return [];
		const log = (await response.json()) as { operation?: { alsoKnownAs?: string[] } }[];
		const handles = log.flatMap((entry) => entry.operation?.alsoKnownAs ?? []);
		return [...new Set(handles.map((aka) => aka.replace(/^at:\/\//, '')))];
	} catch {
		return [];
	}
}

// --- Run ---------------------------------------------------------------------------------------

type Verdict = 'same' | 'live' | 'expected' | 'accepted' | 'index' | 'regression';
const RANK: Verdict[] = ['same', 'live', 'expected', 'accepted', 'index', 'regression'];

interface SiteResult {
	site: string;
	did: string;
	reasons: string[];
	content: Verdict;
	visual: Verdict | 'skipped';
	failed?: string;
	findings: Finding[];
	pixelRatio: Record<string, number>;
	seconds: number;
}

function verdictOf(findings: Finding[], layer: Layer): Verdict {
	let worst: Verdict = 'same';
	for (const finding of findings) {
		if (finding.layer !== layer) continue;
		if (RANK.indexOf(finding.kind) > RANK.indexOf(worst)) worst = finding.kind;
	}
	return worst;
}

interface Side {
	page: Page;
	status: number;
	errors: string[];
}

async function openSide(browser: Browser, view: (typeof VIEWS)[number], url: string) {
	const context = await browser.newContext({
		viewport: { width: view.width, height: view.height },
		colorScheme: view.schemes[0],
		reducedMotion: 'reduce'
	});
	await context.addInitScript('globalThis.__name = (fn) => fn');
	await context.addInitScript(FAILED_IMAGES);
	const page = await context.newPage();
	const side: Side = { page, status: 0, errors: [] };
	page.on('pageerror', (error) => side.errors.push(error.message));
	return { context, side, url };
}

async function runSite(browser: Browser, site: Site): Promise<SiteResult> {
	const started = Date.now();
	const key = site.handle ?? site.did;
	const result: SiteResult = {
		site: key,
		did: site.did,
		reasons: site.reasons,
		content: 'same',
		visual: CONTENT_ONLY ? 'skipped' : 'same',
		findings: [],
		pixelRatio: {},
		seconds: 0
	};
	const shots: Record<string, Buffer> = {};
	const archiveDir = ARCHIVE ? `${ARCHIVE}/sites/${safeName(key)}` : undefined;
	try {
		if (archiveDir && !existsSync(`${archiveDir}/records.json`))
			throw new Error('not in the archive');
		// Records: the old side's (or the archive's) and the candidate's, to tell index lag apart.
		const [base, other] = await Promise.all([
			archiveDir
				? (JSON.parse(readFileSync(`${archiveDir}/records.json`, 'utf8')) as RawRecords)
				: fetchRecords(OLD, site.did),
			fetchRecords(NEW!, site.did).catch(() => undefined)
		]);
		const records: Records = siteRecords(base, other);
		// Every handle the DID has had: blento.app's links may name an older one.
		const aliases = await currentHandles(site.did);
		for (const view of VIEWS) {
			const opened = await Promise.all([
				archiveDir ? undefined : openSide(browser, view, pathOf(OLD, key)),
				openSide(browser, view, pathOf(NEW!, key))
			]);
			try {
				// Both sides load at the same moment, so live data matches as far as it can.
				await Promise.all(
					opened.map(async (entry) => {
						if (!entry) return;
						const loaded = await load(entry.side.page, entry.url).catch(() =>
							load(entry.side.page, entry.url)
						);
						entry.side.status = loaded.status;
					})
				);
				for (const scheme of view.schemes) {
					const name = `${view.name}-${scheme}`;
					const rules = rulesFor(RULES, site, name);
					const marks: Mark[] = rules
						.filter((rule) => rule.selector)
						.map((rule) => ({ id: rule.id, selector: rule.selector! }));
					if (scheme !== view.schemes[0])
						await Promise.all(
							opened.map((entry) => entry && switchScheme(entry.side.page, scheme))
						);
					const [oldSide, newSide] = opened.map((entry) => entry?.side);
					// Content.
					const contentOf = async (side: Side, url: string): Promise<ContentSnapshot> => ({
						...(await contentSnapshot(side.page)),
						status: side.status,
						url
					});
					const before: ContentSnapshot = archiveDir
						? JSON.parse(readFileSync(`${archiveDir}/${name}.content.json`, 'utf8'))
						: await contentOf(oldSide!, opened[0]!.url);
					const after = await contentOf(newSide!, opened[1]!.url);
					const content = compareContent(before, after, {
						view: name,
						oldOrigin: OLD,
						newOrigin: NEW!,
						records,
						legacy: LEGACY,
						identity: { did: site.did, handle: site.handle, aliases }
					});
					for (const error of newSide!.errors)
						if (!archiveDir && !oldSide!.errors.includes(error))
							content.push({
								layer: 'content',
								kind: 'regression',
								view: name,
								what: `page error only in new: ${error}`
							});
					blameIndex(
						content,
						records,
						Object.fromEntries(before.items.map((item) => [item.id, item.at[0]]))
					);
					result.findings.push(...content);
					if (CONTENT_ONLY) continue;
					// Visual.
					const [vBefore, vAfter] = (await Promise.all(
						[oldSide!, newSide!].map(async (side) => ({
							...(await visualSnapshot(side.page, marks)),
							status: side.status,
							errors: [...side.errors]
						}))
					)) as [VisualSnapshot, VisualSnapshot];
					const options = { view: name, records, legacy: LEGACY, rules };
					const dom = compareVisual(vBefore, vAfter, options);
					// Page errors are content findings already.
					const domOnly = dom.filter((finding) => !finding.what.startsWith('page error'));
					const tops = Object.fromEntries(
						Object.entries(vBefore.cards).map(([id, card]) => [id, card.rect[1]])
					);
					blameIndex(domOnly, records, tops);
					result.findings.push(...domOnly);
					if (oldSide!.status === 200 && newSide!.status === 200) {
						// One at a time: two parallel full-page captures sometimes fail in headless Chromium.
						const oldShot = await shoot(oldSide!.page);
						const newShot = await shoot(newSide!.page);
						const pixel = comparePixels(oldShot, newShot, vBefore, vAfter, options, domOnly);
						blameIndex(pixel.findings, records, tops);
						result.findings.push(...pixel.findings);
						result.pixelRatio[name] = Number(pixel.ratio.toFixed(5));
						if (
							pixel.findings.some((finding) => finding.kind !== 'live') ||
							domOnly.some((finding) => finding.kind === 'regression')
						) {
							shots[`${name}.old`] = oldShot;
							shots[`${name}.new`] = newShot;
							shots[`${name}.diff`] = pixel.diff;
						}
					}
				}
			} finally {
				await Promise.all(opened.map((entry) => entry?.side.page.context().close()));
			}
		}
	} catch (error) {
		result.failed = (error as Error).message.split('\n')[0];
	}
	result.content = verdictOf(result.findings, 'content');
	if (!CONTENT_ONLY) result.visual = verdictOf(result.findings, 'visual');
	if (Object.keys(shots).length) {
		mkdirSync(`${OUT}/shots`, { recursive: true });
		for (const [name, buffer] of Object.entries(shots))
			writeFileSync(`${OUT}/shots/${safeName(key)}.${name}.png`, buffer);
	}
	result.seconds = Math.round((Date.now() - started) / 1000);
	return result;
}

// --- Report ------------------------------------------------------------------------------------

function verdictLine(results: SiteResult[], layer: Layer): string {
	const of = (result: SiteResult) => (layer === 'content' ? result.content : result.visual);
	const checked = results.filter((result) => !result.failed);
	const regressions = checked.filter((result) => of(result) === 'regression').length;
	const failed = results.length - checked.length;
	const counts = RANK.map(
		(verdict) => `${verdict}: ${checked.filter((result) => of(result) === verdict).length}`
	).join(', ');
	const head = regressions
		? `FAIL: ${regressions} of ${results.length} sites with ${layer} regressions`
		: failed
			? `INCOMPLETE: no ${layer} regressions, ${failed} sites could not be checked`
			: `PASS: ${results.length} sites, no ${layer} regressions`;
	return `**${layer[0].toUpperCase()}${layer.slice(1)}: ${head}** (${counts})`;
}

/** Accepted rules that explained nothing in this run: remove them once their change is deployed. */
function unusedRules(results: SiteResult[]) {
	const used = new Set<string>();
	for (const result of results)
		for (const finding of result.findings)
			if (finding.kind === 'accepted')
				for (const match of (finding.reason ?? '').matchAll(/accepted: ([^\s(]+) \(/g))
					used.add(match[1]);
	return RULES.filter((rule) => !used.has(rule.id));
}

function report(results: SiteResult[], seconds: number): string {
	const against = ARCHIVE ? `the archive of ${OLD} (${ARCHIVE})` : OLD;
	const lines = [
		`# Parity (${MODE}): ${NEW} against ${against}`,
		'',
		verdictLine(results, 'content'),
		'',
		CONTENT_ONLY ? '_Visual: not compared (content only)._' : verdictLine(results, 'visual'),
		'',
		`${new Date().toISOString().slice(0, 16)} UTC, ${FAST ? 'fast (1440 light)' : '1440 and 390, light and dark'}, ${Math.round(seconds / 60)} min, ` +
			`${RULES.length} accepted changes (${ACCEPTED_FILE.split('/').pop()}).`,
		'',
		'Kinds: **regression** (not explained), **index** (the two indexes hold other versions of the records; rerun later), ' +
			'**accepted** (a rule in the accepted-changes file), **expected** (a decided difference from blento.app), **live** (data that changes between loads).',
		''
	];
	const section = (title: string, list: SiteResult[], keep: (finding: Finding) => boolean) => {
		if (!list.length) return;
		lines.push(`## ${title}`, '');
		for (const result of list) {
			lines.push(`### ${result.site}`, '', `In the sample for: ${result.reasons.join('; ')}.`, '');
			if (result.failed) lines.push(`Could not check: ${result.failed}`, '');
			const grouped = new Map<string, Finding & { views: string[]; cards: string[] }>();
			for (const finding of result.findings.filter(keep)) {
				const what = finding.what
					.replace(/"[^"]*"/g, '"…"')
					.replace(/\d+(\.\d+)?%/g, '…%')
					.replace(/rect [\d,]+ → [\d,]+/, 'rect')
					.replace(/page height \d+ → \d+/, 'page height');
				const id = `${finding.layer}|${finding.kind}|${finding.type ?? finding.card ?? ''}|${what}|${finding.reason ?? ''}`;
				const entry = grouped.get(id);
				if (entry) {
					if (finding.card && !entry.cards.includes(finding.card)) entry.cards.push(finding.card);
					if (!entry.views.includes(finding.view)) entry.views.push(finding.view);
				} else
					grouped.set(id, {
						...finding,
						views: [finding.view],
						cards: finding.card ? [finding.card] : []
					});
			}
			for (const finding of grouped.values()) {
				const cards =
					finding.cards.length > 1
						? `${finding.cards.length} cards (${finding.type ?? '?'}), e.g. ${finding.cards[0]}: `
						: finding.card
							? `card ${finding.card}${finding.type ? ` (${finding.type})` : ''}: `
							: '';
				const reason = finding.reason ? ` — ${finding.reason}` : '';
				lines.push(
					`- ${finding.layer} **${finding.kind}** [${finding.views.join(', ')}] ${cards}${finding.what}${reason}`
				);
			}
			const views = [
				...new Set(
					result.findings
						.filter((f) => f.layer === 'visual' && f.kind !== 'live')
						.map((f) => f.view)
				)
			];
			for (const view of views.slice(0, 2)) {
				const base = `shots/${safeName(result.site)}.${view}`;
				if (existsSync(`${OUT}/${base}.old.png`))
					lines.push(
						`- ${view}: [old](${base}.old.png) · [new](${base}.new.png) · [diff](${base}.diff.png)`
					);
			}
			lines.push('');
		}
	};
	const is = (kind: Kind, layer?: Layer) => (finding: Finding) =>
		finding.kind === kind && (!layer || finding.layer === layer);
	const unused = unusedRules(results);
	if (unused.length)
		lines.push(
			'## Accepted rules that matched nothing',
			'',
			'Remove them once the change they accept is in production (`accepted-changes.json`):',
			'',
			...unused.map((rule) => `- \`${rule.id}\` (${rule.pr}): ${rule.why}`),
			''
		);
	section(
		'Content regressions',
		results.filter((result) => result.content === 'regression'),
		is('regression', 'content')
	);
	section(
		'Visual regressions',
		results.filter((result) => result.visual === 'regression'),
		is('regression', 'visual')
	);
	section(
		'Could not check',
		results.filter((result) => result.failed),
		() => false
	);
	section(
		'Index lag (the two indexes hold different versions of the site)',
		results.filter((result) => result.content === 'index' || result.visual === 'index'),
		is('index')
	);
	section(
		'Accepted changes',
		results.filter((result) => result.findings.some(is('accepted'))),
		is('accepted')
	);
	section(
		'Expected differences',
		results.filter((result) => result.findings.some(is('expected'))),
		is('expected')
	);
	lines.push(
		'## Every site',
		'',
		'| Site | Content | Visual | Regression / index / accepted / expected / live | Seconds |',
		'| --- | --- | --- | --- | --- |'
	);
	for (const result of results) {
		const n = (kind: Kind) => result.findings.filter((finding) => finding.kind === kind).length;
		lines.push(
			`| ${result.site} | ${result.failed ? 'not checked' : result.content} | ${result.failed ? 'not checked' : result.visual} | ${n('regression')} / ${n('index')} / ${n('accepted')} / ${n('expected')} / ${n('live')} | ${result.seconds} |`
		);
	}
	return lines.join('\n') + '\n';
}

mkdirSync(OUT, { recursive: true });
console.log(
	`${MODE}: ${NEW} against ${ARCHIVE ?? OLD}, ${sites.length} sites, ${FAST ? 'fast' : 'full'}, ${RULES.length} accepted changes → ${OUT}`
);
const browser = await chromium.launch();
const results: SiteResult[] = [];
const started = Date.now();
for (const [index, site] of sites.entries()) {
	let result = await runSite(browser, site);
	// One retry: headless Chromium sometimes fails a full-page capture.
	if (result.failed) result = await runSite(browser, site);
	results.push(result);
	const n = (kind: Kind, layer: Layer) =>
		result.findings.filter((finding) => finding.kind === kind && finding.layer === layer).length;
	console.log(
		`[${index + 1}/${sites.length}] ${result.site}: content ${result.content} (${n('regression', 'content')} regression), ` +
			`visual ${result.visual} (${n('regression', 'visual')} regression) ${result.seconds}s${result.failed ? ` — could not check: ${result.failed}` : ''}`
	);
	writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, '\t'));
	if (!ARCHIVE) await new Promise((done) => setTimeout(done, PAUSE_MS));
}
await browser.close();
const markdown = report(results, (Date.now() - started) / 1000);
writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, '\t'));
writeFileSync(`${OUT}/report.md`, markdown);
console.log(markdown.split('\n')[2]);
console.log(markdown.split('\n')[4]);
const unused = unusedRules(results);
if (unused.length)
	console.log(
		`Accepted rules that matched nothing (remove after the deploy): ${unused.map((rule) => rule.id).join(', ')}`
	);
console.log(`${OUT}/report.md`);
// --fail-unused (deploy-check): an accepted rule that explained nothing on any site has done its
// job (the change is in production) or never matched; either way it must go.
const failUnused =
	args.includes('--fail-unused') && !flag('sites') && !flag('limit') && unused.length;
if (failUnused) console.log('FAIL: accepted rules that matched nothing; remove them.');
const failing =
	!!failUnused ||
	results.some(
		(result) =>
			result.failed ||
			result.content === 'regression' ||
			(!CONTENT_ONLY && result.visual === 'regression')
	);
process.exit(failing ? 1 : 0);
