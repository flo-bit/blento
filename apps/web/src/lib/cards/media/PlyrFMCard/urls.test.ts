import { describe, expect, it } from 'vitest';
import { toPlyrFMCollectionEmbedUrl, toPlyrFMEmbedUrl, toPlyrFMTrackEmbedUrl } from './index';

const album = 'alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';

describe('plyr.fm source URLs', () => {
	it.each([
		[`album/${album}`, `album/${album}`],
		['playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3note', 'playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3note'],
		['playlist/abc-def-123', 'playlist/abc-def-123'],
		['u/artist.example/album/slug', 'album/artist.example/slug']
	])('accepts public and embedded collections: %s', (path, embed) => {
		const expected = `https://plyr.fm/embed/${embed}`;
		for (const input of [`https://plyr.fm/${path}`, expected, `plyr.fm/${path}/?share=1#album`]) {
			expect(toPlyrFMCollectionEmbedUrl(input)).toBe(expected);
			expect(toPlyrFMEmbedUrl(input)).toBe(expected);
			expect(toPlyrFMTrackEmbedUrl(input)).toBeNull();
		}
	});
	it.each(['595', 'trk_aaaaaaaaaaaaaaaaaaaaaaaa.3note'])('keeps song %s separate', (id) => {
		const expected = `https://plyr.fm/embed/track/${id}`;
		for (const input of [`https://plyr.fm/track/${id}`, expected]) {
			expect(toPlyrFMTrackEmbedUrl(input)).toBe(expected);
			expect(toPlyrFMEmbedUrl(input)).toBe(expected);
			expect(toPlyrFMCollectionEmbedUrl(input)).toBeNull();
		}
	});
	it.each([
		undefined,
		'http://plyr.fm/track/1',
		'https://notplyr.fm/track/1',
		'https://plyr.fm.example/track/1',
		'https://example.org/plyr.fm/track/1',
		'https://example.org?url=https://plyr.fm/track/1',
		'https://user:pass@plyr.fm/track/1',
		'https://plyr.fm:1234/track/1',
		'https://plyr.fm/u/artist.example',
		'https://plyr.fm/track/123extra',
		'https://plyr.fm/album/trk_abc',
		'https://plyr.fm/playlist/abc/extra',
		'https://plyr.fm/embed/album/artist.example/slug/extra'
	])('does not extract an embed from %s', (input) => {
		expect(toPlyrFMEmbedUrl(input)).toBeNull();
	});
});
