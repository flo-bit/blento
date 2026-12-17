/**
 * Browser reads for live examples: one reader per account, shared by every variant on screen,
 * so a comparison of many sizes and Looks asks each source once. Only the origins published
 * pages may call; no server proxy.
 */
import { sourceReader, DEFAULT_ALLOWED_ORIGINS, memoryCache } from '@atmo-dev/kit/page-sources';

const readers = new Map<string, ReturnType<typeof sourceReader>>();
const cache = memoryCache();

export function liveReader(did: string) {
	let reader = readers.get(did);
	if (!reader)
		readers.set(
			did,
			(reader = sourceReader({ ownerDid: did, allowedOrigins: DEFAULT_ALLOWED_ORIGINS, cache }))
		);
	return reader;
}
