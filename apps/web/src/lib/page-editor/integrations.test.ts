import { describe, it, expect } from 'vitest';
import { FakeRepo, newCardNode } from '@atmo-dev/kit/page-editor/core';
import { validateRecord } from '@atmo-dev/kit/page';
import { openEditor, kindOf } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { newGuest } from './guest.ts';
import { newFeed, readFeed, type Feed } from '../page/feed.ts';
import { elementOf } from './registry.ts';
import { grainAddress } from '../page/cards/grain/grain.ts';
import {
	integrationEntries,
	connectGallery,
	isConnected,
	sourceForUrl,
	type IntegrationTarget
} from './integrations.ts';
const actor = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const media: Feed = {
	sources: [{ kind: 'posts', authorDid: actor, mediaOnly: true, count: 6 }],
	count: 6,
	presentation: 'gallery'
};
function editor() {
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('blank');
	return ed;
}
function gallery() {
	const ed = editor();
	ed.addSection('links', 'gallery');
	return ed;
}
describe('app choices', () => {
	it('keeps owner Latest available without offering another account in Now', () => {
		const now: IntegrationTarget = {
			kind: 'tile',
			feeds: false,
			accepts: (entry) => entry.type.cardType === 'latestPost'
		};
		expect(integrationEntries(now).map((app) => app.id)).toEqual(['bluesky']);
		for (const initial of [
			'@river.example',
			actor,
			'https://bsky.app/profile/river.example',
			'https://bsky.app/profile/river.example/post/abc'
		]) {
			expect(integrationEntries(now, initial)).toEqual([]);
			expect(
				integrationEntries({ ...now, feeds: true }, initial).some((app) => app.id === 'bluesky')
			).toBe(true);
		}
	});
	it('limits choices to the destination and matches native links', () => {
		const entries = (kind: IntegrationTarget['kind'], feeds: boolean, ...types: string[]) =>
			integrationEntries({
				kind,
				feeds,
				accepts: (entry) => types.includes(entry.type.cardType)
			}).map((a) => a.id);
		expect(entries('gallery', false, 'image')).toEqual(['bluesky', 'grain']);
		expect(entries('images', false, 'image')).toEqual(['bluesky']);
		expect(entries('tile', false, 'blueskyPost')).toEqual(['bluesky']);
		expect(entries('tile', false)).toEqual([]);
		expect(entries('tile', false, 'latestPost')).toEqual(['bluesky']);
		expect(entries('tile', true)).not.toContain('events');
		expect(
			integrationEntries({ kind: 'tile', feeds: true, hasOwner: true, accepts: () => false }).map(
				(a) => a.id
			)
		).toContain('events');
		expect(entries('tile', true, 'event', 'grain-gallery')).toEqual([
			'bluesky',
			'articles',
			'events',
			'grain',
			'rss'
		]);
		expect(sourceForUrl('https://bsky.app/profile/a.example/post/abc')).toBe('bluesky');
		expect(sourceForUrl('https://bsky.app.other.example/profile/a.example')).toBeUndefined();
		expect(sourceForUrl('https://atmo.rsvp/p/' + actor + '/e/event')).toBe('events');
		expect(sourceForUrl('https://example.com/feed.xml')).toBe('rss');
	});
	it('turns an empty gallery into the same native media source as standalone, in one undo step', () => {
		const ed = gallery();
		const original = ed.section!;
		expect(
			connectGallery(ed, original, { kind: 'feed', feed: { ...media, presentation: 'carousel' } })
		).toBe(true);
		expect(kindOf(ed.section!)).toBe('list');
		expect(isConnected(ed.section!)).toBe(true);
		expect(readFeed(ed.section!)).toEqual(media);
		expect(validateRecord(ed.page.value)).toEqual([]);
		expect(ed.editFeed(ed.section!, { ...media, presentation: 'grid' })).toBeUndefined();
		expect(readFeed(ed.section!)?.sources).toEqual(media.sources);
		ed.undo();
		expect(readFeed(ed.section!)).toEqual(media);
		ed.undo();
		expect(ed.section).toEqual(original);
		ed.redo();
		expect(isConnected(ed.section!)).toBe(true);
	});
	it('never replaces manual content, a changed target or an existing Grain gallery', () => {
		const ed = gallery();
		const original = ed.section!;
		const galleryUri = `at://${actor}/social.grain.gallery/album`;
		const grain = {
			kind: 'card' as const,
			element: elementOf('grain-gallery')!,
			settings: grainAddress(galleryUri)!
		};
		expect(connectGallery(ed, original, { kind: 'feed', feed: newFeed('posts') })).toBe(false);
		expect(connectGallery(ed, original, grain)).toBe(true);
		expect(isConnected(ed.section!)).toBe(true);
		expect(connectGallery(ed, ed.section!, { kind: 'feed', feed: media })).toBe(false);
		expect(validateRecord(ed.page.value)).toEqual([]);
		ed.undo();
		const made = newCardNode(
			elementOf('image')!.type,
			{ image: 'https://example.com/pic.jpg', alt: 'Clouds' },
			{ id: 'photo', did: ed.did, page: ed.open }
		);
		if ('error' in made) throw Error(made.error);
		ed.replaceBlock({ ...ed.section!, children: [made.node] }, made.tasks);
		const before = ed.doc;
		expect(connectGallery(ed, original, grain)).toBe(false);
		expect(connectGallery(ed, ed.section!, grain)).toBe(false);
		expect(connectGallery(ed, ed.section!, { kind: 'feed', feed: media })).toBe(false);
		expect(ed.doc).toBe(before);
		expect(ed.doc.tasks).toHaveLength(1);
	});
});
