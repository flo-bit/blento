import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';
import { Globe } from '@sketchyicons/svelte/icons/globe';

// The atmo.page homepage's link preview (static/atmo/og-home.png, 1200 × 630), drawn like the
// page: stone background, Shantell Sans heading with "the fun way." in pink, the globe icon and
// two of the hero's cards. Same approach as atmo.rsvp's generate-og.ts. No server needed.
const require = createRequire(import.meta.url);
const file = (path) => readFile(require.resolve(path));
const dataUrl = async (path, type) =>
	`data:${type};base64,${(await file(path)).toString('base64')}`;
const asset = async (name) =>
	`data:image/webp;base64,${(await readFile(new URL(`../static/home/${name}`, import.meta.url))).toString('base64')}`;

const hand = await dataUrl(
	'@fontsource-variable/shantell-sans/files/shantell-sans-latin-wght-normal.woff2',
	'font/woff2'
);
const sans = await dataUrl(
	'@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
	'font/woff2'
).catch(() => undefined);
const globe = Globe.map(([, { d }]) => `<path d="${d}" />`).join('');
const [corgi, rumours] = await Promise.all([asset('corgi.webp'), asset('rumours.webp')]);

const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<style>
	@font-face { font-family: Hand; src: url(${hand}) format('woff2'); font-weight: 300 800; }
	${sans ? `@font-face { font-family: Sans; src: url(${sans}) format('woff2'); font-weight: 100 900; }` : ''}
	* { box-sizing: border-box; }
	body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative;
		background: #f5f5f4; color: #0c0a09; font-family: Sans, system-ui, sans-serif; }
	.center { position: absolute; inset: 0; display: flex; flex-direction: column;
		align-items: center; justify-content: center; text-align: center; }
	.logo { display: flex; align-items: center; gap: 14px; font-family: Hand; font-weight: 700; font-size: 40px; }
	.logo svg { width: 52px; height: 52px; padding: 7px; border-radius: 13px; background: #f6339a; }
	.logo span { color: #e60076; }
	h1 { margin: 34px 0 0; font-family: Hand; font-weight: 700; font-size: 78px; line-height: 1.12; }
	h1 span { color: #e60076; }
	.card { position: absolute; width: 230px; height: 230px; border-radius: 28px; overflow: hidden;
		background: rgb(231 229 228 / 0.5); }
	.card img { width: 100%; height: 100%; object-fit: cover; display: block; }
	.left { left: -40px; top: 330px; transform: rotate(-9deg); }
	.right { right: -36px; top: 60px; transform: rotate(8deg); }
	.caption { position: absolute; inset: auto 0 0 0; padding: 48px 18px 16px; color: white;
		background: linear-gradient(to top, rgb(12 10 9 / 0.8), transparent); font-size: 20px; font-weight: 600; }
	.caption small { display: block; font-size: 15px; font-weight: 400; opacity: 0.85; }
</style>
<div class="card left"><img src="${corgi}" alt="" /></div>
<div class="card right"><img src="${rumours}" alt="" />
	<div class="caption">Go Your Own Way<small>Fleetwood Mac</small></div></div>
<div class="center">
	<div class="logo">
		<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">${globe}</svg>
		<div>atmo<span>.page</span></div>
	</div>
	<h1>Your own website,<br /><span>the fun way.</span></h1>
</div>
</html>`;

const browser = await chromium.launch();
try {
	const page = await browser.newPage({
		viewport: { width: 1200, height: 630 },
		deviceScaleFactor: 1
	});
	await page.setContent(html);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: new URL('../static/atmo/og-home.png', import.meta.url).pathname });
	console.log('Generated static/atmo/og-home.png (1200 × 630).');
} finally {
	await browser.close();
}
