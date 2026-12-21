import { describe, expect, it } from 'vitest';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { validateRecord } from '@atmo-dev/kit/page';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { newGuest } from './guest.ts';
import {
	elements,
	FAMILIES,
	familyMembers,
	GROUPS,
	matches,
	tileName,
	type Element
} from './registry.ts';
import { alsoReads, contentNames, families, groupTiles, pickerTiles } from './add-tiles.ts';
import { albumChoice, linkChoices } from './add-search.ts';
import { integrationEntries, isSourceElement, appOf, eventFeed } from './integrations.ts';
import { placement, integrationTarget } from './placement.ts';
import { platformAddress, platformQuery } from './social.ts';
import { isSocialGroup, SOCIAL_PRESET } from '../page/social.ts';
import { TILE_LOGOS } from './tile-logos.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function editor() {
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('blank');
	return ed;
}
function guest() {
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('blank');
	return ed;
}

/** Card tiles and integrations before arranging them into shortcuts and More apps. */
function contentTiles(fitting: Element[], apps: { id: string; name: string; group: string }[]) {
	const cards = [...families(fitting.filter((e) => !isSourceElement(e)))].map(([key, members]) => ({
		key,
		name: members.length > 1 ? (FAMILIES[key] ?? tileName(members[0])) : tileName(members[0], true),
		group: members[0].group
	}));
	const appTiles = apps.map((app) => ({
		key: `app-${app.id}`,
		name: app.name,
		group: app.group as Element['group']
	}));
	return [...cards, ...appTiles];
}
function contentTab(fitting: Element[], apps: { id: string; name: string; group: string }[]) {
	return groupTiles(contentTiles(fitting, apps)).map((g) => [g.name, g.entries.map((e) => e.name)]);
}

