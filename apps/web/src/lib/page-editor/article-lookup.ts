import { isDid, parseCanonicalResourceUri } from '@atcute/lexicons/syntax';
import { BSKY_APPVIEW, resolveSource } from '@blento/sources';
import type { ArticleDiscovery } from './article-discovery.server.ts';
import {
	articleInput,
	articleUrl,
	documentUri,
	publicArticleUrl,
	publicationUri,
	publicFeedUrl
} from './article-input.ts';
import type { Publication } from './publication-labels.ts';
import { cover } from '../page/resolve-feed.ts';
import { publications, withArticles } from './live.ts';

export type ArticleLink = {
	href: string;
	title?: string;
	description?: string;
	image?: string;
	document?: string;
};
export type ArticleResult = {
	link?: ArticleLink;
	site?: boolean;
	publications?: Publication[];
	feed?: string;
	message?: string;
};

async function account(actor: string, signal: AbortSignal) {
	if (isDid(actor)) return actor;
	const profile = await resolveSource(
		{
			$type: 'page.atmo.source#query',
			target: { $type: 'page.atmo.source#endpoint', uri: BSKY_APPVIEW },
			method: 'com.atproto.identity.resolveHandle',
			params: { handle: actor.toLowerCase() }
		},
		{ ownerDid: 'did:example:preview', allowedOrigins: [BSKY_APPVIEW], signal }
	);
	if (profile.status === 'ok') {
		const { did } = (profile.data ?? {}) as { did?: unknown };
		if (typeof did === 'string' && isDid(did)) return did;
	}
}

/** A page can name any record. Require the publication to point back to the same site. */
async function publication(uri: string, signal: AbortSignal, site?: string) {
	if (!publicationUri(uri)) return;
	const record = await resolveSource(
		{ $type: 'page.atmo.content#recordRef', uri },
		{
			ownerDid: parseCanonicalResourceUri(uri).repo,
			signal
		}
	);
	if (record.status !== 'ok' || record.data.uri !== uri) return;
	const { name, url } = (record.data.value ?? {}) as { name?: unknown; url?: unknown };
	if (typeof name !== 'string' || typeof url !== 'string' || !publicArticleUrl(url)) return;
	if (site) {
		const address = (raw: string) => {
			const u = articleUrl(raw);
			return u && u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, '');
		};
		if (address(site) !== address(url)) return;
	}
	return { uri, name, url, record: record.data };
}

// Native article links still need the URL even if their publication isn't suggested.
async function suggested(
	item: NonNullable<Awaited<ReturnType<typeof publication>>>,
	signal: AbortSignal
) {
	const did = parseCanonicalResourceUri(item.uri).repo;
	// Evidence is optional enrichment. Its failure must not discard a verified URL or RSS feed.
	return withArticles(did, [item.record], false, signal).catch(() => undefined);
}

/** HTML may advertise anyone's document. Require a reciprocal address, not just a valid URI. */
async function nativeArticle(uri: string, signal: AbortSignal, address?: string) {
	if (!documentUri(uri)) return;
	const record = await resolveSource(
		{ $type: 'page.atmo.content#recordRef', uri },
		{
			ownerDid: parseCanonicalResourceUri(uri).repo,
			signal
		}
	);
	if (record.status !== 'ok' || record.data.uri !== uri) return;
	const value = record.data.value as Record<string, unknown>;
	if (value?.$type !== 'site.standard.document' || typeof value.site !== 'string') return;
	const site = publicationUri(value.site)
		? (await publication(value.site, signal))?.url
		: value.site;
	if (!site || !publicArticleUrl(site)) return;
	const declared = publicArticleUrl(
		site.replace(/\/$/, '') + (typeof value.path === 'string' ? value.path : '')
	);
	if (!declared || declared.origin !== new URL(site).origin) return;
	if (address) {
		const page = publicArticleUrl(address);
		if (
			!page ||
			declared.origin !== page.origin ||
			declared.pathname.replace(/\/$/, '') !== page.pathname.replace(/\/$/, '')
		)
			return;
		for (const [key, value] of declared.searchParams)
			if (page.searchParams.get(key) !== value) return;
	}
	const image = cover(record.data.repo, value.coverImage);
	return {
		href: declared.href,
		document: uri,
		...(image && { image }),
		...(typeof value.title === 'string' && value.title && { title: value.title.slice(0, 250) }),
		...(typeof value.description === 'string' &&
			value.description && { description: value.description.slice(0, 300) })
	};
}

