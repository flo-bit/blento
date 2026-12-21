import { fetchPreviewDocument, parsePreview, tags } from '../helpers/link-preview.ts';
import {
	articleUrl,
	canDiscover,
	documentUri,
	publicArticleUrl,
	publicationUri,
	publicFeedUrl
} from './article-input.ts';

const types = new Set([
	'text/html',
	'application/xhtml+xml',
	'application/rss+xml',
	'application/atom+xml',
	'application/rdf+xml',
	'application/xml',
	'text/xml',
	'text/plain'
]);
const wellKnown = '.well-known/site.standard.publication';
function isFeed(text: string) {
	const root = text
		.slice(0, 4096)
		.replace(/<!--[^]*?-->|<\?[^>]*>/g, '')
		.trimStart();
	return /^<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(root);
}
const websitePath = /^\/(?:@[^/]+|blog|posts|articles|news|writing|journal|index\.html?)?\/?$/i;

export type ArticleDiscovery = {
	kind: 'article' | 'site' | 'feed' | 'link';
	url: string;
	title?: string;
	document?: string;
	description?: string;
	image?: string;
	publication?: string;
	feed?: string;
};

/** No content proxy: only return preview metadata and public references.
 * One deadline covers the original page, redirects and at most two bounded discovery reads. */
export async function discoverArticle(
	address: string,
	request: AbortSignal
): Promise<ArticleDiscovery> {
	const signal = AbortSignal.any([request, AbortSignal.timeout(8000)]);
	const read = (url: string, accepted = types) =>
		fetchPreviewDocument(url, fetch, {
			allowed: (hop) => !!articleUrl(hop.href) && canDiscover(hop),
			types: accepted,
			signal
		});
	const { url, text } = await read(address);
	const link = { url: url.href };
	if (isFeed(text)) {
		const feed = publicFeedUrl(url.href);
		return feed ? { ...link, kind: 'feed', feed } : { ...link, kind: 'link' };
	}
	if (!text || !/<(?:html|head|title|meta|link)\b/i.test(text)) return { ...link, kind: 'link' };

	const head = text
		.slice(0, 65536)
		.split(/<\/head\s*>|<body\b/i, 1)[0]
		.replace(/<!--[^]*?-->/g, '');
	const preview = parsePreview(head, url);
	const title = preview.title.slice(0, 250);
	const meta = tags(head, 'meta');
	const links = tags(head, 'link');
	const rel = (name: string) => links.find((l) => l.rel?.toLowerCase() === name)?.href?.trim();
	const document = rel('site.standard.document');
	const publication = rel('site.standard.publication');
	const article =
		!!document ||
		meta.some((tag) => {
			const name = (tag.property ?? tag.name)?.toLowerCase();
			return (
				name === 'article:published_time' ||
				(name === 'og:type' && tag.content?.trim().toLowerCase() === 'article')
			);
		}) ||
		/"@type"\s*:\s*"(?:NewsArticle|Article|BlogPosting)"/i.test(head);
	// Pages commonly put the site's alternate on *every* post. Keep an unmarked deep
	// link as the article too, rather than silently switching to the whole publication.
	const site =
		websitePath.test(url.pathname) ||
		!!publication ||
		meta.some(
			(tag) =>
				(tag.property ?? tag.name)?.toLowerCase() === 'og:type' &&
				tag.content?.trim().toLowerCase() === 'website'
		);
	const image = preview.images[0] && publicArticleUrl(preview.images[0]);
	const metadata = {
		...link,
		title,
		...(preview.description && { description: preview.description.slice(0, 300) }),
		...(image && image.protocol === 'https:' && { image: image.href })
	};
	if (article || !site) {
		return {
			...metadata,
			kind: 'article',
			...(document && documentUri(document) && { document })
		};
	}

	const alternate = links.find(
		(tag) =>
			tag.rel?.toLowerCase().split(/\s+/).includes('alternate') &&
			/^application\/(?:rss|atom|rdf)\+xml(?:;|$)/i.test(tag.type)
	)?.href;
	async function findFeed() {
		if (!alternate) return;
		const candidate = new URL(alternate, url);
		if (
			!publicFeedUrl(candidate.href) ||
			candidate.hostname.replace(/^www\./, '') !== url.hostname.replace(/^www\./, '')
		)
			return;
		const result = await read(candidate.href);
		if (isFeed(result.text)) return publicFeedUrl(result.url.href);
	}
	async function findPublication() {
		if (publication && publicationUri(publication)) return publication;
		const path = url.pathname.replace(/\/?$/, '/') + wellKnown;
		const result = await read(url.origin + path, new Set([...types, 'application/octet-stream']));
		const uri = result.text.trim();
		if (uri.length < 2048 && publicationUri(uri)) return uri;
	}
	const [feed, uri] = await Promise.all([
		findFeed().catch(() => undefined),
		findPublication().catch(() => undefined)
	]);
	return { ...metadata, kind: feed || uri ? 'site' : 'link', feed, publication: uri };
}
