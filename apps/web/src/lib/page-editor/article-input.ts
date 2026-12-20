import {
	isCanonicalResourceUri,
	isDid,
	isHandle,
	parseCanonicalResourceUri
} from '@atcute/lexicons/syntax';
import { parseSafeUrl } from '../helpers/ssrf.ts';

// Like the public source reader, require a named host and the default port. Check every
// redirect and discovered alternate too, not just the address entered in the picker.
const local =
	/(?:^|\.)(?:localhost|local|internal|home\.arpa|lan|test|invalid|onion|nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me|vcap\.me|traefik\.me|local\.gd|lacolhost\.com)$/i;
const embeddedIp = /(?:^|[.-])\d{1,3}([.-])\d{1,3}\1\d{1,3}\1\d{1,3}(?:$|[.-])/;

export function articleUrl(raw: string): URL | undefined {
	if (raw.length > 2048 || !/^https?:\/\/[^/]/i.test(raw) || /[\s\\]/.test(raw)) return;
	try {
		const url = parseSafeUrl(raw);
		if (
			url.username ||
			url.password ||
			url.port ||
			url.href.length > 2048 ||
			!isHandle(url.hostname) ||
			local.test(url.hostname) ||
			embeddedIp.test(url.hostname)
		)
			return;
		return url;
	} catch {
		return;
	}
}

/** Keep signed or credential-bearing URLs in the field. They can still be added as links. */
export function canDiscover(url: URL) {
	return !Array.from(url.searchParams.keys()).some((key) =>
		/(?:token|secret|signature|password|auth|key|^sig$)/i.test(key)
	);
}

/** Never give the third-party feed reader arbitrary query strings (including private feed tokens). */
export function publicFeedUrl(raw: string) {
	const url = articleUrl(raw);
	if (!url || (url.search && !/^\?feed=(?:rss2?|atom|rdf)$/i.test(url.search))) return;
	url.hash = '';
	return url.href;
}

export function publicationUri(value: string) {
	return (
		isCanonicalResourceUri(value) &&
		parseCanonicalResourceUri(value).collection === 'site.standard.publication'
	);
}

export function articleInput(raw: string) {
	const input = raw.trim();
	if (!input || input.length > 2048) return;
	if (publicationUri(input)) return { publication: input };
	if (isDid(input)) return { actor: input };
	const handle = input.replace(/^@/, '').toLowerCase();
	if (
		isHandle(handle) &&
		articleUrl(`https://${handle}`) &&
		(input.startsWith('@') || !blogHost.test(handle))
	) {
		return { actor: handle, href: input.startsWith('@') ? undefined : `https://${handle}/` };
	}
	const url = articleUrl(/^https?:\/\//i.test(input) ? input : `https://${input}`);
	if (!url) return;
	const profile = url.hostname === 'bsky.app' && /^\/profile\/([^/]+)\/?$/.exec(url.pathname)?.[1];
	if (profile && (isDid(profile) || (isHandle(profile) && articleUrl(`https://${profile}`))))
		return { actor: profile, href: url.href };
	return { href: url.href };
}

const blogHost =
	/(?:^|\.)(?:leaflet\.pub|pckt\.blog|substack\.com|medium\.com|wordpress\.com|ghost\.io)$/;

/** Local hint only, for the main picker. Pass the original text to ArticleChoices.initialInput
 * on selection. A negative hint does not rule out discovery on a custom domain. */
export function likelyArticleInput(input: string): boolean {
	const parsed = articleInput(input);
	if (parsed?.publication) return true;
	if (!parsed?.href) return false;
	const url = new URL(parsed.href);
	return (
		blogHost.test(url.hostname) ||
		url.hostname.startsWith('blog.') ||
		/\/(?:blog|articles?|posts?|news|rss|feed|atom)(?:[/.]|$)|\.(?:xml|rss|atom)\/?$/i.test(
			url.pathname
		) ||
		url.searchParams.has('feed')
	);
}
