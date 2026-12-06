import type { AppBskyFeedDefs } from '@atcute/bluesky';

/** The few fields of a Bluesky post that the homepage shows: small enough to ship in the HTML. */
export type HomePost = {
	href: string;
	name: string;
	handle: string;
	avatar?: string;
	text: string;
	createdAt?: string;
	image?: string;
	imageAlt?: string;
	likes: number;
};

export type HomeProfile = { did: string; handle: string; displayName?: string; avatar?: string };

type Embed = {
	images?: { thumb?: string; alt?: string }[];
	thumbnail?: string;
	external?: { thumb?: string; title?: string };
	media?: Embed;
};

export function toHomePost(post: AppBskyFeedDefs.PostView | undefined): HomePost | undefined {
	if (!post) return;
	const record = post.record as { text?: string; createdAt?: string };
	const outer = post.embed as Embed | undefined;
	const embed = outer?.media ?? outer;
	const image = embed?.images?.[0];
	return {
		href: `https://bsky.app/profile/${post.author.handle}/post/${post.uri.split('/').pop()}`,
		name: post.author.displayName || post.author.handle,
		handle: post.author.handle,
		avatar: smallAvatar(post.author.avatar),
		text: record.text ?? '',
		createdAt: record.createdAt,
		image: image?.thumb ?? embed?.thumbnail ?? embed?.external?.thumb,
		imageAlt: image?.alt ?? embed?.external?.title ?? '',
		likes: post.likeCount ?? 0
	};
}

const get = async (
	api: string,
	method: string,
	params: Record<string, string>,
	signal?: AbortSignal
) => {
	const response = await fetch(`${api}/xrpc/${method}?${new URLSearchParams(params)}`, { signal });
	if (!response.ok) throw new Error(`${method}: ${response.status}`);
	return response.json();
};

/** The newest unlabelled post on someone's profile: reposts too, as on the real card, unless `ownOnly`. */
export async function loadLatestPost(
	actor: string,
	api: string,
	signal?: AbortSignal,
	ownOnly = false
) {
	const feed = await get(
		api,
		'app.bsky.feed.getAuthorFeed',
		{ actor, filter: 'posts_no_replies', limit: '5' },
		signal
	);
	const entry = (feed?.feed as AppBskyFeedDefs.FeedViewPost[] | undefined)?.find(
		({ post, reason }) =>
			!post.labels?.length && !post.author.labels?.length && !(ownOnly && reason)
	);
	return toHomePost(entry?.post);
}

/** Bluesky's CDN serves every picture in a small size too: enough for an avatar. */
export const smallAvatar = (url: string | undefined) =>
	url?.replace(/\/img\/(avatar|feed_thumbnail|feed_fullsize)\//, '/img/avatar_thumbnail/');

/** A person's public profile and newest post, straight from the public Bluesky API. */
export async function loadVisitor(
	actor: string,
	api: string,
	signal?: AbortSignal
): Promise<{ profile: HomeProfile; post?: HomePost }> {
	const [profile, post] = await Promise.all([
		get(api, 'app.bsky.actor.getProfile', { actor }, signal),
		loadLatestPost(actor, api, signal, true).catch(() => undefined)
	]);
	return {
		profile: {
			did: profile.did,
			handle: profile.handle,
			displayName: profile.displayName,
			avatar: profile.avatar
		},
		post
	};
}
