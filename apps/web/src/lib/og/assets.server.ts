/**
 * Render assets in the app: the WASM module, the site font set and owner blobs from the image
 * CDN. Fonts are bundled (`?url` assets read from the Worker's own static files), never fetched
 * from a third party. Images are only ever the owner's blobs, through Kit's bounded JPEG fetch
 * from one configured origin.
 */
import { fetchOgJpeg } from '@atmo-dev/kit/og-render';
import { dev } from '$app/env';
import type { FontId } from '@atmo-dev/kit/page-theme';
import { CDN_URL } from '#lib/atproto/settings.ts';
import { platformSvg } from '#lib/page/platforms.ts';
import type { RenderAssets } from './render.ts';
import type { ImageRef } from './card.ts';
import starters from './starter-images.json';
import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import geistMono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url';
import nunito from '@fontsource-variable/nunito/files/nunito-latin-wght-normal.woff2?url';
import sourceSerif from '@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-normal.woff2?url';
import notoRegular from '@atmo-dev/kit/og-render/fonts/NotoSans-Regular.ttf?url';
import notoBold from '@atmo-dev/kit/og-render/fonts/NotoSans-Bold.ttf?url';

const FONTS: Record<FontId, string> = {
	geist,
	'geist-mono': geistMono,
	nunito,
	'source-serif-4': sourceSerif
};

async function loadWasm(): Promise<WebAssembly.Module | BufferSource> {
	if (globalThis.navigator?.userAgent === 'Cloudflare-Workers')
		return (await import('./wasm.workerd.ts')).default;
	const { readFile } = await import('node:fs/promises');
	const { createRequire } = await import('node:module');
	return readFile(createRequire(import.meta.url).resolve('@takumi-rs/wasm/takumi_wasm_bg.wasm'));
}
let wasm: Promise<WebAssembly.Module | BufferSource> | undefined;

const fonts = new Map<string, Promise<ArrayBuffer>>();
/** A bundled font file, from the app's own assets (`ASSETS` in the Worker, the file in dev). */
function readAsset(path: string, assets?: { fetch: typeof fetch }): Promise<ArrayBuffer> {
	let font = fonts.get(path);
	if (!font) {
		font = (async () => {
			if (path.startsWith('/@fs/')) {
				const { readFile } = await import('node:fs/promises');
				return (await readFile(decodeURIComponent(path.slice(4)))).buffer as ArrayBuffer;
			}
			if (!assets) throw new Error('No asset binding for OG fonts');
			const response = await assets.fetch(new URL(path, 'https://assets.local'));
			if (!response.ok) throw new Error(`OG font ${path}: ${response.status}`);
			return response.arrayBuffer();
		})().catch((cause) => {
			fonts.delete(path);
			throw cause;
		});
		fonts.set(path, font);
	}
	return font;
}

export function imageUrl(did: string, ref: ImageRef): URL {
	const size = ref.avatar ? 'avatar' : 'feed_thumbnail';
	return new URL(`/img/${size}/plain/${encodeURIComponent(did)}/${ref.cid}@jpeg`, CDN_URL);
}

export async function appAssets(
	did: string,
	platform?: App.Platform,
	firstPublish = false
): Promise<RenderAssets> {
	wasm ??= loadWasm().catch((cause) => {
		wasm = undefined;
		throw cause;
	});
	const binding = (platform?.env as { ASSETS?: { fetch: typeof fetch } } | undefined)?.ASSETS;
	const origin = new URL(CDN_URL).origin;
	return {
		wasm: await wasm,
		font: (id, weight) =>
			readAsset(
				id === 'noto-sans' ? (weight === 700 ? notoBold : notoRegular) : FONTS[id],
				binding
			),
		// A picture that does not load leaves its tile empty rather than failing the card.
		image: async (ref) => {
			// Only first review can use a starter before upload. This closed list
			// maps exact content IDs to our static files, never a URL from a draft.
			if (firstPublish && Object.hasOwn(starters, ref.cid)) {
				const path = starters[ref.cid as keyof typeof starters];
				try {
					if (dev && !binding) {
						const { readFile } = await import('node:fs/promises');
						return await readFile(`static${path}`);
					}
					const file = await binding?.fetch(new URL(path, 'https://assets.local'));
					if (file?.ok) return new Uint8Array(await file.arrayBuffer());
				} catch {
					// The card will reflow without this picture.
				}
				return;
			}
			return (
				loopback(origin) ? devImage(imageUrl(did, ref)) : fetchOgJpeg(imageUrl(did, ref), origin)
			).catch(() => undefined);
		},
		icon: (name) => platformSvg(name)
	};
}

/** Local development against a fixture network on loopback (`scripts/fixture-pds.ts`). */
const loopback = (origin: string) =>
	dev && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
async function devImage(url: URL): Promise<Uint8Array> {
	const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
	if (!response.ok || !/^image\/(jpeg|png|webp)$/.test(response.headers.get('content-type') ?? ''))
		throw new Error('Fixture image unavailable');
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.length > 2 * 1024 * 1024) throw new Error('Fixture image too large');
	return bytes;
}
