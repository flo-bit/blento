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
