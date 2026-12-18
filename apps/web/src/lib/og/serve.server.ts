/**
 * `GET /<did>/og.jpg?p=<path>&v=<version>`: a page's share card.
 *
 * Built from current public records every time (`loadShareSource`), so a page that is gone or
 * blocked serves no card. The bytes are keyed by the card's content version in R2
 * (`og/cards/<template>/<did>/<version>.jpg`): a cache hit draws nothing. A miss draws only
 * within the budget (`budget.server.ts`) and never for bulk crawlers; anything else gets the
 * static image. A `v` that is not the current version is answered with the current card.
 */
import type { R2Bucket } from '@cloudflare/workers-types';
import type { Did } from '@atcute/lexicons';
import { loadShareSource } from '#lib/atmo/view.server.ts';
import { appAssets } from './assets.server.ts';
import { claim, clientKind } from './budget.server.ts';
import { drawShareCard } from './render.ts';
import { shareCard, shareVersion, TEMPLATE } from './share.ts';

const MAX_BYTES = 1024 * 1024;
export const cardKey = (did: string, version: string) =>
	`og/cards/${TEMPLATE}/${encodeURIComponent(did)}/${version}.jpg`;

const fallback = () =>
	new Response(null, {
		status: 302,
		headers: { Location: '/og-default.png', 'Cache-Control': 'public, max-age=60' }
	});

const jpeg = (bytes: ArrayBuffer | Uint8Array | null, etag: string, maxAge: number) =>
	new Response(bytes as BodyInit | null, {
		headers: {
			'Content-Type': 'image/jpeg',
			ETag: `"${etag}"`,
			// Keyed by version: a new card has a new address, so shared caches may keep this one.
			'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}`
		}
	});

const pending = new Map<string, Promise<{ bytes: Uint8Array; complete: boolean } | null>>();

export async function serveShareCard(options: {
	request: Request;
	did: Did;
	path: string;
	platform?: App.Platform;
}): Promise<Response> {
	const { request, did, path, platform } = options;
	const head = request.method === 'HEAD';
	let source;
	try {
		source = await loadShareSource({ did, path, platform });
	} catch (cause) {
		console.error('share card: records unavailable', cause);
		return fallback();
	}
	if (!source) return new Response('Not found', { status: 404 });
	const card = shareCard(source);
	const version = await shareVersion(card);
	const asked = new URL(request.url).searchParams.get('v');
	// An old address keeps working, with a short lifetime so it picks up the current card.
	const maxAge = asked === version ? 86_400 : 300;
	if (request.headers.get('if-none-match')?.includes(version)) {
		return new Response(null, { status: 304, headers: { ETag: `"${version}"` } });
	}

	const bucket = platform?.env?.OG_IMAGES as R2Bucket | undefined;
	const db = platform?.env?.RENDER_DB ?? platform?.env?.DB;
	const key = cardKey(did, version);
	try {
		if (bucket) {
			const stored = await bucket.get(key);
			if (stored && stored.size <= MAX_BYTES)
				return jpeg(head ? null : await stored.arrayBuffer(), version, maxAge);
		}
		const kind = clientKind(request);
		if (head || kind === 'bulk' || !bucket || !db) return fallback();
		let job = pending.get(key);
		if (!job) {
			job = (async () => {
				const release = await claim(db, key, kind === 'social');
				if (!release) return null;
				try {
					// Another isolate may have finished while this one waited for the lease.
					const again = await bucket.get(key);
					if (again) return { bytes: new Uint8Array(await again.arrayBuffer()), complete: true };
					const drawn = await drawShareCard(card, await appAssets(did, platform));
					if (drawn.bytes.length > MAX_BYTES) throw new Error('Share card too large');
					// A picture that did not load (an outage): served for now, drawn again later.
					if (drawn.complete)
						await bucket.put(key, drawn.bytes, { httpMetadata: { contentType: 'image/jpeg' } });
					return drawn;
				} finally {
					await release().catch((cause) => console.error('share card: lease release', cause));
				}
			})().finally(() => pending.delete(key));
			pending.set(key, job);
		}
		const drawn = await job;
		if (!drawn) return fallback();
		return jpeg(drawn.bytes, version, drawn.complete ? maxAge : 60);
	} catch (cause) {
		console.error('share card failed', cause);
		return fallback();
	}
}
