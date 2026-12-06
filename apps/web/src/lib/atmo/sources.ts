/**
 * Thin source adapter, until `@blento/sources` (track A) is wired in: one public XRPC query
 * against a stored HTTPS origin. Server only.
 */
import { parseSafeUrl } from '#lib/helpers/ssrf.ts';

type Data = Record<string, unknown>;

/** Context values in parameters are replaced as a whole before the call. */
function search(params: unknown, ownerDid: string): URLSearchParams {
	const out = new URLSearchParams();
	for (const [key, raw] of Object.entries((params ?? {}) as Data)) {
		const value =
			(raw as Data | null)?.$type === 'page.atmo.source#ownerDid' ? ownerDid : (raw as unknown);
		for (const entry of Array.isArray(value) ? value : [value]) {
			if (['string', 'number', 'boolean'].includes(typeof entry)) out.append(key, String(entry));
		}
	}
	return out;
}

const MAX_BYTES = 2_000_000;

/** The body as text, or undefined once it passes `limit` bytes (stops reading there). */
export async function readCapped(response: Response, limit: number): Promise<string | undefined> {
	const declared = Number(response.headers.get('content-length'));
	if (declared > limit) {
		await response.body?.cancel().catch(() => {});
		return undefined;
	}
	if (!response.body) return '';
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel().catch(() => {});
			return undefined;
		}
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return new TextDecoder().decode(bytes);
}

export async function runQuery(source: Data, ownerDid: string): Promise<unknown> {
	const target = source.target as Data | undefined;
	if (source.$type !== 'page.atmo.source#query') return undefined;
	if (target?.$type !== 'page.atmo.source#endpoint') return undefined;
	if (typeof source.method !== 'string' || !/^[a-zA-Z0-9.-]+$/.test(source.method)) return;
	try {
		const origin = parseSafeUrl(String(target.uri));
		if (origin.protocol !== 'https:') return undefined;
		const url = `${origin.origin}/xrpc/${source.method}?${search(source.params, ownerDid)}`;
		const response = await fetch(url, {
			signal: AbortSignal.timeout(8000),
			redirect: 'error',
			headers: { accept: 'application/json' }
		});
		if (!response.ok) return undefined;
		const text = await readCapped(response, MAX_BYTES);
		return text === undefined ? undefined : JSON.parse(text);
	} catch {
		return undefined;
	}
}
