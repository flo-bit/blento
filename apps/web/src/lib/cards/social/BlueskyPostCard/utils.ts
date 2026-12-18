const blueskyPostUrlPattern =
	/^https?:\/\/(?:www\.)?bsky\.app\/profile\/([^/]+)\/post\/([A-Za-z0-9]+)\/?$/;

export function parseBlueskyPostUrl(url: string): { handle: string; rkey: string } | undefined {
	const match = url.match(blueskyPostUrlPattern);
	if (!match) return undefined;
	return { handle: match[1], rkey: match[2] };
}
