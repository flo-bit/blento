import {
	fetchPreviewDocument,
	LinkPreviewError,
	parsePreview,
	tags
} from '../helpers/link-preview.ts';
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

function wordpressPost(url: URL) {
	return url.searchParams.has('p') || url.searchParams.has('page_id');
}

/** A profile name on Substack or Hashnode is not necessarily a publication name. */
function platformFeed(url: URL) {
	if (wordpressPost(url)) return;
	const host = url.hostname.replace(/^www\./, '');
	const path = url.pathname.replace(/\/$/, '');
	const name = /^\/(@?[\w.-]+)$/.exec(path)?.[1];
	if (
		name &&
		!/^(?:search|explore|settings|about|login|feed|rss|tag|tags|following|latest|top|posts|dashboard|read|home|archive|help|privacy|terms|new|notifications|membership|me|p|s|t)$/i.test(
			name
		)
	) {
		if (host === 'medium.com') return `/feed/${name}`;
		if (host === 'dev.to' && /^\w+$/.test(name)) return `/feed/${name}`;
		if (host === 'tumblr.com' && /^[\w-]+$/.test(name)) return `https://${name}.tumblr.com/rss`;
	}
	if (path) return;
	if (/^[^.]+\.(?:substack|medium)\.com$/.test(host)) return '/feed';
	if (/^[^.]+\.wordpress\.com$/.test(host)) return '/feed/';
	if (/^[^.]+\.ghost\.io$/.test(host)) return '/rss/';
	if (/^[^.]+\.tumblr\.com$/.test(host)) return '/rss';
	if (/^[^.]+\.blogspot\.com$/.test(host)) return '/feeds/posts/default';
	if (/^[^.]+\.hashnode\.dev$/.test(host)) return '/rss.xml';
}

function generatorFeed(url: URL, generator: string) {
	const base = url.pathname.replace(/\/?$/, '/');
	if (/^wordpress\b/i.test(generator)) return base + 'feed/';
	if (/^ghost\b/i.test(generator)) return base + 'rss/';
	if (/^blogger\b/i.test(generator)) return '/feeds/posts/default';
	if (/^wix\.com\b/i.test(generator)) return '/blog-feed.xml';
	if (/^hugo\b/i.test(generator)) return base + 'index.xml';
	if (/^jekyll\b/i.test(generator)) return '/feed.xml';
	if (/^\/blog\/?$/i.test(url.pathname)) return base + 'feed/';
}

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
 * One deadline covers the page, the native reference and at most two feed candidates. */
