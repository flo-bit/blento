/**
 * Screenshots of the reader for every fixture (wide and narrow), plus extra URLs given as
 * `name=url-query` arguments. Output: `reports/screenshots/` or the folder in SCREENSHOT_DIR.
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mockPds } from './mock-pds.ts';
import { serve } from './serve.ts';

const out =
	process.env.SCREENSHOT_DIR ?? fileURLToPath(new URL('../reports/screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });
const port = 4199;
const server = await serve(port);
// The PDS mode, against a local stand-in PDS that serves the multipage fixture over XRPC.
const pds = await mockPds('multipage', 4198);
const browser = await chromium.launch();

const shots: [string, string][] = [
	['bento', '?fixture=bento'],
	['linktree', '?fixture=linktree'],
	['sections', '?fixture=sections'],
	['multipage-home', '?fixture=multipage'],
	['multipage-about', '?fixture=multipage#/about'],
	['multipage-blog', '?fixture=multipage#/blog'],
	['multipage-post', '?fixture=multipage#/blog/3mfxdoc22222a'],
	[
		'pds-blog',
		'?handle=jonas.example.com&resolver=http://127.0.0.1:4198&plc=http://127.0.0.1:4198#/blog'
	],
	...process.argv.slice(2).map((arg) => arg.split(/=(.*)/s).slice(0, 2) as [string, string])
];

for (const [name, query] of shots) {
	for (const [suffix, width] of [
		['', 1280],
		['-narrow', 420]
	] as const) {
		if (suffix && name.includes('-') && !name.endsWith('home')) continue;
		const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: 'light' });
		const messages: string[] = [];
		page.on('console', (message) => messages.push(message.text()));
		page.on('pageerror', (error) => messages.push(`ERROR ${error.message}`));
		await page.goto(`http://127.0.0.1:${port}/reader/${query}`);
		await page.waitForSelector('html[data-ready]', { timeout: 30_000 });
		await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
		const state = await page.evaluate(() => ({ ...document.documentElement.dataset }));
		await page.screenshot({ path: `${out}/${name}${suffix}.png`, fullPage: true });
		console.log(
			`${name}${suffix}: ready=${state.ready} reads=${state.reads}`,
			messages.filter((m) => !m.startsWith('page.atmo reader')).slice(0, 3)
		);
		await page.close();
	}
}

await browser.close();
server.close();
pds.close();
