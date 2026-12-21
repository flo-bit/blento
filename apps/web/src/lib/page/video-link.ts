import { isResourceUri } from '@atcute/lexicons/syntax';

/** Only resource URLs. Never pass through provider query strings, share tokens or embed options. */
export function publicVideoUrl(input: string) {
	const text = input.trim();
	if (!text || /[\s\\<>]/.test(text)) return;
	const address = /^https?:\/\//i.test(text) ? text : `https://${text}`;
	if (!URL.canParse(address)) return;
	const url = new URL(address);
	if (url.username || url.password || url.port) return;
	return url;
}

export function youtubeId(url: URL) {
	const { hostname, pathname, searchParams } = url;
	const site = /^(?:(?:www|m|music)\.)?youtube\.com$/.test(hostname);
	if (site && /^\/watch\/?$/.test(pathname)) {
		const ids = searchParams.getAll('v');
		return ids.length === 1 && /^[\w-]{11}$/.test(ids[0]) ? ids[0] : undefined;
	}
	if (searchParams.has('v')) return;
	if (/^(?:www\.)?youtu\.be$/.test(hostname)) return /^\/([\w-]{11})\/?$/.exec(pathname)?.[1];
	if (site) return /^\/(?:shorts|embed|live|v)\/([\w-]{11})\/?$/.exec(pathname)?.[1];
	if (/^(?:www\.)?youtube-nocookie\.com$/.test(hostname))
		return /^\/embed\/([\w-]{11})\/?$/.exec(pathname)?.[1];
}

/** Unlisted Vimeo links carry a secret in the path or h parameter. Never auto-save it. */
export function unlistedVimeo(url: URL) {
	return (
		/^(?:(?:www|player)\.)?vimeo\.com\.?$/.test(url.hostname) &&
		(url.searchParams.has('h') || /^\/(?:video\/)?\d+\/.+/.test(url.pathname))
	);
}

export function videoSource(input: string) {
	const url = publicVideoUrl(input);
	if (!url) return;
	const id = youtubeId(url);
	if (id)
		return {
			cardType: 'youtubeVideo',
			settings: { href: `https://www.youtube.com/watch?v=${id}`, youtubeId: id }
		} as const;
	const { hostname, pathname } = url;
	if (/^(www\.)?bsky\.app$/.test(hostname)) {
		const post = /^\/profile\/([^/]+)\/post\/([A-Za-z0-9]+)\/?$/.exec(pathname);
		if (!post) return;
		const uri = `at://${post[1]}/app.bsky.feed.post/${post[2]}`;
		if (isResourceUri(uri))
			return {
				cardType: 'blueskyPost',
				settings: { uri, href: `https://bsky.app/profile/${post[1]}/post/${post[2]}` }
			} as const;
	}
	const vimeo =
		hostname === 'player.vimeo.com'
			? /^\/video\/(\d{1,12})\/?$/.exec(pathname)
			: /^(www\.)?vimeo\.com$/.test(hostname) &&
				/^\/(?:channels\/[\w-]+\/)?(\d{1,12})\/?$/.exec(pathname);
	if (vimeo && !url.searchParams.has('h'))
		return {
			cardType: 'link',
			settings: { href: `https://vimeo.com/${vimeo[1]}`, title: 'Watch on Vimeo' }
		} as const;
}