export async function discoverArticle(
	address: string,
	request: AbortSignal
): Promise<ArticleDiscovery> {
	const signal = AbortSignal.any([request, AbortSignal.timeout(8000)]);
	const read = (url: string, accepted = types, feed = false) =>
		fetchPreviewDocument(url, fetch, {
			allowed: (hop) =>
				feed ? !!publicFeedUrl(hop.href) : !!articleUrl(hop.href) && canDiscover(hop),
			types: accepted,
			signal
		});
	async function verify(candidate: string) {
		const result = await read(candidate, types, true);
		if (isFeed(result.text)) return publicFeedUrl(result.url.href);
	}
	let page;
	try {
		page = await read(address);
	} catch (error) {
		// Some platforms block profile previews but serve public XML. Don't recover
		// from a refused URL or redirect by trying a different address.
		if (signal.aborted || (error instanceof LinkPreviewError && error.status === 400)) throw error;
		const original = new URL(address);
		const path = platformFeed(original);
		if (!path) throw error;
		const feed = await verify(new URL(path, original).href);
		if (!feed) throw error;
		return { kind: 'site', url: address, feed };
	}
	const { url, text } = page;
	const link = { url: url.href };
	if (isFeed(text)) {
		const feed = publicFeedUrl(url.href);
		return feed ? { ...link, kind: 'feed', feed } : { ...link, kind: 'link' };
	}
	const platform = platformFeed(url);
	if (!platform && !/<(?:html|head|title|meta|link)\b/i.test(text))
		return { ...link, kind: 'link' };

	// Some builders (notably Wix) put the alternate after hundreds of KB of CSS.
	const markup = text.split(/<\/head\s*>|<body\b/i, 1)[0].replace(/<!--[^]*?(?:-->|$)/g, '');
	const head = markup.slice(0, 65536);
	const preview = parsePreview(head, url);
	const title = preview.title.slice(0, 250);
	const meta = tags(head, 'meta');
	const links = tags(markup, 'link');
	const rel = (name: string) => links.find((l) => l.rel?.toLowerCase() === name)?.href?.trim();
	const document = rel('site.standard.document');
	const publication = rel('site.standard.publication');
	// Substack labels even publication homepages as articles, including custom domains.
	const substack =
		url.pathname === '/' &&
		(url.hostname.endsWith('.substack.com') ||
			links.some((tag) => tag.href === 'https://substackcdn.com'));
	const article =
		!!document ||
		wordpressPost(url) ||
		meta.some((tag) => {
			const name = (tag.property ?? tag.name)?.toLowerCase();
			return (
				name === 'article:published_time' ||
				(!substack && name === 'og:type' && tag.content?.trim().toLowerCase() === 'article')
			);
		}) ||
		/"@type"\s*:\s*"(?:NewsArticle|Article|BlogPosting)"/i.test(head);
	// Pages commonly put the site's alternate on *every* post. Keep an unmarked deep
	// link as the article too, rather than silently switching to the whole publication.
	const author = /^\/(?:blog\/)?author\/[^/]+\/?$/i.test(url.pathname);
	const site =
		websitePath.test(url.pathname) ||
		author ||
		!!platform ||
		!!publication ||
		(/^\/[^/]+\/?$/.test(url.pathname) &&
			meta.some(
				(tag) =>
					(tag.property ?? tag.name)?.toLowerCase() === 'og:type' &&
					tag.content?.trim().toLowerCase() === 'website'
			));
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

	async function findFeed() {
		const sharedHost = /^(?:www\.)?(?:medium\.com|dev\.to|tumblr\.com)$/.test(url.hostname);
		if (sharedHost && !platform) return;
		const candidates = new Set<string>();
		for (const tag of links) {
			if (
				!tag.href ||
				!tag.rel?.toLowerCase().split(/\s+/).includes('alternate') ||
				!/^application\/(?:rss|atom|rdf)\+xml\s*(?:;|$)/i.test(tag.type) ||
				/\bcomments?\b/i.test(tag.title)
			)
				continue;
			const candidate = URL.parse(tag.href, url);
			if (!candidate || /\/comments?\//i.test(candidate.pathname)) continue;
			// WordPress author archives may list the site-wide feed first.
			if (author && !candidate.pathname.startsWith(url.pathname.replace(/\/?$/, '/'))) continue;
			const feed = publicFeedUrl(candidate.href);
			if (!feed) continue;
			const sameHost =
				candidate.hostname.replace(/^www\./, '') === url.hostname.replace(/^www\./, '');
			// beehiiv publications advertise an opaque public XML identifier, not a slug.
			if (!sameHost && !/^https:\/\/rss\.beehiiv\.com\/feeds\/[\w-]+\.xml$/.test(feed)) continue;
			if (sharedHost && candidate.pathname.replace(/\/$/, '') !== platform) continue;
			candidates.add(feed);
			if (candidates.size === 2) break;
		}
		const generator = meta.find((tag) => tag.name?.toLowerCase() === 'generator')?.content ?? '';
		const archive =
			websitePath.test(url.pathname) || (author && /^(?:wordpress|ghost)\b/i.test(generator));
		const fallback = platform ?? (substack ? '/feed' : archive && generatorFeed(url, generator));
		if (fallback && candidates.size < 2) candidates.add(new URL(fallback, url).href);
		for (const candidate of candidates) {
			const feed = await verify(candidate).catch(() => undefined);
			if (feed) return feed;
		}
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
