import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { sveltekitOG } from '@ethercorps/sveltekit-og/plugin';

export default defineConfig({
	plugins: [sveltekit(), tailwindcss(), sveltekitOG()],
	// Keep a single copy of these shared deps. @atmo-dev/kit and blento both
	// pull in bits-ui / @internationalized/date / svelte; without deduping, bits-ui's
	// `instanceof Time` checks can fail across copies → "dateValue.toDate is not a
	// function" in the time picker.
	resolve: {
		dedupe: ['bits-ui', '@internationalized/date', 'svelte']
	},
	// Kit's event map imports MapLibre's worker with `?url`, which dependency optimization can't load.
	optimizeDeps: {
		// Explicitly optimize date too: excluded Kit sources must use the same Time class as bits-ui.
		include: ['@internationalized/date'],
		exclude: ['@atmo-dev/kit', '@atmo-dev/kit/events', '@atmo-dev/kit/events-data']
	},
	// Transform workspace TypeScript and CommonJS packages for SSR + the CF build.
	ssr: {
		noExternal: [/^@blento\//, 'i18n-iso-countries']
	},
	server: {
		host: '127.0.0.1',
		port: 5179
	},
	build: {
		sourcemap: true,
		rollupOptions: {
			external: ['cloudflare:sockets']
		}
	}
});
