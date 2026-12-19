import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
import { hasModerationLabel } from '@atmo-dev/kit/social';
import type { ListEntry } from './types.ts';
import { safeSrc } from './safe.ts';

/** What the compact layouts (List rows, Featured, layout thumbnails) show of any entry. */
export type EntrySummary = {
	title: string;
	href?: string;
	internal: boolean;
	image?: string;
	alt: string;
	date?: string;
	byline?: string;
	avatar?: string;
	excerpt?: string;
};

const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value : undefined);
const clip = (text: string, max: number) =>
	text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** The first safe picture of a post view: its photos, a video poster or a link card's image. */
function postImage(embed: Record<string, unknown>): { src?: string; alt: string } {
	const media = obj(embed.media).$type ? obj(embed.media) : embed;
	const images = Array.isArray(media.images) ? media.images : [];
	for (const image of images) {
		const src = safeSrc(obj(image).thumb) ?? safeSrc(obj(image).fullsize);
		if (src) return { src, alt: str(obj(image).alt) ?? '' };
	}
	const poster = safeSrc(media.thumbnail);
	if (poster) return { src: poster, alt: str(media.alt) ?? '' };
	const external = obj(media.external);
	const thumb = safeSrc(external.thumb);
	return thumb ? { src: thumb, alt: '' } : { alt: '' };
}

/** A post's web address, only from its own AT URI and author. */
function postHref(uri: string, did: string, handle: unknown) {
	const match = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([a-z0-9._:~-]+)$/i.exec(uri);
	if (!match || match[1] !== did) return;
	const actor = typeof handle === 'string' && handle !== 'handle.invalid' ? handle : did;
	return `https://bsky.app/profile/${encodeURIComponent(actor)}/post/${encodeURIComponent(match[2])}`;
}

export function summarize(entry: ListEntry): EntrySummary {
	if (entry.kind === 'link') {
		const href = entry.internal ? safeLinkHref(entry.href) : safeHttpUrl(entry.href);
		return {
			title: entry.title,
			href,
			internal: !!entry.internal,
			image: safeSrc(entry.image),
			alt: '',
			date: entry.date,
			excerpt: entry.description
		};
	}
	const post = obj(entry.post);
	const author = obj(post.author);
	const record = obj(post.record);
	const text = str(record.text)?.trim() ?? '';
	// The same gate as the fitted cards (`fit/adapt.ts`): a labeled post keeps its words and
	// leaves its media, and the media's alt text, to Bluesky.
	const { src, alt } = hasModerationLabel(post)
		? { src: undefined, alt: '' }
		: postImage(obj(post.embed));
	const name = str(author.displayName) ?? str(author.handle) ?? 'Bluesky';
	return {
		title: text ? clip(text.split('\n')[0], 140) : alt || name,
		href: postHref(String(post.uri ?? ''), String(author.did ?? ''), author.handle),
		internal: false,
		image: src,
		alt,
		date: str(record.createdAt) ?? str(post.indexedAt),
		byline: name,
		avatar: safeSrc(author.avatar),
		excerpt: text.includes('\n') ? clip(text.slice(text.indexOf('\n') + 1).trim(), 200) : undefined
	};
}

/** A date to show, or nothing when the entry's value does not parse. */
export function entryDate(value: string | undefined) {
	const date = value ? new Date(value) : undefined;
	return date && !isNaN(date.getTime()) ? date : undefined;
}
