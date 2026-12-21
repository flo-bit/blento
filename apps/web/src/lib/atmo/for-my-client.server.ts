import { parseSafeUrl } from '#lib/helpers/ssrf.ts';
import { readClient, type ForMyClient } from '#lib/page/cards/for-my/client.ts';

const MAX_BYTES = 64 * 1024;
const TIMEOUT_MS = 4000;
const TTL_MS = 60 * 60 * 1000;
const JSON_PATH = /\.json$/;

// Per isolate: a page shows a handful of apps, and their metadata rarely changes.
const known = new Map<string, { at: number; client: Promise<ForMyClient | undefined> }>();

async function read(clientId: string, fetcher: typeof fetch): Promise<ForMyClient | undefined> {
	const url = parseSafeUrl(clientId);
	if (url.protocol !== 'https:' || !JSON_PATH.test(url.pathname)) return undefined;
	const response = await fetcher(url, {
		redirect: 'manual',
		credentials: 'omit',
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(TIMEOUT_MS)
	});
	if (!response.ok || Number(response.headers.get('content-length')) > MAX_BYTES) {
		await response.body?.cancel();
		return undefined;
	}
	const text = await response.text();
	if (text.length > MAX_BYTES) return undefined;
	return readClient(JSON.parse(text), clientId);
}

/** The checked metadata of the app `clientId` names. Undefined when it cannot be read or fails a check. */
export function fetchClient(
	clientId: string,
	fetcher: typeof fetch = fetch
): Promise<ForMyClient | undefined> {
	const now = Date.now();
	const hit = known.get(clientId);
	if (hit && now - hit.at < TTL_MS) return hit.client;
	const client = read(clientId, fetcher).catch(() => undefined);
	if (known.size > 200) known.clear();
	known.set(clientId, { at: now, client });
	return client;
}
