// Standalone browser fixture. Neither SvelteKit's router nor its server/remote plugins are used.
import { dirname, resolve } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { build } from 'vite';
import { origin, root, simulation } from './options.mjs';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

const here = import.meta.dirname;
const lib = resolve(here, '../../src/lib');
if (process.env.PUBLIC_ATMO_WRITE !== '0') throw Error('Run with PUBLIC_ATMO_WRITE=0');

await build({
	configFile: false,
	logLevel: 'warn',
	root: here,
	envDir: false,
	define: {
		__PLAYGROUND_ORIGIN__: JSON.stringify(origin),
		indexedDB: 'globalThis.sandboxDatabases',
		localStorage: 'globalThis.sandboxPreferences'
	},
	publicDir: '../../static',
	// The miniature bridge imports Kit components even in the self-contained OG worker.
	worker: { plugins: () => [svelte({ configFile: false, preprocess: vitePreprocess() })] },
	build: { outDir: root, emptyOutDir: true },
	resolve: {
		dedupe: ['bits-ui', '@internationalized/date', 'svelte'],
		alias: { '$app/env/public': resolve(here, 'kit.ts') }
	},
	plugins: [
		{
			name: 'local-publish-fixture',
			enforce: 'pre',
			transformIndexHtml: {
				order: 'pre',
				handler(html) {
					return simulation
						? html
								.replace('./main.ts', './simulation/main.ts')
								.replace('Local publishing sandbox', 'Simulation · Local only')
						: html;
				}
			},
			transform(code, id) {
				if (simulation && id === resolve(here, 'simulation/offline.ts')) {
					// Package the same curated fallback photos as the picker. Never allow the
					// frame to request even a relative URL supplied by an account record.
					const dir = resolve(here, '../../static/home/preview');
					const files = readdirSync(dir)
						.filter((name) => name.endsWith('.webp'))
						.map((name) => [
							`/home/preview/${name}`,
							`data:image/webp;base64,${readFileSync(resolve(dir, name)).toString('base64')}`
						]);
					return code.replace(
						/=\s*__TEMPLATE_PHOTOS__/,
						() => `=${JSON.stringify(Object.fromEntries(files))}`
					);
				}
				if (simulation && id === `${lib}/page/cards/popfeed/PopfeedView.svelte`)
					// Inline the editor's three empty-state examples before the media guard runs.
					return code.replace(
						/\/home\/(?:up|spirited-away|toy-story)\.webp/g,
						(file) =>
							`data:image/webp;base64,${readFileSync(resolve(here, '../../static' + file)).toString('base64')}`
					);
				if (simulation && id === resolve(here, 'kit.ts'))
					return code
						.replace("PUBLIC_SUBDOMAINS = 'true'", "PUBLIC_SUBDOMAINS = 'false'")
						.replace('mina.example', 'offline.invalid');
			},
			/** @param {string} source @param {string | undefined} importer */
			resolveId(source, importer) {
				if (source === '$app/state' || source === '$app/navigation')
					return resolve(here, 'navigation.svelte.ts');
				if (source.startsWith('$app/')) return resolve(here, 'kit.ts');
				if (
					simulation &&
					importer?.endsWith('/page-editor/PageEditor.svelte') &&
					source === './preview.remote.ts'
				)
					return resolve(here, 'simulation/offline.ts');
				if (/\.remote(\.ts)?$/.test(source)) return resolve(here, 'offline.ts');
				if (!importer) return;
				const file = resolve(dirname(importer), source.replace(/^#lib\//, `${lib}/`)).replace(
					/\.ts$/,
					''
				);
				if (simulation) {
					const sim = (name) => resolve(here, 'simulation', name);
					if (file === resolve(here, 'session') || file === resolve(here, 'paths.mjs'))
						return sim('session.ts');
					if (
						importer.endsWith('/SembleCollectionCard/index.ts') &&
						file === `${lib}/atproto/index`
					)
						return sim('semble.ts');
					if (file === `${lib}/page-editor/ui/Account.svelte`) return sim('Account.svelte');
					if (file === `${lib}/components/qr/ShareLink.svelte`) return sim('View.svelte');
					if (
						importer.endsWith('/page-editor/load.server.ts') &&
						/\/(read\.server|view\.server|methods)$/.test(file)
					)
						return sim('legacy.ts');
				}
				if (file === `${lib}/page-editor/host`) return resolve(here, 'host.ts');
				if (source === './Body.svelte' && file === `${lib}/atmo/view/Body.svelte`)
					return resolve(here, 'LocalBody.svelte');
				if (importer.endsWith('/page-editor/bridge.ts') && file === `${lib}/page/bridge/item`)
					return resolve(here, 'drawing.ts');
				if (/\/atproto\/(index|auth\.svelte|LoginModal\.svelte|methods)$/.test(file))
					return resolve(here, 'offline.ts');
				// Store the .example canonical in the records, but open/copy the loopback result.
				if (importer.endsWith('/SiteAddress.svelte') && file === `${lib}/subdomains/host`)
					return resolve(here, 'address.ts');
				if (file === `${lib}/page-editor/ui/CustomDomain.svelte`)
					return resolve(here, 'NoDomains.svelte');
			}
		},
		svelte({
			configFile: false,
			preprocess: vitePreprocess(),
			compilerOptions: { experimental: { async: true } }
		}),
		tailwindcss()
	]
});
