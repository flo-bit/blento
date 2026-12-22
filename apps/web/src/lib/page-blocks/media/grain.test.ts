import { it, expect } from 'vitest';
import { render } from 'svelte/server';
import { readNode } from '#lib/page/bridge/item.ts';
import { PAGE_HOST, type PageViewHost } from '#lib/page/context.ts';
import { VIEWS } from '#lib/page/cards/views.ts';
import View from './View.svelte';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const uri = `at://${did}/social.grain.gallery/album`;
const linked = (uri: string) =>
	readNode(
		{
			id: 'album',
			kind: 'leaf',
			label: 'My album',
			content: { $type: 'page.atmo.content#recordRef', uri }
		},
		{ did, todo: [], detectPlatform: () => null, platformHex: () => undefined }
	)!.leaf;
const gallery = {
	title: 'Album',
	partial: false,
	photos: [
		{ src: 'https://cdn.example/one.jpg', alt: 'First', ratio: 1.5 },
		{ src: 'https://cdn.example/two.jpg', alt: 'Next', ratio: 1 }
	]
};
const host: PageViewHost = {
	did,
	blobUrl: () => undefined,
	loaded: (type, key) => (type === 'grain-gallery' && key === uri ? gallery : undefined)
};
const context = new Map([[PAGE_HOST, host]]);

it('keeps saved drawings out of the photo crop and lightbox alongside album photos', () => {
	const drawing = readNode(
		{
			id: 'sketch',
			kind: 'leaf',
			content: {
				$type: 'page.atmo.content#image',
				image: { $type: 'blob', mimeType: 'image/svg+xml', ref: { $link: 'sketch' }, size: 100 }
			},
			presentation: { $type: 'page.atmo.presentation#image', invertInDark: true }
		},
		{ did, todo: [], detectPlatform: () => null, platformHex: () => undefined }
	)!.leaf;
	expect(drawing.item.cardType).toBe('draw');
	for (const layout of ['Grid', 'Masonry', 'Justified', 'Filmstrip', 'Slideshow']) {
		const html = render(View, {
			props: {
				id: 'section',
				kind: 'gallery',
				items: [linked(uri), drawing],
				options: { layout, shape: 'Landscape' },
				isMobile: false
			},
			context
		}).body;
		expect(html.match(/data-photo/g)).toHaveLength(2);
		expect(html).toContain('object-contain');
		expect(html).toContain('data-media-id="sketch"');
	}
});

it('expands only the chosen album in native Gallery, never a previous source with the same node ID', () => {
	const draw = (value: string) =>
		render(View, {
			props: {
				id: 'section',
				kind: 'gallery',
				items: [linked(value)],
				options: { layout: 'Masonry' },
				isMobile: false
			},
			context
		}).body;
	const html = draw(uri);
	expect(html).toContain('data-layout="Masonry"');
	expect(html).toContain('one.jpg');
	expect(html).toContain('two.jpg');
	expect(html).toContain('My album');
	expect(html).toContain('alt="First"');
	const other = draw(uri + '-other');
	expect(other).not.toContain('one.jpg');
	expect(other).toContain('Gallery unavailable');
});

it('projects photos in card order with distinct identities and a local image limit, without changing the saved list', async () => {
	const { mediaItems } = await import('./items.ts');
	const list = {
		...linked(uri),
		id: 'photos',
		item: { ...linked(uri).item, cardType: 'list' },
		body: {
			kind: 'list',
			photoLimit: 2,
			entries: [
				{
					kind: 'post',
					post: {
						uri: `at://${did}/app.bsky.feed.post/one`,
						author: { did, handle: 'studio.example' },
						record: { text: 'Album' },
						embed: {
							$type: 'app.bsky.embed.images#view',
							images: ['Red', 'Blue', 'Gold'].map((alt) => ({
								alt,
								thumb: `https://cdn.bsky.app/${alt}.jpg`
							}))
						}
					}
				}
			]
		}
	} as unknown as import('#lib/page/types.ts').Leaf;
	const before = structuredClone(list);
	const leaves = [list, linked(uri), { ...list, id: 'again' }];
	const items = leaves.flatMap((leaf) => mediaItems(leaf, host, 'gallery'));
	expect(items.map((s) => s.picture?.alt)).toEqual(['Red', 'Blue', 'First', 'Next', 'Red', 'Blue']);
	expect(new Set(items.map((s) => s.id)).size).toBe(6);
	expect(list).toEqual(before);
	const html = render(View, {
		props: { id: 'section', kind: 'gallery', items: leaves, options: {}, isMobile: false },
		context
	}).body;
	expect(html.match(/data-photo/g)).toHaveLength(6);
	expect(html).not.toContain('Gold');
});

it('renders a staged gallery card with server data and no browser loader', () => {
	const html = render(VIEWS['grain-gallery'], {
		props: {
			node: { id: 'album', kind: 'leaf' },
			data: { settings: { galleryUri: uri }, loaded: gallery },
			live: undefined,
			editing: false
		},
		context
	}).body;
	expect(html).toContain('one.jpg');
	expect(html).toContain('two.jpg');
});