describe('Content picker tiles', () => {
	it('keeps content types up front and all services available without guessing what an owner uses', () => {
		const ed = guest();
		ed.beginAdd('global');
		const tiles = contentTiles(
			ed.fitting,
			integrationEntries(integrationTarget(ed, ed.insertion)).filter((app) => app.id !== 'rss')
		);
		const menu = (ids: string[]) =>
			pickerTiles(
				tiles,
				ids,
				{ key: 'music', name: 'Music', group: 'Music' },
				{ key: 'more', name: 'More apps', group: 'Basics' }
			);
		const { basic, personal, songs, tools, other } = menu([]);
		expect(basic.map((tile) => contentNames[tile.key] ?? tile.name)).toEqual([
			'Link',
			'Text',
			'Image',
			'Button',
			'Heading',
			'Social icons',
			'Video',
			'Music',
			'Posts',
			'Articles',
			'Events',
			'Photo gallery'
		]);
		expect(tools.map((tile) => tile.name)).toEqual([
			'More apps',
			'Map',
			'Drawing',
			'Clock',
			'Countdown',
			'Contact card',
			'Guestbook',
			'GIF',
			'Fluid text'
		]);
		expect(personal).toEqual([]);
		expect(songs.map((t) => t.name)).toContain('Spotify');
		const accessible = [...basic, ...tools, ...other.flatMap((g) => g.entries)];
		for (const tile of tiles) expect(accessible).toContain(tile);
		const confirmed = menu(['app-grain', 'recentTealFMPlays', 'not-an-app', 'app-grain']);
		expect(confirmed.personal.map((t) => t.key)).toEqual(['app-grain', 'recentTealFMPlays']);
		expect(confirmed.basic.some((t) => t.key === 'app-grain')).toBe(false);
		expect(menu(['not-an-app']).personal).toEqual([]);
		const only = pickerTiles(
			tiles.filter((t) => t.key === 'image'),
			['app-grain'],
			tiles[0],
			tiles[1]
		);
		expect(only.basic.map((t) => t.name)).toEqual(['Image']);
		expect(only.personal).toEqual([]);
		expect(only.other).toEqual([]);
	});
	it('orders the full registry by service and category', () => {
		const target = {
			kind: 'standalone' as const,
			feeds: true,
			hasOwner: true,
			accepts: () => true
		};
		const all = elements;
		expect(contentTab(all, integrationEntries(target))).toEqual([
			['Basics', ['Link', 'Text', 'Image', 'Button', 'Heading', 'Social icons']],
			['Photos & video', ['Video', 'GIF', 'Grain', 'Livestream']],
			[
				'Music',
				[
					'Spotify',
					'Apple Music',
					'SoundCloud',
					'Bandcamp',
					'plyr.fm',
					'ListenBrainz',
					'teal.fm',
					'Rocksky'
				]
			],
			['Social', ['Bluesky', 'Friends', 'Guestbook', 'Events']],
			['Writing & reading', ['Articles', 'RSS', 'Semble', 'Margin', 'Popfeed']],
			['Developer', ['GitHub', 'npmx', 'My Atmosphere']],
			['Widgets', ['Clock', 'Countdown', 'Map', 'Contact card', 'WebTile']],
			['Creative', ['Drawing', 'Fluid text', 'Status', 'Atmochi', 'RPG character']]
		]);
		expect(GROUPS[0]).toBe('Basics');
	});
	it('keeps every former entry reachable as a tile, a variant or inside an app', () => {
		const target = {
			kind: 'standalone' as const,
			feeds: true,
			hasOwner: true,
			accepts: () => true
		};
		const apps = integrationEntries(target).map((a) => a.id);
		for (const entry of elements) {
			if (isSourceElement(entry)) expect(apps, entry.name).toContain(appOf(entry));
			else expect(familyMembers(entry.family ?? entry.type.type), entry.name).toContain(entry);
		}
	});
	it('groups variants and names each one', () => {
		const names = (family: string) => familyMembers(family).map((e) => e.variant);
		expect(names('plyr')).toEqual(['Song', 'Playlist']);
		expect(names('listenbrainz')).toEqual(['Now playing', 'Recent listens']);
		expect(names('github')).toEqual(['Profile', 'Repository contributors']);
		expect(names('status')).toEqual(['Statusphere', 'Bufo']);
		expect(names('social')).toEqual(['One large icon', 'Row of icons']);
		for (const family of Object.keys(FAMILIES)) expect(familyMembers(family).length).toBe(2);
	});
	it('only offers what fits the destination, without dead-end tiles', () => {
		const ed = editor();
		const links = ed.addSection('links')!;
		ed.beginAdd('local', ed.find(links)!.node);
		const tab = contentTab(ed.fitting, integrationEntries(integrationTarget(ed, ed.insertion)));
		const flat = tab.flatMap(([, names]) => names as string[]);
		expect(flat).toEqual(expect.arrayContaining(['Link', 'Social icons', 'Clock', 'WebTile']));
		expect(flat).not.toContain('plyr.fm');
		expect(flat).not.toContain('GitHub');
		// A family with one fitting variant is a plain tile for it, not a menu of one.
		const social = families(ed.fitting).get('social');
		expect(social?.map((e) => e.type.type)).toEqual(['social-icons']);
		expect(tileName(social![0], true)).toBe('Social icons');
	});
	it('uses brand marks for app tiles', () => {
		for (const key of [
			'app-bluesky',
			'app-grain',
			'app-rss',
			'plyr',
			'spotify-list-embed',
			'apple-music-embed',
			'soundcloud-embed',
			'bandcamp-embed',
			'youtubeVideo',
			'github'
		])
			expect(TILE_LOGOS[key], key).toBeDefined();
	});
});

