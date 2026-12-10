import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import {
	addLink,
	changeLook,
	findLink,
	iconRowOf,
	isLink,
	linkFields,
	lookFor,
	lookOf,
	moveLink,
	newLink,
	removeLink,
	setFields,
	type LinkContext
} from './links.ts';
import { readList, setCount, setSource, setView, sourceOf } from './lists.ts';
import {
	addSection,
	freeId,
	move,
	moveSection,
	newSection,
	pageKind,
	removeSection,
	sectionKind,
	setLabel,
	prepare,
	setWidth,
	widthOf
} from './stack.ts';
import { readText, writeText } from './text.ts';
import { sectionsOf } from './tree.ts';

type Data = Record<string, unknown>;
const did = 'did:plc:alice';
const site = `at://${did}/page.atmo.site/self`;
const detect = (uri: string) =>
	/bsky\.app\/profile/.test(uri) ? 'bluesky' : /github\.com/.test(uri) ? 'github' : null;

function page(sections: AnyNode[], preset = 'sections'): Data {
	return { $type: 'page.atmo.page', site, path: '/', preset, sections };
}
const profile: AnyNode = {
	id: 'profile',
	kind: 'leaf',
	preset: 'profile',
	content: { $type: 'page.atmo.content#profile' },
	presentation: { $type: 'page.atmo.presentation#profile', position: 'top' }
};
const link = (id: string, uri: string, presentation?: string): AnyNode => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri, title: id },
	...(presentation ? { presentation: { $type: `page.atmo.presentation#${presentation}` } } : {})
});
const column = (children: AnyNode[]): AnyNode => ({
	id: 'links',
	kind: 'container',
	preset: 'links',
	layout: { $type: 'page.atmo.layout#flow' },
	children
});
const ctx = (value: Data): LinkContext => ({
	taken: new Set(
		JSON.stringify(value)
			.match(/"id":"[^"]+"/g)!
			.map((match) => match.slice(6, -1))
	),
	detectPlatform: detect
});
const valid = (value: Data) => expect(validateRecord(value)).toEqual([]);

