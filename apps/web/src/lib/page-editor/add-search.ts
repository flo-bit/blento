// What a line typed or pasted into the Add search field means, apart from a card name.
import { toUri } from '@atmo-dev/kit/page';
import { parsePlyrLink } from '@atmo-dev/kit/plyr-data';
import { isResourceUri } from '@atcute/lexicons/syntax';
import type { EditorState } from './editor.svelte.ts';
import { isSourceElement, sourceForUrl } from './integrations.ts';
import { articleInput, likelyArticleInput, singleArticleInput } from './article-input.ts';
import { buttonAddress } from './button-address.ts';
import { pastedLinks } from './paste-links.ts';

export interface TypedLinks {
	links: string[];
	/** Written without a scheme (example.com), so it may also be a card name (plyr.fm). */
	bare: boolean;
}

const domain = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i;

function address(part: string): string | null {
	if (/^(https?|at):\/\//i.test(part)) return pastedLinks(part) ? part : null;
	if (!domain.test(part) || part.includes('\\')) return null;
	return toUri(part) ?? null;
}

/**
 * The addresses in the field: a list of links (separated by spaces, new lines, or commas
 * before a scheme), addresses without a scheme, or the links inside a sentence.
 */
export function typedLinks(input: string): TypedLinks | null {
	const text = input.trim().replace(/\s*[,;]\s*(?=(?:https?|at):\/\/)/gi, ' ');
	if (!text) return null;
	const parts = text.split(/\s+/);
	const links = parts.map(address);
	if (links.every((link) => link !== null))
		return { links: links as string[], bare: parts.some((part) => !part.includes('://')) };
	// A sentence around links (“my site: https://example.com.”). Only full addresses count.
	const found = (text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? [])
		.map((link) => link.replace(/[.,;:!?)\]}]+$/, ''))
		.filter((link) => pastedLinks(link));
	return found.length ? { links: found, bare: false } : null;
}

/** A deliberate account query, rather than a card name or a web address. */
export function accountInput(input: string) {
	return (input.startsWith('did:') || input.startsWith('@')) && !!articleInput(input)?.actor;
}

/** A single address can identify a card, open a picker, or both. Nothing here resolves a
 * handle, downloads a preview or opens the site. Keep the original URL for the Link option. */
export function linkChoices(ed: EditorState, href: string, musicOnly = false) {
	if (musicOnly) {
		// Unsupported music links should become plain links, not social profiles or blog lookups.
		const found = ed.detect(href);
		const type = found?.element.type.cardType;
		let direct = found?.element.group === 'Music' || type === 'youtubeVideo' ? found : undefined;
		// These two Kit matchers can also match a URL embedded in another site's path or query.
		if (type === 'spotify-list-embed' && !/^https?:\/\/open\.spotify\.com\//i.test(href))
			direct = undefined;
		if (type === 'apple-music-embed' && !/^https?:\/\/(?:embed\.)?music\.apple\.com\//i.test(href))
			direct = undefined;
		return { direct, bluesky: false, articles: false, preferArticles: false };
	}
	const source = sourceForUrl(href);
	// Share links often carry tracking parameters that aren't part of the post's identity.
	const path = href.split(/[?#]/)[0];
	const post = source === 'bluesky' && path.includes('/post/');
	const found = ed.detect(post ? path : href);
	const type = found?.element.type.cardType;
	let direct;
	if (found && (type === 'event' || type === 'blueskyPost')) {
		if (isResourceUri(found.settings.uri))
			direct = { ...found, settings: { ...found.settings, href } };
	} else if (found && (!isSourceElement(found.element) || type === 'grain-gallery')) {
		direct = found;
	}
	// A social post is not a blog post, even when both URLs contain /post/.
	const input = post ? undefined : singleArticleInput(href);
	const profile = source === 'bluesky' && !!input?.actor;
	const discoverable = !!input;
	const article =
		discoverable && (source === 'rss' || type === 'rssFeed' || likelyArticleInput(href));
	return {
		direct,
		// Profiles can supply posts or publications. A post in an image-only destination
		// opens the existing photo picker instead of offering a post that cannot go there.
		bluesky: profile || (post && type !== 'blueskyPost'),
		articles: article || (discoverable && (profile || type === 'link')),
		preferArticles: article
	};
}

/** Only collections the native player can read support the track list. Legacy links keep Auto. */
export function albumChoice(direct: ReturnType<typeof linkChoices>['direct']) {
	if (direct?.element.type.cardType !== 'plyr-fm-collection') return;
	const { href } = direct.settings;
	if (typeof href !== 'string' || !parsePlyrLink(href)?.uri) return;
	return { element: direct.element, settings: { ...direct.settings, look: 'album' } };
}

/** A lone email address or international phone number: a button, never a web link. */
export function contactAddress(input: string): { href: string; kind: 'Email' | 'Phone' } | null {
	const value = input.trim();
	if (!value || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
	const href = buttonAddress(value);
	if (href?.startsWith('mailto:')) return { href, kind: 'Email' };
	if (href?.startsWith('tel:')) return { href, kind: 'Phone' };
	return null;
}

/** “Link, Link, YouTube” as “2 × Link, YouTube”, in first-seen order. */
export function countNames(names: string[]): string {
	const counts = new Map<string, number>();
	for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
	return [...counts].map(([name, count]) => (count > 1 ? `${count} × ${name}` : name)).join(', ');
}
