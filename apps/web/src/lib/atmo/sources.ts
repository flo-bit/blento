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
		const text = await response.text();
		return text.length > 2_000_000 ? undefined : JSON.parse(text);
	} catch {
		return undefined;
	}
}