describe('the section stack', () => {
	it('knows each kind of section, and leaves the rest as other', () => {
		const text = newSection(page([]), 'text');
		const links = newSection(page([]), 'links');
		const grid = newSection(page([]), 'grid');
		const list = newSection(page([]), 'list');
		setSource(list, 'posts', { did });
		const carousel = {
			id: 'carousel',
			kind: 'container',
			layout: { $type: 'com.example.layout#carousel' },
			children: []
		};
		const heading = {
			id: 'heading',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', text: 'Hi' },
			presentation: { $type: 'page.atmo.presentation#heading' }
		};
		expect([profile, text, links, grid, list, carousel, heading].map(sectionKind)).toEqual([
			'profile',
			'text',
			'links',
			'grid',
			'list',
			'other',
			'other'
		]);
		// A list of a source this editor does not offer is still a list section, with its own fields.
		const foreign: AnyNode = {
			id: 'teal',
			kind: 'container',
			preset: 'list',
			layout: { $type: 'page.atmo.layout#flow' },
			inputs: [
				{
					name: 'main',
					source: { $type: 'page.atmo.source#repoRecords', collection: 'fm.teal.alpha.feed.play' }
				}
			],
			generatedChildren: { input: 'main', binding: { $type: 'page.atmo.binding#records' } }
		};
		expect(sectionKind(foreign)).toBe('list');
		expect(sourceOf(foreign)).toBeNull();
	});

	it('adds, moves, sizes and removes sections; ids stay unique', () => {
		const value = page([profile]);
		const first = newSection(value, 'text');
		addSection(value, first);
		const second = newSection(value, 'text');
		expect(second.id).toBe('text-2');
		addSection(value, second, 1);
		const ids = () => (value.sections as AnyNode[]).map((node) => node.id);
		expect(ids()).toEqual(['profile', 'text-2', 'text']);
		expect(moveSection(value, 'text-2', { by: 1 })).toBe(true);
		expect(ids()).toEqual(['profile', 'text', 'text-2']);
		// Past the end: nothing moves.
		expect(moveSection(value, 'text-2', { by: 1 })).toBe(false);
		expect(moveSection(value, 'text-2', { index: 0 })).toBe(true);
		expect(ids()).toEqual(['text-2', 'profile', 'text']);

		setWidth(first, 'full');
		expect(first.style).toEqual({ width: 'full' });
		expect(widthOf(first)).toBe('full');
		// `normal` is the default: stored as no width, and an empty style goes away.
		setWidth(first, 'normal');
		expect(first.style).toBeUndefined();
		setLabel(first, 'About');
		expect(first.label).toBe('About');
		setLabel(first, '  ');
		expect('label' in first).toBe(false);

		writeText(first, 'Hello **world**');
		writeText(second, 'Second');
		valid(value);
		expect(removeSection(value, 'text')).toBe(first);
		expect(ids()).toEqual(['text-2', 'profile']);
		expect(freeId(value, 'profile')).toBe('profile-2');
	});

	it('moves an entry in a list, and refuses moves out of range', () => {
		const list = ['a', 'b', 'c', 'd'];
		expect(move(list, 0, 2)).toBe(true);
		expect(list).toEqual(['b', 'c', 'a', 'd']);
		expect(move(list, 3, 0)).toBe(true);
		expect(list).toEqual(['d', 'b', 'c', 'a']);
		expect(move(list, 1, 1)).toBe(false);
		expect(move(list, 5, 0)).toBe(false);
		expect(move(list, 0, -3)).toBe(false);
		expect(move(list, 0, 99)).toBe(true);
		expect(list).toEqual(['b', 'c', 'a', 'd']);
	});

	it('reads the kind of a page; an unknown preset is edited as Bento and kept', () => {
		expect(pageKind(page([], 'links'))).toBe('links');
		expect(pageKind(page([], 'sections'))).toBe('sections');
		expect(pageKind({ preset: 'gallery' })).toBe('bento');
	});

	it('gives only an empty Bento page a grid when it opens', () => {
		const bento = page([structuredClone(profile)], 'bento');
		prepare(bento);
		expect(sectionsOf(bento).map((node) => sectionKind(node))).toEqual(['profile', 'grid']);
		for (const kind of ['links', 'sections']) {
			const other = page([structuredClone(profile)], kind);
			const before = JSON.stringify(other);
			prepare(other);
			expect(JSON.stringify(other)).toBe(before);
		}
	});
});

describe('the text section', () => {
	it('reads and writes markdown; other fields stay', () => {
		const node: AnyNode = {
			id: 'intro',
			kind: 'leaf',
			preset: 'text',
			content: { $type: 'page.atmo.content#text', text: 'Old', format: 'markdown', langs: ['en'] },
			style: { width: 'narrow', align: 'center' }
		};
		expect(readText(node)).toBe('Old');
		writeText(node, '## New\n\nText');
		expect(node.content).toEqual({
			$type: 'page.atmo.content#text',
			text: '## New\n\nText',
			format: 'markdown',
			langs: ['en']
		});
		expect(node.style).toEqual({ width: 'narrow', align: 'center' });
		// Plain text stays plain.
		const plain: AnyNode = {
			id: 'p',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', text: 'a' }
		};
		writeText(plain, 'b');
		expect(plain.content).toEqual({ $type: 'page.atmo.content#text', text: 'b' });
	});
});

