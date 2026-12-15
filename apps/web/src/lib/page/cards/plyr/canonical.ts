// The pinned Kit core recognizes numeric tracks and legacy collections only. Match
// its upcoming short ids here for both the URL picker and the stored embed reader.
export function canonicalPlyr(input: unknown) {
	if (typeof input !== 'string' || !URL.canParse(input)) return;
	const url = new URL(input);
	if (url.origin !== 'https://plyr.fm' || url.username || url.password) return;
	const match = /^\/(?:embed\/)?(track|album|playlist)\/((?:trk|alb|pls)_[\w.~-]{1,1020})\/?$/.exec(
		url.pathname
	);
	if (!match) return;
	const [, kind, id] = match;
	if (!id.startsWith(kind === 'track' ? 'trk_' : kind === 'album' ? 'alb_' : 'pls_')) return;
	return {
		cardType: kind === 'track' ? 'plyr-fm' : 'plyr-fm-collection',
		href: `https://plyr.fm/embed/${kind}/${id}`
	} as const;
}
