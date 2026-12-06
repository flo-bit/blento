/**
 * Serves the demo renderer: `/site/<did>` renders a site of the local snapshot, converted with
 * `migrate()`. Query: `preset`, `accent`, `base` (palette name or rrggbb), `scheme`, `surface`,
 * `density` replace the stored theme. Fonts are bundled from this package's own stylesheets.
 */
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import { migrate, type LegacyRecord } from '@blento/atmo-page';
import { cdnUrl, records } from '../compare/network.ts';
import {
	isPresetId,
	paletteName,
	presetTheme,
	seedOf,
	type ThemeColor,
	type ThemeInput
} from '../src/index.ts';
import { renderPage } from './render.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** The font stylesheet with its woff2 files, built once into memory. */
async function assets(): Promise<Map<string, { type: string; body: Uint8Array }>> {
	const result = await build({
		entryPoints: [here('../fonts/all.css')],
		bundle: true,
		write: false,
		outdir: here('./dist'),
		loader: { '.woff2': 'file' },
		assetNames: 'fonts/[name]',
		logLevel: 'silent'
	});
	const files = new Map<string, { type: string; body: Uint8Array }>();
	for (const file of result.outputFiles) {
		const name = file.path.slice(here('./dist').length).replace(/\\/g, '/');
		files.set(name, {
			type: name.endsWith('.css') ? 'text/css' : 'font/woff2',
			body: file.contents
		});
	}
	files.set('/style.css', { type: 'text/css', body: readFileSync(here('./style.css')) });
	return files;
}

function color(value: string | null): ThemeColor | undefined {
	if (!value) return undefined;
	const name = paletteName(value);
	if (name) return { ...seedOf(name), name };
	const hex = /^#?([0-9a-f]{6})$/i.exec(value)?.[1];
	if (!hex) return undefined;
	const n = parseInt(hex, 16);
	return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
}

export function themeFromQuery(stored: ThemeInput, query: URLSearchParams): ThemeInput | undefined {
	if (![...query.keys()].length) return undefined;
	const preset = query.get('preset');
	const theme: ThemeInput = isPresetId(preset) ? presetTheme(preset) : { ...stored };
	theme.accent = color(query.get('accent')) ?? stored.accent;
	theme.base = color(query.get('base')) ?? stored.base;
	for (const key of ['scheme', 'surface', 'density', 'cardRadius', 'buttonRadius'] as const) {
		if (query.get(key)) theme[key] = query.get(key)!;
	}
	return theme;
}

export async function serve(port: number, network: string): Promise<Server> {
	const files = await assets();
	const server = createServer((request, response) => {
		const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
		const file = files.get(url.pathname);
		if (file) {
			response.writeHead(200, { 'content-type': file.type });
			return response.end(file.body);
		}
		const did = /^\/site\/(did:[a-z]+:[a-zA-Z0-9._:%-]+)$/.exec(
			decodeURIComponent(url.pathname)
		)?.[1];
		const all = (collection: string) => records(did ?? '', collection) as unknown as LegacyRecord[];
		const migration = did
			? migrate({
					did,
					cards: all('app.blento.card'),
					sections: all('app.blento.section'),
					nodes: all('app.blento.node'),
					pages: all('app.blento.page'),
					publications: all('site.standard.publication')
				})
			: null;
		const page = migration?.pages.find((entry) => entry.uri === migration.site.value.home);
		if (!did || !migration || !page) {
			response.writeHead(404, { 'content-type': 'text/plain' });
			return response.end('Not found');
		}
		response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
		response.end(
			renderPage({
				did,
				site: migration.site.value,
				page: page.value,
				profile: records(did, 'app.bsky.actor.profile')[0]?.value,
				blobUrl: (repo, cid) => cdnUrl(network, repo, cid),
				theme: themeFromQuery(migration.site.value.theme ?? {}, url.searchParams),
				head: '<link rel="stylesheet" href="/all.css"><link rel="stylesheet" href="/style.css">'
			})
		);
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1]?.endsWith('serve.ts')) {
	const port = Number(process.argv[2] ?? 5633);
	await serve(port, process.argv[3] ?? 'http://127.0.0.1:5632');
	console.log(`demo on http://127.0.0.1:${port}/site/<did>`);
}