describe('Content picker search', () => {
	const found = (query: string) =>
		elements.filter((entry) => matches(entry, query.toLowerCase().split(/\s+/))).map((e) => e.name);
	it('finds services by what they show', () => {
		expect(found('playlist')).toEqual(
			expect.arrayContaining(['Spotify', 'Apple Music', 'plyr.fm playlist'])
		);
		expect(found('playlist')).not.toContain('plyr.fm song');
		expect(found('now playing')).toEqual(['ListenBrainz now playing']);
		expect(found('listening')).toEqual(
			expect.arrayContaining([
				'ListenBrainz now playing',
				'ListenBrainz listens',
				'teal.fm plays',
				'Rocksky plays'
			])
		);
		expect(found('contributors')).toEqual(['GitHub contributors']);
		expect(found('rsvp')).toContain('My RSVPs');
		expect(found('blog')).toEqual(expect.arrayContaining(['RSS feed', 'Blog posts']));
		expect(found('blog')).not.toContain('Semble collection');
		// Old group names still find their cards.
		expect(found('utilities')).toContain('Clock');
		expect(found('visual')).toContain('Drawing');
		expect(found('github')).toEqual(
			expect.arrayContaining(['GitHub profile', 'GitHub contributors'])
		);
	});
	it('routes former entries to the app that now offers them', () => {
		const by = (name: string) => elements.find((e) => e.name === name)!;
		expect(appOf(by('My RSVPs'))).toBe('events');
		expect(appOf(by('Latest post'))).toBe('bluesky');
		expect(appOf(by('Blog posts'))).toBe('articles');
		expect(appOf(by('RSS feed'))).toBe('articles');
		expect(appOf(by('Photo gallery'))).toBe('grain');
	});
	it('starts Social icons with a platform picked by name', () => {
		expect(platformQuery('instagram')).toEqual({
			platform: 'instagram',
			title: 'Instagram',
			address: 'instagram.com/'
		});
		expect(platformQuery('GitHub')?.address).toBe('github.com/');
		expect(platformQuery('insta')).toBeUndefined();
		expect(platformAddress('mail')).toBeUndefined();
	});
	it('offers another variant that reads a pasted link (a repository’s contributors)', () => {
		const ed = editor();
		const repo = 'https://github.com/sveltejs/svelte';
		const first = ed.detect(repo)?.element;
		const also = alsoReads(ed.fitting, repo, first).map((o) => o.element.type.type);
		expect(also).toContain('githubContributors');
		expect(also).not.toContain('bigsocial');
		expect(alsoReads(ed.fitting, 'https://example.org/', undefined)).toEqual([]);
	});
});

