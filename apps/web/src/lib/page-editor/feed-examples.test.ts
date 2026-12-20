import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import { PAGE_HOST } from '../page/context.ts';
import { VIEWS } from '../page/cards/views.ts';
import FeedRow from './canvas/FeedRow.svelte';
import { newFeed } from '../page/feed.ts';
import { newGuest } from './guest.ts';
import { leafOf } from './bridge.ts';
import { nodeFor } from '../page/cards/live.svelte.ts';

function draw(kind: string, editing: boolean, settings = {}, loaded?: unknown) {
	return render(VIEWS[kind], {
		props: {
			node: { id: 'n', kind: 'leaf' },
			data: { settings, loaded },
			editing,
			live: undefined
		} as never,
		context: new Map([[PAGE_HOST, { did: 'did:example:atmo-guest', blobUrl: () => undefined }]])
	}).body;
}

describe('empty feeds in the guest canvas', () => {
	it.each([
		'blueskyPost',
		'blueskyMedia',
		'pinnedPost',
		'latestPost',
		'blueskyFeed',
		'rssFeed',
		'event',
		'publicationList',
		'upcomingEvents'
	])('%s keeps its illustration out of Preview and published HTML', (kind) => {
		const html = draw(kind, true);
		expect(html).toContain('data-feed-example');
		expect(html).not.toMatch(/<(a|button|video)\b/);
		expect(draw(kind, false)).not.toContain('data-feed-example');
	});
	it('does not disguise invalid, loading, missing or populated sources as setup', () => {
		expect(draw('rssFeed', true, { href: 'broken' })).toContain('Invalid');
		expect(
			draw('blueskyPost', true, { uri: 'at://did:plc:abc/app.bsky.feed.post/a' })
		).not.toContain('data-feed-example');
		expect(draw('pinnedPost', true, { did: 'did:plc:abc' }, { state: 'missing' })).toContain(
			'Pinned post unavailable'
		);
		expect(
			draw('blueskyMedia', true, {
				image: { fullsize: 'https://example.org/a.jpg', alt: 'Saved photo' }
			})
		).toContain('Saved photo');
	});
	it('keeps video playback and its outgoing link out of the editing canvas', () => {
		const media = {
			video: {
				playlist: 'https://example.org/a.m3u8',
				thumbnail: 'https://example.org/a.jpg',
				alt: 'Clip'
			},
			href: 'https://example.org/post'
		};
		const canvas = draw('blueskyMedia', true, media);
		expect(canvas).toContain(media.video.thumbnail);
		expect(canvas).not.toMatch(/<(a|video)\b/);
		const preview = draw('blueskyMedia', false, media);
		expect(preview).toContain('<video');
		expect(preview).toContain(media.href);
	});
	it('keeps explicit legacy sources attached to guest cards', () => {
		const doc = newGuest();
		for (const [kind, settings] of [
			['rssFeed', { href: 'https://example.org/feed.xml' }],
			['blueskyFeed', { handle: 'artist.example' }]
		] as const) {
			const node = nodeFor(kind, settings, doc.did);
			const leaf = leafOf(node, doc, undefined, undefined, true);
			expect(leaf?.body.kind).toBe('card');
			expect(leaf?.item.cardData).toMatchObject(settings);
		}
	});
	it.each(['list', 'featured'] as const)(
		'keeps %s setup actionable without fake entries',
		(presentation) => {
			const row = (message: string) =>
				render(FeedRow, {
					props: {
						feed: { ...newFeed('blog'), presentation },
						message,
						guest: true,
						edit: () => {}
					}
				}).body;
			const html = row('Your content appears after sign-in.');
			expect(html).toContain('Choose account');
			expect(html).toContain('data-feed-example');
			expect(html.match(/<button/g)).toHaveLength(1);
			for (const status of ['Preview unavailable.', 'Loading preview…'])
				expect(row(status)).not.toContain('data-feed-example');
		}
	);
});