describe('the links section', () => {
	it('adds links as buttons, cards and icons; icons go into the row of icons', () => {
		const col = column([]);
		const value = page([profile, col], 'links');
		const add = (uri: string, title?: string) => {
			const look = lookFor(uri, detect);
			const node = newLink(col, uri, look, ctx(value), title)!;
			addLink(col, node, ctx(value).taken);
			return node;
		};
		const shop = add('example.com/shop', 'Shop');
		expect(shop).toEqual({
			id: 'example-com-shop',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/shop', title: 'Shop' },
			presentation: { $type: 'page.atmo.presentation#button' }
		});
		const bsky = add('https://bsky.app/profile/alice.test');
		expect(bsky.presentation).toEqual({
			$type: 'page.atmo.presentation#icon',
			platform: 'bluesky'
		});
		const row = iconRowOf(col)!;
		expect(row.layout).toMatchObject({ direction: 'horizontal', wrap: true });
		expect(row.children).toEqual([bsky]);
		// A button added later goes before the row of icons.
		const mail = add('mailto:alice@example.com', 'Mail me');
		expect(col.children!.map((n) => n.id)).toEqual(['example-com-shop', mail.id, row.id]);
		// Unsafe or empty: no node.
		expect(newLink(col, 'javascript:alert(1)', 'button', ctx(value))).toBeUndefined();
		expect(newLink(col, '', 'button', ctx(value))).toBeUndefined();
		valid(value);
	});

	it('edits fields and refuses unsafe links; fields it does not know stay', () => {
		const node = link('a', 'https://a.example/', 'button');
		(node.content as Data).rel = 'me';
		expect(setFields(node, { title: 'A title', description: 'More' }, detect)).toBeUndefined();
		expect(setFields(node, { uri: 'javascript:alert(1)' }, detect)).toMatch(/web address/);
		expect(linkFields(node)).toEqual({
			uri: 'https://a.example/',
			title: 'A title',
			description: 'More'
		});
		setFields(node, { description: '' }, detect);
		expect(node.content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://a.example/',
			title: 'A title',
			rel: 'me'
		});
		// An icon follows its URL's platform.
		const icon = link('i', 'https://bsky.app/profile/a', 'icon');
		setFields(icon, { uri: 'https://github.com/a' }, detect);
		expect(icon.presentation).toEqual({
			$type: 'page.atmo.presentation#icon',
			platform: 'github'
		});
	});

	it('changes the look, moving a link in and out of the row of icons', () => {
		const col = column([
			link('a', 'https://a.example/', 'button'),
			link('b', 'https://github.com/b'),
			{
				id: 'socials',
				kind: 'container',
				layout: { $type: 'page.atmo.layout#flow', direction: 'horizontal' },
				children: [link('c', 'https://bsky.app/profile/c', 'icon')]
			}
		]);
		const value = page([col]);
		expect(['a', 'b', 'c'].map((id) => lookOf(findLink(col, id)!))).toEqual([
			'button',
			'card',
			'icon'
		]);
		changeLook(col, 'b', 'icon', ctx(value));
		expect(iconRowOf(col)!.children!.map((n) => n.id)).toEqual(['c', 'b']);
		expect(findLink(col, 'b')!.presentation).toEqual({
			$type: 'page.atmo.presentation#icon',
			platform: 'github'
		});
		changeLook(col, 'a', 'card', ctx(value));
		expect('presentation' in findLink(col, 'a')!).toBe(false);
		// The last icons leave: the row goes with them.
		changeLook(col, 'c', 'button', ctx(value));
		changeLook(col, 'b', 'button', ctx(value));
		expect(iconRowOf(col)).toBeUndefined();
		expect(col.children!.map((n) => n.id)).toEqual(['a', 'c', 'b']);
		valid(value);
	});

	it('reorders within the column and within the row, and removes', () => {
		const col = column([
			link('a', 'https://a.example/'),
			link('b', 'https://b.example/'),
			link('c', 'https://c.example/'),
			{
				id: 'socials',
				kind: 'container',
				layout: { $type: 'page.atmo.layout#flow', direction: 'horizontal' },
				children: [link('x', 'https://x.example/', 'icon'), link('y', 'https://y.example/', 'icon')]
			}
		]);
		const ids = () => col.children!.map((n) => n.id);
		expect(moveLink(col, 'a', { by: 1 })).toBe(true);
		expect(ids()).toEqual(['b', 'a', 'c', 'socials']);
		expect(moveLink(col, 'c', { index: 0 })).toBe(true);
		expect(ids()).toEqual(['c', 'b', 'a', 'socials']);
		expect(moveLink(col, 'c', { by: -1 })).toBe(false);
		expect(moveLink(col, 'y', { by: -1 })).toBe(true);
		expect(iconRowOf(col)!.children!.map((n) => n.id)).toEqual(['y', 'x']);
		removeLink(col, 'b');
		removeLink(col, 'x');
		removeLink(col, 'y');
		expect(ids()).toEqual(['c', 'a']);
	});

	it('knows which children it edits; the others are kept', () => {
		expect(isLink(link('a', 'https://a.example/'))).toBe(true);
		expect(isLink(link('a', 'https://a.example/', 'image'))).toBe(false);
		expect(
			isLink({ id: 'w', kind: 'leaf', content: { $type: 'com.example.widget', amount: 4 } })
		).toBe(false);
	});
});

