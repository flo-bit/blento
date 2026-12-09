#!/usr/bin/env node
/**
 * Appends the page store's hooks to the built Worker (`.svelte-kit/cloudflare/_worker.js`), after
 * `contrail append-scheduled` (package.json `build`):
 *
 * - an in-process renderer: the Worker's own `fetch`, registered with a random per-isolate token
 *   (`lib/atmo/store/internal.ts`). Store renders are requests through it; nothing outside the
 *   isolate knows the token.
 * - `queue(batch, env, ctx)`: one site per message, rendered through `POST /api/render/site` in
 *   this isolate. A failed render retries the message (Queues' backoff, wrangler.jsonc).
 * - the asset archive: an `_app/immutable/*` file the current build does not have is served from
 *   the R2 bucket `ASSETS_ARCHIVE` (`src/lib/atmo/store/asset-archive.ts`), so stored pages of
 *   earlier builds keep their scripts and styles.
 *
 * Idempotent: a bundle that already has the marker is left as is.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MARKER = '// atmo-page: page store';
const path = fileURLToPath(new URL('../.svelte-kit/cloudflare/_worker.js', import.meta.url));
const code = readFileSync(path, 'utf8');
if (code.includes(MARKER)) {
	console.log('append-render-queue: already patched');
	process.exit(0);
}

const patched = `${code}
${MARKER}, patched by scripts/append-render-queue.mjs
import __atmo_store_worker__ from "./_worker.js";
import { serveArchived as __atmo_serve_archived__ } from "../../src/lib/atmo/store/asset-archive.ts";
const __atmo_store_fetch__ = __atmo_store_worker__.fetch;
const __atmo_store_register__ = (env, ctx) => {
	if (globalThis.__atmoInternal) return;
	const token = crypto.randomUUID() + crypto.randomUUID();
	globalThis.__atmoInternal = {
		token,
		render: (request) => __atmo_store_fetch__.call(__atmo_store_worker__, request, env, ctx)
	};
};
__atmo_store_worker__.fetch = function (request, env, ctx) {
	__atmo_store_register__(env, ctx);
	return __atmo_serve_archived__(request, env.ASSETS_ARCHIVE, () =>
		__atmo_store_fetch__.call(this, request, env, ctx)
	);
};
__atmo_store_worker__.queue = async function (batch, env, ctx) {
	__atmo_store_register__(env, ctx);
	for (const message of batch.messages) {
		const request = new Request("http://localhost/api/render/site", {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"x-atmo-internal": globalThis.__atmoInternal.token
			},
			body: JSON.stringify(message.body)
		});
		try {
			const response = await __atmo_store_fetch__.call(__atmo_store_worker__, request, env, ctx);
			await response.text();
			if (response.ok) message.ack();
			else if (response.status >= 400 && response.status < 500) {
				// A malformed message never succeeds.
				console.error("render queue: dropped", response.status, JSON.stringify(message.body));
				message.ack();
			} else message.retry();
		} catch (error) {
			console.error("render queue:", error);
			message.retry();
		}
	}
};
`;
writeFileSync(path, patched);
console.log('append-render-queue: queue() and the store renderer appended');
