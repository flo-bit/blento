import { PUBLIC_DOMAIN } from '$app/env/public';
import type { AtmoView, ThemeView } from '#lib/page/types.ts';
import { isDid, isHandle } from '@atcute/lexicons/syntax';
import { safePath } from '#lib/atmo/store/links.ts';
import { customHost } from '#lib/subdomains/domains.ts';
import { subdomainOfHost } from '#lib/subdomains/host.ts';

/** Only pass metadata from the published page, never the editor's live document. */
export type StoryDetails = {
	theme: ThemeView;
	description?: string;
	photos: string[];
	links: string[];
	avatar?: string;
	grid?: import('#lib/page/miniature.ts').MiniGrid;
	media?: import('#lib/page/miniature-media.ts').MiniMedia;
	rows?: import('#lib/page/miniature-rows.ts').MiniRows;
	split?: import('#lib/page/miniature-split.ts').MiniSplit;
};
export type PublishedWebsite = {
	did: string;
	title?: string;
	image?: string;
	/** Editor: a snapshot taken before replay or after a clean save. */
	story?: StoryDetails;
	/** Public owner button: the already rendered page, including its page-level overrides. */
	view?: AtmoView;
	/** Already public profile picture, not the favicon. */
	avatar?: unknown;
};
const origin = new URL(PUBLIC_DOMAIN || 'https://atmo.page').origin;

export function publicActor(value: string) {
	return (isHandle(value) || isDid(value)) && !value.includes('/') && value !== 'handle.invalid';
}

// The editor supplies its verified publicAddress. On the app host only the
// public site routes are shareable, not /edit/try, previews or return URLs.
export function publicWebsite(href: string) {
	try {
		const url = new URL(href);
		if (url.username || url.password || url.search || url.hash || !safePath(url.pathname))
			return false;
		if (url.origin !== origin) {
			return (
				url.protocol === 'https:' &&
				!url.port &&
				!!(customHost(url.hostname) || subdomainOfHost(url.hostname))
			);
		}
		const [, first, second] = url.pathname.split('/');
		return first === 'p'
			? !!second && publicActor(second)
			: publicActor(first) && url.pathname === `/${first}`;
	} catch {
		return false;
	}
}

export async function publishedHref(did: string, path: string, publication?: string) {
	if (!isDid(did) || !publicActor(did) || safePath(path) !== path) return;
	try {
		const api = new URL('/api/share-address', location.origin);
		if (publication) api.searchParams.set('host', new URL(publication).hostname);
		const response = await fetch(api, {
			referrerPolicy: 'no-referrer',
			headers: { 'x-expected-did': did },
			redirect: 'error',
			signal: AbortSignal.timeout(4000)
		});
		if (response.status === 403) return;
		const address = response.ok && (await response.json());
		if (address && publicWebsite(address)) return new URL(address).origin + path;
	} catch {
		// The app's own public address works even if domain lookup is unavailable.
	}
	// The handle in stored HTML may already belong to a different account.
	return path === '/' ? `${origin}/${did}` : `${origin}/p/${did}${path}`;
}