describe('the list section', () => {
	const fresh = () => newSection(page([]), 'list');

	it('writes each source as the renderer reads it', () => {
		const posts = fresh();
		setSource(posts, 'posts', { did });
		expect(posts).toMatchObject({
			inputs: [
				{
					name: 'main',
					source: {
						$type: 'page.atmo.source#query',
						method: 'app.bsky.feed.getAuthorFeed',
						params: { actor: { $type: 'page.atmo.source#ownerDid' }, limit: 5 }
					}
				}
			],
			generatedChildren: {
				input: 'main',
				binding: { $type: 'page.atmo.binding#items', path: 'feed', view: 'post' },
				maxItems: 5
			}
		});
		expect(readList(posts)).toEqual({ source: 'posts', count: 5, view: 'list' });

		const blog = fresh();
		setSource(blog, 'blog', { did, publication: `at://${did}/site.standard.publication/p` });
		expect(blog.generatedChildren).toEqual({
			input: 'main',
			binding: {
				$type: 'page.atmo.binding#documents',
				publication: `at://${did}/site.standard.publication/p`
			},
			maxItems: 5
		});
		const events = fresh();
		setSource(events, 'events', { did });
		expect(events.generatedChildren).toMatchObject({
			binding: { $type: 'page.atmo.binding#records', view: 'upcoming' }
		});
		for (const node of [posts, blog, events]) {
			expect(sectionKind(node)).toBe('list');
			valid(page([node]));
		}
	});

	it('changes count and view; switching the source keeps both, and an item page stays', () => {
		const node = fresh();
		setSource(node, 'blog', { did });
		(node.generatedChildren as Data).binding = {
			...((node.generatedChildren as Data).binding as Data),
			itemPage: `at://${did}/page.atmo.page/blogitem`
		};
		setCount(node, 10);
		setView(node, 'compact');
		expect(readList(node)).toEqual({ source: 'blog', count: 10, view: 'compact' });
		setSource(node, 'blog', { did });
		expect((node.generatedChildren as Data).binding).toMatchObject({
			itemPage: `at://${did}/page.atmo.page/blogitem`,
			view: 'compact'
		});
		setSource(node, 'posts', { did });
		expect(readList(node)).toEqual({ source: 'posts', count: 10, view: 'compact' });
		// The query asks for as many as are shown.
		expect((node.inputs as Data[])[0]).toMatchObject({ source: { params: { limit: 10 } } });
		setView(node, 'list');
		expect((node.generatedChildren as Data).binding).toMatchObject({ view: 'post' });
		// Events have no view to pick: their view says which ones (upcoming).
		setSource(node, 'events', { did });
		setView(node, 'card');
		expect((node.generatedChildren as Data).binding).toEqual({
			$type: 'page.atmo.binding#records',
			view: 'upcoming'
		});
		valid(page([node]));
	});

	it('keeps other inputs and fields of the node', () => {
		const node: AnyNode = {
			...fresh(),
			label: 'Writing',
			inputs: [
				{ name: 'extra', source: { $type: 'page.atmo.source#repoRecords', collection: 'a.b.c' } }
			]
		};
		setSource(node, 'blog', { did });
		expect((node.inputs as Data[]).map((input) => input.name)).toEqual(['extra', 'main']);
		expect(node.label).toBe('Writing');
	});
});