/** Run only on an explicit submission, paste or handoff. No editor state or writes here. */
export async function lookupArticles(value: string, request: AbortSignal): Promise<ArticleResult> {
	const signal = AbortSignal.any([request, AbortSignal.timeout(15000)]);
	signal.throwIfAborted();
	const input = articleInput(value);
	if (!input || (input.href && !publicArticleUrl(input.href)))
		return { message: 'Enter a public link or an Atmosphere handle.' };
	if (input.document) {
		const link = await nativeArticle(input.document, signal);
		return link ? { link } : { message: 'Article not found.' };
	}
	if (input.publication) {
		const item = await publication(input.publication, signal);
		if (!item) return { message: 'Publication not found.' };
		const list = await suggested(item, signal);
		request.throwIfAborted();
		return {
			...(!list && { message: 'Publications unavailable' }),
			...(list?.length && { publications: list }),
			link: { href: item.url, title: item.name }
		};
	}
	if (input.actor) {
		const did = await account(input.actor, signal);
		signal.throwIfAborted();
		// Only a bare domain is also a website candidate. A failed publication read
		// must not prevent independent RSS discovery or trigger it for explicit handles.
		const website =
			input.href === `https://${input.actor}/` && !input.actor.endsWith('.bsky.social');
		if (did) {
			const items = await publications(did, signal).catch((error) => {
				if (!website) throw error;
				return [];
			});
			signal.throwIfAborted();
			const list = items.filter((p) => publicationUri(p.uri));
			if (list.length) return { publications: list };
		}
		if (!input.href || input.actor.endsWith('.bsky.social'))
			return { message: 'No publications found.' };
		if (!website) return { message: 'No publications found.', link: { href: input.href } };
	}
	const href = input.href;
	if (!href) return { message: 'Enter a public link.' };
	const link = { href };
	const url = new URL(href);
	url.hash = '';
	try {
		const response = await fetch(`/api/article-discovery?url=${encodeURIComponent(url.href)}`, {
			signal,
			redirect: 'error',
			headers: { 'x-atmo-discovery': 'articles' }
		});
		if (!response.ok) return { link, message: 'Couldn’t read this page.' };
		const data: ArticleDiscovery = await response.json();
		signal.throwIfAborted();
		const preview: ArticleLink = { href, ...(data.title && { title: data.title }) };
		if (data.description) preview.description = data.description;
		if (data.image && publicArticleUrl(data.image)?.protocol === 'https:')
			preview.image = data.image;
		if (data.kind === 'article' && data.document) {
			const native = await nativeArticle(data.document, signal, data.url).catch(() => undefined);
			request.throwIfAborted();
			if (native) Object.assign(preview, native, { href });
		}
		const result: ArticleResult = { link: preview, ...(data.kind === 'site' && { site: true }) };
		if (data.kind === 'site' && data.publication) {
			const item = await publication(data.publication, signal, data.url);
			if (item) {
				const list = await suggested(item, signal);
				request.throwIfAborted();
				if (list?.length) return { ...result, publications: list };
				if (!list && !data.feed) result.message = 'Publications unavailable';
			}
		}
		if ((data.kind === 'feed' || data.kind === 'site') && data.feed)
			result.feed = publicFeedUrl(data.feed);
		return result;
	} catch (error) {
		if (request.aborted) throw error;
		return { link, message: 'Couldn’t read this page.' };
	}
}