describe('Link-first choices', () => {
	it.each([
		['https://open.spotify.com/album/abc', 'spotify-list-embed'],
		['https://open.spotify.com/playlist/abc?si=example', 'spotify-list-embed'],
		['https://music.apple.com/us/album/demo/1234', 'apple-music-embed'],
		['https://soundcloud.com/artist/track', 'soundcloud-embed'],
		['https://artist.bandcamp.com/track/song', 'bandcamp-embed'],
		['https://plyr.fm/track/trk_aaaaaaaaaaaaaaaaaaaaaaaa.3example', 'plyr-fm'],
		['https://plyr.fm/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s', 'plyr-fm-collection'],
		['https://youtu.be/abcd1234XYZ', 'youtubeVideo'],
		['https://bsky.app/profile/a.example/post/abc?share=1', 'blueskyPost'],
		[`https://atmo.rsvp/p/${did}/e/meet`, 'event'],
		[`https://smokesignal.events/${did}/meet`, 'event'],
		['https://grain.social/profile/a.example/gallery/album', 'grain-gallery']
	])('offers %s without changing the document, then supports Undo', (href, type) => {
		const ed = guest();
		ed.beginAdd('global');
		const before = ed.doc;
		const { direct, preferArticles } = linkChoices(ed, href);
		expect(preferArticles).toBe(false);
		expect(ed.doc).toBe(before);
		expect(direct?.element.type.cardType).toBe(type);
		const created = ed.addElement(direct!.element, direct!.settings);
		if ('error' in created) throw new Error(created.error);
		expect(validateRecord(ed.page.value)).toEqual([]);
		ed.undo();
		expect(ed.doc.pages).toEqual(before.pages);
	});
	it('only recognizes Music providers on their own host and supported path', () => {
		const ed = guest();
		ed.beginAdd('global');
		const music = (href: string) => linkChoices(ed, href, true).direct;
		for (const [url, type] of [
			['https://youtu.be/abcd1234XYZ?t=1', 'youtubeVideo'],
			['https://music.youtube.com/watch?v=abcd1234XYZ&list=1', 'youtubeVideo'],
			['https://www.youtube.com/shorts/abcd1234XYZ', 'youtubeVideo'],
			['https://www.youtube.com/embed/abcd1234XYZ', 'youtubeVideo'],
			['https://open.spotify.com/playlist/abc?si=123', 'spotify-list-embed'],
			['https://embed.music.apple.com/us/album/demo/1234?i=5', 'apple-music-embed'],
			['https://soundcloud.com/artist/track', 'soundcloud-embed'],
			['https://artist.bandcamp.com/album/record', 'bandcamp-embed'],
			['https://plyr.fm/track/1', 'plyr-fm'],
			['https://plyr.fm/u/artist.example/album/slug', 'plyr-fm-collection']
		])
			expect(music(url)?.element.type.cardType, url).toBe(type);
		for (const href of [
			'https://example.org/share?next=https://youtu.be/abcd1234XYZ',
			'https://notyoutube.com/watch?v=abcd1234XYZ',
			'https://youtube.com/redirect?next=https://youtu.be/abcd1234XYZ',
			'https://youtu.be/abcd1234XYZmore',
			'https://open.spotify.com/redirect?next=https://open.spotify.com/album/abc',
			'https://music.apple.com/redirect/music.apple.com/us/album/demo/1234',
			'https://example.org/cover.jpg',
			'https://artist.bandcamp.com/album/',
			'https://bsky.app/profile/a.example',
			'https://example.org/feed.xml'
		])
			expect(music(href), href).toMatchObject({ element: { name: 'Link' }, settings: { href } });
		const youtube = 'https://music.youtube.com/watch?list=abc&v=abcd1234XYZ&si=secret';
		expect(music(youtube)?.settings).toEqual(ed.detect(youtube)?.settings);
		expect(music(youtube)?.settings.href).toBe('https://www.youtube.com/watch?v=abcd1234XYZ');
		for (const href of [
			'https://vimeo.com/123/hash',
			'https://player.vimeo.com/video/123?h=secret'
		]) {
			expect(music(href)).toBeUndefined();
			expect(ed.detect(href)).toBeNull();
		}
		expect(music(`at://${did}/site.standard.publication/notes`)).toBeUndefined();
		ed.addSection('links', 'gallery');
		ed.beginAdd('local', ed.section!);
		expect(music('https://example.org/cover.jpg')).toBeUndefined();
	});
	it('offers Album alongside Auto only for supported plyr.fm collections that fit', () => {
		const ed = guest();
		ed.beginAdd('global');
		const choice = (url: string) => albumChoice(linkChoices(ed, url).direct);
		const album = 'album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s';
		for (const path of [album, 'playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3example']) {
			const embed = `https://plyr.fm/embed/${path}`;
			const direct = linkChoices(ed, `https://plyr.fm/${path}?share=1`).direct;
			expect(albumChoice(direct)?.settings).toEqual({ href: embed, look: 'album' });
			expect(choice(embed)?.settings).toEqual({ href: embed, look: 'album' });
			expect(direct?.settings).toEqual({ href: embed });
		}
		for (const url of [
			'https://plyr.fm/track/trk_aaaaaaaaaaaaaaaaaaaaaaaa.3example',
			'https://plyr.fm/u/artist.example/album/slug',
			'https://plyr.fm/playlist/abc-123',
			'https://open.spotify.com/album/abc'
		])
			expect(choice(url)).toBeUndefined();
		ed.addSection('links', 'carousel');
		ed.beginAdd('local', ed.section!);
		expect(choice(`https://plyr.fm/${album}`)).toBeUndefined();
	});
	it('keeps plain sites first, suggests Articles for feeds and respects restricted destinations', () => {
		const ed = guest();
		ed.beginAdd('global');
		expect(linkChoices(ed, 'https://example.org')).toMatchObject({
			articles: true,
			preferArticles: false,
			direct: { element: { name: 'Link' } }
		});
		for (const href of ['http://127.0.0.1/feed', 'https://example.org/rss?token=private']) {
			expect(linkChoices(ed, href).articles).toBe(false);
		}
		expect(linkChoices(ed, `at://${did}/site.standard.publication/notes`)).toMatchObject({
			articles: true,
			preferArticles: true,
			direct: undefined
		});
		expect(linkChoices(ed, 'https://example.org/feed.xml')).toMatchObject({
			articles: true,
			preferArticles: true,
			direct: undefined
		});
		expect(linkChoices(ed, 'https://bsky.app/profile/a.example')).toMatchObject({
			bluesky: true,
			articles: true
		});
		ed.addSection('links', 'gallery');
		ed.beginAdd('local', ed.section!);
		expect(linkChoices(ed, 'https://open.spotify.com/album/abc').direct).toBeUndefined();
		expect(linkChoices(ed, 'https://bsky.app/profile/a.example/post/abc')).toMatchObject({
			direct: undefined,
			bluesky: true
		});
	});
});

