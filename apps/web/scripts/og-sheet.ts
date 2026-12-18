/**
 * Local comparison sheets for the share card layouts: every fixture in every layout, with the
 * automatic choice marked. Offline: images are the homepage's own sample files.
 *
 *   pnpm --filter @blento/web exec tsx scripts/og-sheet.ts <out-dir>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { initSync, Renderer } from '@takumi-rs/wasm';
import { autoLayout, fits, LAYOUTS, type ShareCard } from '../src/lib/og/card.ts';
import { renderShareCard } from '../src/lib/og/render.ts';
import { fixtures } from '../src/lib/og/fixtures.ts';
import { localAssets } from '../src/lib/og/local-assets.ts';

const out = process.argv[2] ?? '/tmp/og-sheets';
mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
const assets = localAssets((cid) => {
	try {
		return readFileSync(join('static/home', cid));
	} catch {
		return undefined;
	}
});

const thumbs: Record<string, Uint8Array> = {};
const rows: { name: string; auto: string; layouts: string[] }[] = [];
for (const fixture of fixtures) {
	const auto = autoLayout(fixture.content);
	const layouts: string[] = [];
	for (const layout of LAYOUTS) {
		if (!fits(layout, fixture.content)) continue;
		const card: ShareCard = { layout, content: fixture.content, theme: fixture.theme };
		const t0 = performance.now();
		const bytes = await renderShareCard(card, assets, 'jpeg');
		const ms = Math.round(performance.now() - t0);
		const file = `${fixture.id}-${layout}.jpg`;
		writeFileSync(join(out, file), bytes);
		thumbs[file] = bytes;
		layouts.push(layout);
		console.log(file, `${ms}ms`, `${Math.round(bytes.length / 1024)}KB`);
	}
	rows.push({ name: fixture.id, auto, layouts });
}

// One sheet per fixture: its layouts at thumbnail size, labelled, Auto first.
initSync({ module: readFileSync(require.resolve('@takumi-rs/wasm/takumi_wasm_bg.wasm')) });
const renderer = new Renderer();
await renderer.registerFont({
	name: 'label',
	data: readFileSync(
		require.resolve('@fontsource-variable/geist/files/geist-latin-wght-normal.woff2')
	)
});
const W = 600,
	H = 315;
for (const row of rows) {
	const order = [row.auto, ...row.layouts.filter((l) => l !== row.auto)];
	const cols = 3;
	const lines = Math.ceil(order.length / cols);
	const node = {
		type: 'container',
		style: {
			display: 'flex',
			flexWrap: 'wrap',
			gap: 24,
			padding: 24,
			width: cols * W + (cols + 1) * 24,
			backgroundColor: '#e4e4e7',
			fontFamily: 'label'
		},
		children: order.map((layout) => ({
			type: 'container',
			style: { display: 'flex', flexDirection: 'column', gap: 8 },
			children: [
				{
					type: 'text',
					text: `${row.name} · ${layout}${layout === row.auto ? '  (Auto)' : ''}`,
					style: { fontSize: 22, fontWeight: 600, color: '#18181b' }
				},
				{
					type: 'image',
					src: `${row.name}-${layout}.jpg`,
					style: { width: W, height: H, borderRadius: 12 }
				}
			]
		}))
	};
	const sheet = await renderer.render(node as never, {
		width: cols * W + (cols + 1) * 24,
		height: lines * (H + 38) + (lines + 1) * 24,
		format: 'jpeg',
		quality: 88,
		images: order.map((layout) => ({
			src: `${row.name}-${layout}.jpg`,
			data: thumbs[`${row.name}-${layout}.jpg`]
		}))
	});
	writeFileSync(join(out, `sheet-${row.name}.jpg`), sheet);
}
renderer.free();
console.log('sheets in', out);
