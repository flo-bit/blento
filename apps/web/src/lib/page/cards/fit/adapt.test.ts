import { expect, it } from 'vitest';
import { toFitPost } from './adapt.ts';
import { playingNow } from '../music/tracks.ts';
import { readLook } from '../../look.ts';
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const post = {
	uri: `at://${did}/app.bsky.feed.post/a`,
	author: { did, handle: 'artist.example' },
	record: { text: 'Album', createdAt: '2026-12-01T10:00:00Z' }
};
const images = Array.from({ length: 13 }, (_, i) => ({
	$type: 'app.bsky.embed.gallery#viewImage',
	alt: `Frame ${i}`,
	thumbnail: `https://cdn.bsky.app/${i}`,
	fullsize: `https://cdn.bsky.app/full/${i}`
}));
it('keeps gallery identity, order and all images in nested media', () => {
	const media = { $type: 'app.bsky.embed.gallery#view', items: images };
	for (const embed of [media, { $type: 'app.bsky.embed.recordWithMedia#view', media }]) {
		const result = toFitPost({ ...post, embed });
		expect(result?.imageKind).toBe('gallery');
		const photos = result?.embeds?.find((e) => e.type === 'images');
		expect(photos?.images.map((image) => image.alt)).toEqual(images.map((image) => image.alt));
	}
	const classic = toFitPost({
		...post,
		embed: {
			$type: 'app.bsky.embed.images#view',
			images: images.slice(0, 4).map((image) => ({ ...image, thumb: image.thumbnail }))
		}
	});
	expect(classic?.imageKind).toBe('images');
});
it('infers a recent play only within the half-open five minute window', () => {
	const track = { key: 'a', name: 'A', artist: 'Band', playedAt: 100 };
	expect(playingNow(track, 99).live).toBe(false);
	expect(playingNow(track, 100)).toEqual({ live: true, expiresIn: 300000 });
	expect(playingNow(track, 300099).expiresIn).toBe(1);
	expect(playingNow(track, 300100).live).toBe(false);
});
it('does not apply unknown or unrelated looks', () => {
	expect(readLook('event', { look: 'stack' })).toBe('auto');
	expect(readLook('event', { look: 'poster' })).toBe('poster');
	expect(readLook('constructor', { look: 'poster' })).toBe('auto');
});
