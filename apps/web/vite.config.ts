import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { searchForWorkspaceRoot } from 'vite';
import { sveltekitOG } from '@ethercorps/sveltekit-og/plugin';
import { createHash } from 'node:crypto';
import {
	MODE_SCRIPT,
	SVELTE_EVENT_REPLAY,
	SYSTEM_MODE_SCRIPT,
	THEME_SCRIPT,
	reportOnlyDirectives
} from './src/lib/helpers/csp';
import { KIT_PATHS } from './src/lib/atmo/store/asset-archive';

// `pnpm kit:local` links a kit checkout that may live outside this workspace.
const kitRoot = dirname(dirname(createRequire(import.meta.url).resolve('@atmo-dev/kit/theme.css')));
// Until Kit ships the picker, develop against its built subpath without relinking
// the shared editor engine or changing the workspace lockfile.
const pickerRoot = process.env.ATMO_KIT_PATH ? resolve(process.env.ATMO_KIT_PATH) : kitRoot;
const picker = join(pickerRoot, 'dist/stickers.js');

/**
 * Card views moved into `src/lib/page` (planning/page-editor-v3.md, step 4c) keep the scoped-CSS
 * class of their old file (Svelte hashes the path), so published pages stay byte-identical. Goes
 * with the move to the kit (step 5a), which changes every path and bumps `RENDER_VERSION` once.
 */
const CSS_HASH_PATHS: Record<string, string> = {
	'src/lib/page/cards/link/LinkView.svelte': 'src/lib/cards/core/LinkCard/LinkCard.svelte',
	'src/lib/page/cards/github-profile/GitHubProfileView.svelte':
		'src/lib/cards/social/GitHubProfileCard/GitHubProfileCard.svelte',
	'src/lib/page/cards/event/EventView.svelte': 'src/lib/cards/social/EventCard/EventCard.svelte',
	'src/lib/page/cards/guestbook/GuestbookView.svelte':
		'src/lib/cards/social/GuestbookCard/GuestbookCard.svelte',
	'src/lib/page/cards/livestream/LatestLivestreamView.svelte':
		'src/lib/cards/media/LivestreamCard/LivestreamCard.svelte',
	'src/lib/page/cards/listenbrainz/NowPlayingView.svelte':
		'src/lib/cards/media/ListenBrainzCard/ListenBrainzNowPlayingCard/ListenBrainzNowPlayingCard.svelte'
};

const sha256 = (s: string) => `sha256-${createHash('sha256').update(s).digest('base64')}` as const;

const cloudflare = adapter({
	// An isolated local config can omit D1 and read directly from the selected network's PDS.
	platformProxy: process.env.DEV_WRANGLER_CONFIG
		? { configPath: process.env.DEV_WRANGLER_CONFIG }
		: undefined
});

// Kit's event map imports MapLibre's worker with `?url`, which dependency optimization can't load.
// Explicitly optimize date too: excluded Kit sources must use the same Time class as bits-ui.
const optimizeDeps = {
	include: ['@internationalized/date'],
	exclude: ['@atmo-dev/kit', '@atmo-dev/kit/events', '@atmo-dev/kit/events-data']
};

// Kit's editor imports these. Kit itself is excluded above, and the extensions that are not
// dependencies of this app would then load unbundled, each with its own copy of ProseMirror.
const kitEditorDeps = [
	'@tiptap/core',
	'@tiptap/pm/history',
	'@tiptap/pm/model',
	'@tiptap/pm/state',
	'@tiptap/pm/view',
	'@tiptap/starter-kit',
	'@tiptap/suggestion',
	'@tiptap/extension-document',
	'@tiptap/extension-link',
	'@tiptap/extension-paragraph',
	'@tiptap/extension-placeholder',
	'@tiptap/extension-text',
	...['blockquote', 'code', 'code-block', 'hard-break', 'history', 'list', 'mention', 'table'].map(
		(name) => `@atmo-dev/kit > @tiptap/extension-${name}`
	)
];

export default defineConfig({
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			compilerOptions: {
				experimental: { async: true },
				cssHash: ({ hash, css, filename }) => {
					const file = filename && filename !== '(unknown)' ? filename : undefined;
					const key = file && Object.keys(CSS_HASH_PATHS).find((path) => file.endsWith(path));
					return `svelte-${hash(key ? CSS_HASH_PATHS[key] : (file ?? css))}`;
				}
			},
			adapter: cloudflare,
			experimental: { remoteFunctions: true },
			// Absolute asset URLs (`/_app/…`): a stored page is served at more than one depth
			// (src/lib/atmo/store/asset-archive.ts).
			paths: KIT_PATHS,
			// Report-only for now (src/lib/helpers/csp.ts). Hashes, not nonces: public HTML is cached,
			// and SvelteKit adds the hashes of its own inline scripts per page.
			csp: {
				mode: 'hash',
				reportOnly: reportOnlyDirectives(
					[THEME_SCRIPT, MODE_SCRIPT, SYSTEM_MODE_SCRIPT, SVELTE_EVENT_REPLAY].map(sha256)
				)
			}
		}),
		tailwindcss(),
		sveltekitOG()
	],
	// Keep a single copy of these shared deps. @atmo-dev/kit and blento both
	// pull in bits-ui / @internationalized/date / svelte; without deduping, bits-ui's
	// `instanceof Time` checks can fail across copies → "dateValue.toDate is not a
	// function" in the time picker.
	resolve: {
		dedupe: ['bits-ui', '@internationalized/date', 'svelte'],
		// Vitest has no Worker runtime: bindings come from a stub there.
		alias: {
			'@atmo-dev/kit/stickers': existsSync(picker)
				? picker
				: fileURLToPath(new URL('./src/lib/page-blocks/stickers/unavailable.ts', import.meta.url)),
			...(process.env.VITEST
				? {
						'cloudflare:workers': fileURLToPath(
							new URL('./src/test/cloudflare.ts', import.meta.url)
						)
					}
				: {})
		}
	},
	optimizeDeps: { ...optimizeDeps, include: [...optimizeDeps.include, ...kitEditorDeps] },
	// The Cloudflare adapter pre-bundles server dependencies in dev too. Scan the whole app at
	// startup: a dependency found later reloads the server graph mid-request, and the card
	// registry's import cycles do not survive that.
	environments: {
		ssr: {
			optimizeDeps: {
				...optimizeDeps,
				// Imported by the (excluded) Kit sources, so the scan does not see them.
				include: [...optimizeDeps.include, ...kitEditorDeps, 'clsx', 'tailwind-merge'],
				entries: [
					'src/**/*.{svelte,ts}',
					'!src/**/*.test.ts',
					'!src/test/**',
					'!src/lib/atproto/scripts/**'
				]
			}
		}
	},
	// Transform workspace TypeScript and CommonJS packages for SSR + the CF build.
	ssr: {
		noExternal: [/^@blento\//, 'i18n-iso-countries', ...(process.env.VITEST ? ['plyr'] : [])]
	},
	test: {
		include: ['src/**/*.test.ts'],
		setupFiles: ['./src/test/offline.ts']
	},
	server: {
		host: '127.0.0.1',
		port: 5179,
		fs: { allow: [searchForWorkspaceRoot(process.cwd()), kitRoot, pickerRoot] }
	},
	build: {
		sourcemap: true,
		rollupOptions: {
			external: ['cloudflare:sockets']
		}
	}
});
