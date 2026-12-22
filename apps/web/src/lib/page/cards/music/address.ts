export const musicPlayers: readonly string[] = [
	'spotify-list-embed',
	'apple-music-embed',
	'soundcloud-embed',
	'bandcamp-embed',
	'plyr-fm',
	'plyr-fm-collection'
];

// The Kit writers and our gated players take a resource type and ID, but the
// pinned Kit URL readers only understand playlists and albums.
export function musicResource(url: URL) {
	const { hostname, pathname, href } = url;
	if (url.username || url.password || url.port || !/^https?:$/.test(url.protocol)) return;
	if (hostname === 'open.spotify.com') {
		const match =
			/^\/(?:intl-[a-z]{2}\/)?(?:embed\/)?(track|album|playlist)\/([a-zA-Z0-9]+)\/?$/.exec(
				pathname
			);
		if (match)
			return {
				cardType: 'spotify-list-embed',
				provider: 'spotify',
				settings: { spotifyType: match[1], spotifyId: match[2], href }
			} as const;
	}
	if (/^(embed\.)?music\.apple\.com$/.test(hostname)) {
		const match = /^\/([a-z]{2})\/(song|album|playlist)\/([^/]+\/)?([a-zA-Z0-9.-]+)\/?$/.exec(
			pathname
		);
		if (!match) return;
		const [, storefront, kind, slug, id] = match;
		if (kind === 'playlist') {
			// Without a slug, don't mistake a partially typed playlist name for its ID.
			if (!slug && !/^(?:pl?\.[a-zA-Z0-9.-]+|\d+)$/.test(id)) return;
		} else if (!/^\d+$/.test(id)) return;
		// Sharing one song from an album puts the song ID in ?i=.
		const song = kind === 'album' ? url.searchParams.get('i') : null;
		if (song !== null && !/^\d+$/.test(song)) return;
		return {
			cardType: 'apple-music-embed',
			provider: 'appleMusic',
			settings: {
				appleMusicStorefront: storefront,
				appleMusicType: song ? 'song' : kind,
				appleMusicId: song || id,
				href
			}
		} as const;
	}
}

/** Read the new single-song nodes without reinterpreting existing album cards. */
export function storedSong(content: Record<string, unknown>) {
	if (
		content.$type !== 'page.atmo.content#embed' ||
		(content.provider !== 'spotify' && content.provider !== 'appleMusic')
	)
		return;
	if (typeof content.uri !== 'string' || !URL.canParse(content.uri)) return;
	const url = new URL(content.uri);
	if (!/^\/(track|[a-z]{2}\/song)\//.test(url.pathname)) return;
	const resource = musicResource(url);
	if (resource?.provider === content.provider) return resource;
}