describe('Events and social presentation', () => {
	it('offers Events wherever an event, My RSVPs or an owner list fits', () => {
		const ed = guest();
		const ids = () => integrationEntries(integrationTarget(ed, ed.insertion)).map((a) => a.id);
		ed.beginAdd('global');
		expect(ids()).toContain('events');
		expect(eventFeed(1)).toEqual({
			sources: [{ kind: 'events', count: 1, soonest: true }],
			count: 1
		});
	});
	it('switches one icon between large and row, keeping its link, in one undo step', () => {
		const ed = editor();
		ed.beginAdd('global');
		const single = elements.find((e) => e.type.type === 'bigsocial')!;
		const added = ed.addElement(single, {
			href: 'https://instagram.com/example',
			platform: 'instagram',
			color: 'FF0069'
		});
		if ('error' in added) throw new Error(added.error);
		const before = structuredClone(ed.find(added.id)!.node);
		expect(ed.setSocialShape(before, 'row')).toBeUndefined();
		const row = ed.find(added.id)!.node;
		expect(isSocialGroup(row)).toBe(true);
		expect(row.preset).toBe(SOCIAL_PRESET);
		expect(row.placement).toEqual(before.placement);
		expect(row.children![0].content).toEqual(before.content);
		expect(validateRecord(ed.page.value)).toEqual([]);
		expect(ed.setSocialShape(row, 'single')).toBeUndefined();
		expect(ed.find(added.id)!.node).toEqual(before);
		ed.undo();
		expect(isSocialGroup(ed.find(added.id)!.node)).toBe(true);
		ed.undo();
		expect(ed.find(added.id)!.node).toEqual(before);
		// A row of several icons can't become one icon.
		const group = elements.find((e) => e.type.type === 'social-icons')!;
		ed.beginAdd('global');
		const many = ed.addElement(group, { href: 'github.com/a instagram.com/b' });
		if ('error' in many) throw new Error(many.error);
		expect(ed.setSocialShape(ed.find(many.id)!.node, 'single')).toBe('Choose a single icon.');
	});
	it('keeps the caption and other card-level fields through both shapes, undo and redo', () => {
		const ed = editor();
		ed.beginAdd('global');
		const single = elements.find((e) => e.type.type === 'bigsocial')!;
		const added = ed.addElement(single, {
			href: 'https://instagram.com/example',
			platform: 'instagram',
			color: 'FF0069'
		});
		if ('error' in added) throw new Error(added.error);
		const original = ed.find(added.id)!.node;
		// A saved caption, a Look, a colour and a field from another app.
		const captioned = {
			...original,
			label: 'Follow along',
			style: { ...original.style, look: 'ink', rotation: 3 },
			extra: { from: 'another app' }
		} as typeof original;
		const replaced = ed.core.run('replaceNode', { page: ed.open, node: captioned });
		expect('error' in replaced).toBe(false);
		const before = structuredClone(ed.find(added.id)!.node);
		expect(ed.setSocialShape(before, 'row')).toBeUndefined();
		const row = ed.find(added.id)!.node as typeof before & { extra?: unknown };
		expect(row.label).toBe('Follow along');
		expect(row.extra).toEqual({ from: 'another app' });
		expect(row.placement).toEqual(before.placement);
		expect((row.style as { rotation?: number }).rotation).toBe(3);
		// A single icon's Look is not a row Look; it waits on the link for the way back.
		expect((row.style as { look?: string }).look).toBeUndefined();
		expect(row.children![0].label).toBeUndefined();
		expect(row.children![0].content).toEqual(before.content);
		expect(validateRecord(ed.page.value)).toEqual([]);
		expect(ed.setSocialShape(row, 'single')).toBeUndefined();
		expect(ed.find(added.id)!.node).toEqual(before);
		ed.undo();
		expect(ed.find(added.id)!.node.label).toBe('Follow along');
		expect(isSocialGroup(ed.find(added.id)!.node)).toBe(true);
		ed.undo();
		expect(ed.find(added.id)!.node).toEqual(before);
		ed.redo();
		expect(ed.find(added.id)!.node).toEqual(row);
		ed.redo();
		expect(ed.find(added.id)!.node).toEqual(before);
	});
	it('captures the destination before setup and cancels without a change', () => {
		const ed = editor();
		const links = ed.addSection('links')!;
		const section = ed.find(links)!.node;
		const target = placement(ed, 'local', section);
		const doc = structuredClone(ed.doc);
		ed.insertion = target;
		expect(ed.fitting.some((e) => e.family === 'plyr')).toBe(false);
		ed.endAdd();
		expect(ed.doc).toEqual(doc);
	});
});
