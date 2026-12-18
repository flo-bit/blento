import { isHandle, isRecordKey } from '@atcute/lexicons/syntax';
import type { FitPost } from '#lib/page/cards/fit/types.ts';
import { readFrame } from '#lib/page/image-frame.ts';
import { safeSrc } from '#lib/page/safe.ts';
import type { Photo } from './media.ts';

export function postLink(post: FitPost) {
	const [, repo, key] = /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(post.uri) ?? [];
	if (!repo || !isRecordKey(key) || repo !== post.author.did) return;
	const { handle } = post.author;
	const actor = isHandle(handle) && handle !== 'handle.invalid' ? handle : repo;
	return `https://bsky.app/profile/${encodeURIComponent(actor)}/post/${encodeURIComponent(key)}`;
}

/** Only normalized, moderation-filtered images. A video playlist is not a photo. */
export function postPhotos(posts: FitPost[]) {
	const photos: Photo[] = [];
	for (const post of posts) {
		const href = postLink(post);
		for (const embed of post.embeds ?? []) {
			if (embed.type !== 'images') continue;
			for (const image of embed.images) {
				const src = safeSrc(image.fullsize) || safeSrc(image.src);
				if (!src) continue;
				photos.push({
					id: `${post.uri}/${photos.length}`,
					src,
					href,
					alt: image.alt,
					caption: '',
					frame: readFrame({}),
					invert: undefined,
					ratio: image.width && image.height ? image.width / image.height : 1
				});
			}
		}
	}
	return photos;
}
