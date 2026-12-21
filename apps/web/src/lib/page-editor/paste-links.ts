import { unlistedVimeo } from '../page/video-link.ts';
import { canDiscover } from './article-input.ts';

/** A valid address can still grant access to anyone who sees it. */
export function needsDisclosure(href: string) {
	if (!/^https?:/i.test(href)) return false;
	const url = new URL(href);
	return unlistedVimeo(url) || !canDiscover(url);
}

// Only claim a clipboard consisting entirely of addresses. Never extract links from prose.
export const maxPastedLinks = 12;
export function pastedLinks(text: string): string[] | null {
	const links = text.trim().split(/\s+/);
	for (const link of links) {
		// DID authorities are not web hosts. The editor validates Grain and WebTile URIs.
		if (link.startsWith('at://')) continue;
		if (!/^https?:\/\/[^\\]+$/i.test(link) || !URL.canParse(link)) return null;
		const url = new URL(link);
		if (url.username || url.password) return null;
	}
	return links;
}
