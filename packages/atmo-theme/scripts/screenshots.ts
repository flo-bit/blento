/**
 * Screenshots of every preset on the same content (real sites from the local snapshot, drawn by
 * the demo renderer; pictures are placeholders). Output: the folder given, default `screenshots/`.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { network } from '../compare/network.ts';
import { serve } from '../demo/serve.ts';
import { presetIds } from '../src/index.ts';

const out = process.argv[2] ?? new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const servers = [await network(5632), await serve(5633, 'http://127.0.0.1:5632')];
const browser = await chromium.launch();

const shots: [name: string, did: string, query: string][] = [
	// Stored colours: blue on gray. Links, text, coloured cards, pictures.
	['cards', 'did:plc:r6n74uerpl7ynhzgyretba26', ''],
	// Pink on slate. Buttons in four colours.
	['buttons', 'did:plc:yi3mv6oyftjonzvd3sarkoeb', ''],
	// Colours without a palette name: derived ramps.
	['custom', 'did:plc:r6n74uerpl7ynhzgyretba26', '&accent=e2725b&base=1f3a5f']
];

for (const [name, did, query] of shots) {
	for (const preset of presetIds) {
		for (const scheme of ['light', 'dark'] as const) {
			const page = await browser.newPage({
				viewport: { width: 1280, height: 1180 },
				colorScheme: scheme
			});
			await page.goto(`http://127.0.0.1:5633/site/${did}?preset=${preset}${query}`);
			await page.waitForLoadState('networkidle');
			await page.evaluate(() => document.fonts.ready);
			const file = `${preset.replace(/-\d+$/, '')}-${name}-${scheme}.png`;
			await page.screenshot({ path: `${out}/${file}` });
			console.log(file);
			await page.close();
		}
	}
}
await browser.close();
for (const server of servers) server.close();
