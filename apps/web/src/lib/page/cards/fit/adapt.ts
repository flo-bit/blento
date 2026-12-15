import { blueskyPostToPostData, hasModerationLabel, type PostEmbed } from '@atmo-dev/kit/social';
import type { FitPost } from './types.ts';

type View = { $type?: string; media?: View; record?: unknown };
const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

/** Whether a post view's own media (also inside a record-with-media) is a gallery. */
function imageKind(embed: View | undefined): FitPost['imageKind'] {
	const media = embed?.media ?? embed;
	const type = String(media?.$type ?? '');
	if (type.startsWith('app.bsky.embed.gallery')) return 'gallery';
	if (type.startsWith('app.bsky.embed.images')) return 'images';
	return undefined;
}

const hasMedia = (embed: PostEmbed) =>
	embed.type === 'images' ||
	embed.type === 'video' ||
	(embed.type === 'external' && !!embed.image) ||
	embed.type === 'quote';

/**
 * An AppView post view (`getPosts`, an author feed item's `post`) as a fitted post. Every safe
 * image is kept, classic and gallery alike, with its alt text. Undefined for anything that is
 * not a post view with an author.
 */
export function toFitPost(value: unknown): FitPost | undefined {
	const view = obj(value);
	const author = obj(view.author);
	if (typeof view.uri !== 'string' || typeof author.did !== 'string') return undefined;
	if (typeof author.handle !== 'string') return undefined;
	let post: FitPost;
	try {
		post = blueskyPostToPostData(view as never);
	} catch {
		return undefined;
	}
	const embed = (view.embed ?? (Array.isArray(view.embeds) ? view.embeds[0] : undefined)) as
		View | undefined;
	post.imageKind = imageKind(embed);
	if (hasModerationLabel(view)) {
		// No viewer preferences here: show the words and leave labeled media to Bluesky.
		post.sensitive = true;
		post.embeds = post.embeds?.filter((entry) => !hasMedia(entry));
		post.imageKind = undefined;
	}
	return post;
}

/** The posts of an author feed (`{ feed: [{ post }] }`), in order, each once. */
export function toFitPosts(feed: readonly unknown[] | undefined): FitPost[] {
	const seen = new Set<string>();
	const posts: FitPost[] = [];
	for (const item of feed ?? []) {
		const post = toFitPost(obj(item).post);
		if (!post || seen.has(post.uri)) continue;
		seen.add(post.uri);
		posts.push(post);
	}
	return posts;
}

/** The time a post or play happened, when its record says so in a way `Date` reads. */
export function postTime(post: Pick<FitPost, 'createdAt'>): Date | undefined {
	const time = Date.parse(post.createdAt ?? '');
	return Number.isNaN(time) ? undefined : new Date(time);
}
