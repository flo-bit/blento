import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST } from '../../context.ts';
import { VIEWS } from '../views.ts';

function card(
	type: string,
	editing: boolean,
	settings = {},
	loaded?: unknown,
	did = 'did:example:atmo-guest'
) {
	return render(VIEWS[type], {
		props: {
			node: { id: 'media', kind: 'leaf' },
			data: { settings, loaded },
			live: undefined,
			editing
		},
		context: new Map([[PAGE_HOST, { did }]])
	}).body;
}

describe('Media editor examples', () => {
	it.each([
		'image',
		'video',
		'gif',
		'youtubeVideo',
		'grain-gallery',
		'livestreamEmbed',
		'latestLivestream',
		'apple-music-embed',
		'spotify-list-embed',
		'bandcamp-embed',
		'soundcloud-embed',
		'plyr-fm',
		'plyr-fm-collection',
		'recentRockskyPlays',
		'recentTealFMPlays',
		'listenbrainzRecentListens',
		'listenbrainzNowPlaying'
	])('%s is inert and local only while editing an unconfigured card', (type) => {
		const settings = Object.freeze({});
		const example = card(type, true, settings);
		expect(example).toContain('media-example');
		expect(example).toContain('/home/preview/');
		expect(example).not.toMatch(/<(?:iframe|audio|button|video|a)\b|https?:\/\//);
		expect(card(type, false, settings)).not.toMatch(/media-example|\/home\/preview\/|Afterglow/);
	});

	it('keeps owner loading, empty results and invalid sources distinct', () => {
		expect(card('recentTealFMPlays', true, {}, undefined, 'did:example:owner')).toContain(
			'role="status"'
		);
		expect(card('recentRockskyPlays', true, {}, [])).toContain('No recent plays');
		expect(card('listenbrainzNowPlaying', true, { username: 'test' })).toContain(
			'Checking ListenBrainz'
		);
		expect(card('youtubeVideo', true, { youtubeId: 'invalid' })).toContain('Video unavailable');
		expect(card('grain-gallery', true, { galleryUri: 'invalid' })).toContain('Gallery unavailable');
		expect(card('plyr-fm', true, { href: 'https://invalid.example/' })).toContain(
			'Invalid plyr.fm link'
		);
	});

	it('does not replace loaded guest history with samples', () => {
		const html = card('recentTealFMPlays', true, {}, [
			{ uri: 'at://x/fm.teal.alpha.feed.play/1', value: { trackName: 'Real song' } }
		]);
		expect(html).toContain('Real song');
		expect(html).not.toContain('media-example');
	});

	it('shows a service identity instead of disabled playback controls while editing', () => {
		const spotify = { spotifyType: 'album', spotifyId: 'abc' };
		expect(card('spotify-list-embed', true, spotify)).not.toContain('<button');
		expect(card('spotify-list-embed', false, spotify)).toContain('Load player');
	});

	it('keeps populated players behind consent and autoplay off the canvas', () => {
		for (const editing of [true, false]) {
			expect(
				card('livestreamEmbed', editing, { href: 'https://stream.place/embed/user' })
			).not.toContain('<iframe');
			expect(
				card('youtubeVideo', editing, { youtubeId: 'abcdefghijk', showInline: true })
			).not.toContain('<iframe');
			expect(
				card('spotify-list-embed', editing, { spotifyType: 'album', spotifyId: 'abc' })
			).not.toContain('<iframe');
		}
		expect(card('gif', true, { url: 'https://example.org/clip.mp4' })).not.toContain('autoplay');
		expect(card('video', true, { video: { ref: { $link: 'bafy' } } })).not.toContain('autoplay');
		expect(card('gif', false, { url: 'https://example.org/clip.mp4' })).toContain('autoplay');
	});
});
