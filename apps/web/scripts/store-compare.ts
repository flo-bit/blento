/**
 * Renders sites into a local page store and compares each stored copy with the live page
 * (planning/page-cache.md §10, step 4). Needs a production build under `wrangler dev` with the
 * store bindings (local KV and queue) and a render secret:
 *
 *   pnpm build
 *   pnpm exec wrangler dev --env atmo-page --port 8823 --var RENDER_SECRET:local
 *   pnpm exec tsx scripts/store-compare.ts --dev http://127.0.0.1:8823 --secret local \
 *     [--live https://atmo.page] [--out <file.json>] handle…
 *
 * For each site: `POST /api/render/site` (sizes, render times, KV writes), a second time (it must
 * write nothing), then every stored copy read back from local KV (`wrangler kv key get --local`),
 * gunzipped, and compared with
 * - a fresh request to the dev server for the same address (`same`: byte-identical), and
 * - the live page, after removing what differs between two deployments (asset hashes, the
 *   Kit version and env blobs): `text` is whether the visible text is identical, `similarity` the
 *   share of identical lines.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const flag = (name: string, fallback: string) => {
	const index = args.indexOf(`--${name}`);
	return index >= 0 ? args.splice(index, 2)[1] : fallback;
};
const dev = flag('dev', 'http://127.0.0.1:8823');
const live = flag('live', 'https://atmo.page');
const secret = flag('secret', 'local');
const out = flag('out', '');
const handles = args;

const resolveHandle = async (handle: string) => {
	if (handle.startsWith('did:')) return handle;
	const response = await fetch(
		`https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=${handle}`
	);
	return ((await response.json()) as { did: string }).did;
};

const render = async (did: string) => {
	const response = await fetch(`${dev}/api/render/site`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'X-Render-Secret': secret },
		body: JSON.stringify({ did, reason: 'manual' })
	});
	if (!response.ok) throw new Error(`render ${did}: ${response.status} ${await response.text()}`);
	return (await response.json()) as {
		outcome: string;
		reason?: string;
		pages: {
			variant: string;
			path: string;
			status: number;
			bytes?: number;
			gzip?: number;
			ms: number;
			written: boolean;
		}[];
		deps: number;
		nextDue: number;
		ms: number;
		writes: { kv: number; kvDeletes: number; d1: number };
	};
};

const wrangler = (...rest: string[]) =>
	execFileSync('pnpm', ['exec', 'wrangler', ...rest, '--env', 'atmo-page', '--local'], {
		encoding: 'buffer',
		stdio: ['ignore', 'pipe', 'ignore'],
		maxBuffer: 64 * 1024 * 1024
	});

const stored = (did: string, variant: string, path: string) =>
	gunzipSync(
		wrangler('kv', 'key', 'get', `page:1:${did}:${variant}:${path}`, '--binding', 'PAGES')
	).toString('utf8');

/** What differs between two deployments of the same code and data. */
const normalize = (html: string) =>
	html
		.replace(/\/_app\/immutable\/[^"'\s)]+/g, '/_app/immutable/*')
		.replace(/__sveltekit_[a-z0-9]+/g, '__sveltekit_*')
		.replace(/version:\s*"[^"]*"/g, 'version:"*"')
		.replace(/env:\s*\{[^}]*\}/g, 'env:{}')
		.replace(/"(?:sha256|sha384|sha512)-[^"]+"/g, '"sha-*"');

const text = (html: string) =>
	html
		.replace(/<script[\s\S]*?<\/script>/g, ' ')
		.replace(/<style[\s\S]*?<\/style>/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

function similarity(a: string, b: string) {
	const left = a.split(/(?=<)/);
	const right = new Map<string, number>();
	for (const line of b.split(/(?=<)/)) right.set(line, (right.get(line) ?? 0) + 1);
	let same = 0;
	for (const line of left) {
		const count = right.get(line) ?? 0;
		if (count) {
			same++;
			right.set(line, count - 1);
		}
	}
	return same / Math.max(left.length, b.split(/(?=<)/).length);
}

/** The address of a stored copy, or undefined where a local request cannot reach it. */
const urlOf = (base: string, handle: string, variant: string, path: string) => {
	// The stored not-found page is what a missing path one segment below the site shows.
	const page = path === '!404' ? '/store-compare-no-such-page' : path;
	if (variant === 'c')
		return { url: `${base}/p/${handle}${page === '/' ? '' : page}`, headers: {} };
	// A subdomain is chosen by the Host, which fetch cannot set.
	if (variant.endsWith('.atmo.page')) return undefined;
	return { url: `${base}${page}`, headers: { 'X-Custom-Domain': variant.slice(2) } };
};

const results = [];
for (const handle of handles) {
	const did = await resolveHandle(handle);
	try {
		const first = await render(did);
		const second = await render(did);
		const pages = [];
		for (const page of first.pages.filter((entry) => entry.bytes !== undefined)) {
			const html = stored(did, page.variant, page.path);
			const local = urlOf(dev, handle, page.variant, page.path);
			const fresh = local
				? await (await fetch(local.url, { headers: local.headers })).text()
				: undefined;
			const remote = urlOf(live, handle, page.variant, page.path);
			const liveHtml = page.variant === 'c' && remote ? await (await fetch(remote.url)).text() : '';
			pages.push({
				variant: page.variant,
				path: page.path,
				status: page.status,
				bytes: page.bytes,
				gzip: page.gzip,
				ms: page.ms,
				sameAsLocal: fresh === undefined ? null : html === fresh,
				...(liveHtml
					? {
							liveText: text(normalize(html)) === text(normalize(liveHtml)),
							liveSimilarity: Number(similarity(normalize(html), normalize(liveHtml)).toFixed(3))
						}
					: {})
			});
		}
		const row = {
			handle,
			did,
			outcome: first.outcome,
			reason: first.reason,
			ms: first.ms,
			deps: first.deps,
			nextDueInH: Number(((first.nextDue - Date.now()) / 3_600_000).toFixed(2)),
			writes: first.writes,
			secondOutcome: second.outcome,
			secondWrites: second.writes.kv,
			pages
		};
		results.push(row);
		const home = pages.find((page) => page.path === '/' && page.variant === 'c');
		console.log(
			`${handle}: ${first.outcome} ${first.ms}ms pages=${pages.length} kv=${first.writes.kv}` +
				` again=${second.outcome}/${second.writes.kv} home=${home?.bytes}B/${home?.gzip}B gz` +
				` local=${pages.every((page) => page.sameAsLocal !== false) ? 'same' : 'DIFF'}` +
				` live text=${home?.liveText} sim=${home?.liveSimilarity}`
		);
	} catch (error) {
		console.log(`${handle}: ERROR ${(error as Error).message}`);
		results.push({ handle, did, error: (error as Error).message });
	}
}
if (out) writeFileSync(out, JSON.stringify(results, null, '\t'));
