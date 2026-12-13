import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from '@playwright/test';

// Standalone link preview using the homepage's local art and Kit's text face.
const require = createRequire(import.meta.url);
const kit = createRequire(require.resolve('@atmo-dev/kit/theme.css'));
const font = await readFile(
	kit.resolve('@fontsource-variable/geist/files/geist-latin-wght-normal.woff2'),
	'base64'
);
const walk = await readFile(new URL('../static/home/walk.webp', import.meta.url), 'base64');
const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<style>
 @font-face { font-family: Geist; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 100 900; }
 body { margin: 0; height: 630px; overflow: hidden; background: #fafafa; color: #09090b; font-family: Geist,sans-serif; text-align:center; }
 .logo { display:flex; justify-content:center; align-items:center; gap:11px; margin-top:42px; font-size:42px; letter-spacing:-.065em; font-weight:700; }
 h1 { margin:22px 0 46px; font-size:77px; font-weight:560; letter-spacing:-.065em; }
 em { color:#334bf5; font:italic 1.1em Georgia,serif; letter-spacing:-.06em; }
 img { width:1040px; border:32px solid #fff5d8; border-radius:36px; box-shadow:0 12px 50px #19193326; transform:rotate(-3deg) }
</style>
<div class="logo">
 <svg width="50" height="50" viewBox="-16 -16 32 32" fill="#334bf5">${[0, 45, 90, 135].map((angle) => `<rect x="-3.1" y="-16" width="6.2" height="32" rx="3.1" transform="rotate(${angle})"/>`).join('')}</svg>atmo.page
</div>
<h1>Make a website that feels <em>like you.</em></h1>
<img src="data:image/webp;base64,${walk}" alt="" />
</html>`;

const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
	await page.setContent(html);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: new URL('../static/atmo/og-home.png', import.meta.url).pathname });
} finally {
	await browser.close();
}
