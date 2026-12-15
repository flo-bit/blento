/**
 * Film and show facts for review cards, from tools-atmo's media service. Server only, and only
 * through the private `TOOLS_MEDIA` service binding: there is no public HTTP fallback, no
 * credential here and nothing a visitor's request can steer. Asked while a page is rendered or
 * renewed (stored pages, the editor's preview), never per visit.
 */
import {
	MEDIA_LIMIT,
	mediaKeys,
	readMediaBatch,
	type MediaMap
} from '#lib/page/cards/popfeed/media.ts';

/** The binding answers by path; the host only names the service. */
const BATCH = 'https://api.atmo.tools/xrpc/tools.atmo.api.getMediaBatch';
const TIMEOUT = 4000;

/**
 * The media of a page's review records: at most one batch of the first ten distinct films and
 * shows. Empty without the binding, on any failure and when nothing qualifies, so cards fall
 * back to what their records hold.
 */
export async function loadMedia(
	reviews: unknown,
	platform: App.Platform | undefined
): Promise<MediaMap> {
	const service = platform?.env?.TOOLS_MEDIA;
	if (!service) return {};
	const keys = mediaKeys(reviews, MEDIA_LIMIT);
	if (!keys.length) return {};
	try {
		const response = await service.fetch(`${BATCH}?keys=${keys.join(',')}`, {
			headers: { accept: 'application/json' },
			redirect: 'manual',
			signal: AbortSignal.timeout(TIMEOUT)
		});
		if (response.status !== 200) return {};
		return readMediaBatch(await response.json(), keys);
	} catch {
		return {};
	}
}
