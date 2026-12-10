import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blobCid, migrate, type LegacyRecord } from '@blento/legacy-migrate';
import type { Item } from '#lib/types.ts';
import type { AnyNode } from '#lib/page/bridge/item.ts';
import { NodeCard, PageCards, type CardContext } from './document.svelte.ts';
import { addSection, newSection } from './stack.ts';
import {
	bentoGrids,
	docFromMigration,
	emptyDoc,
	ensureGrid,
	readSettings,
	sectionsOf,
	writeSettings,
	type EditorDoc
} from './tree.ts';

const did = 'did:plc:alice';
const blob = {
	$type: 'blob',
	ref: { $link: blobCid(new Uint8Array([1, 2, 3])) },
	mimeType: 'image/png',
	size: 3
};
const ctx: CardContext = {
	did,
	platformHex: (platform) => ({ github: '181717' })[platform],
	detectPlatform: () => null,
	known: (type) => type !== 'atmo'
};

function card(rkey: string, cardType: string, cardData: object, extra: object = {}): LegacyRecord {
	return {
		uri: `at://${did}/app.blento.card/${rkey}`,
		value: {
			cardType,
			cardData,
			x: 0,
			y: 0,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: 0,
			mobileW: 4,
			mobileH: 4,
			version: 2,
			page: 'blento.self',
			...extra
		}
	};
}

const docOf = (cards: LegacyRecord[]): EditorDoc => docFromMigration(did, migrate({ did, cards })!);

function open(doc: EditorDoc) {
	const page = doc.pages[0];
	const cards = new PageCards(doc, page, ctx);
	const items: NodeCard[] = cards.open();
	return {
		page,
		items,
		locked: new Set(items.filter((card) => !card.editable).map((card) => card.id)),
		leaves: new Map(items.filter((card) => !card.editable).map((card) => [card.id, card.leaf])),
		run: (list: Item[]) => cards.commit(list)
	};
}

const grid = (doc: EditorDoc) => bentoGrids(doc.pages[0].value)[0];
const child = (doc: EditorDoc, id: string) => grid(doc).children!.find((n) => n.id === id)!;
const valid = (doc: EditorDoc) =>
	[doc.site.value, ...doc.pages.map((p) => p.value)].flatMap((value) => validateRecord(value));

describe('the editor tree', () => {
	const cards = [
		card('3text', 'text', { text: 'Hello' }),
		card('3link', 'link', { href: 'https://example.com/', title: 'Example' }, { x: 2 }),
		card('3image', 'image', { image: blob, alt: 'A' }, { x: 4, color: 'teal' })
	];

	it('gives every grid child a working card and writes nothing when nothing changed', () => {
		const doc = docOf(cards);
		const before = JSON.stringify(doc);
		const editor = open(doc);
		expect(editor.items.map((item) => item.cardType)).toEqual(['text', 'link', 'image']);
		expect(editor.items.every((item) => item.sectionId === 'grid')).toBe(true);
		expect(editor.run(editor.items).drafts).toEqual([]);
		expect(JSON.stringify(doc)).toBe(before);
	});

	it('writes a moved and resized card into its cell of both arrangements only', () => {
		const doc = docOf(cards);
		const editor = open(doc);
		const untouched = JSON.stringify([child(doc, '3link'), child(doc, '3image')]);
		const content = JSON.stringify(child(doc, '3text').content);
		Object.assign(editor.items[0], { x: 0, y: 2, w: 4, h: 2, mobileY: 8, mobileW: 8 });
		editor.run(editor.items);
		expect(child(doc, '3text').placement).toEqual({
			$type: 'page.atmo.placement#gridCell',
			default: { x: 0, y: 8, width: 8, height: 4 },
			wide: { x: 0, y: 2, width: 4, height: 2 }
		});
		expect(JSON.stringify(child(doc, '3text').content)).toBe(content);
		expect(JSON.stringify([child(doc, '3link'), child(doc, '3image')])).toBe(untouched);
		expect(valid(doc)).toEqual([]);
	});

	it('writes card settings into node fields', () => {
		const doc = docOf(cards);
		const editor = open(doc);
		const [text, link, image] = editor.items;
		text.cardData.text = 'Changed **text**';
		text.cardData.textAlign = 'center';
		text.color = 'accent';
		link.cardData.label = 'Read this';
		link.cardData.href = 'https://example.org/new';
		image.color = 'rose';
		image.cardData.alt = 'A photo';
		editor.run(editor.items);

		expect(child(doc, '3text').content).toMatchObject({ text: 'Changed **text**' });
		expect(child(doc, '3text').style).toEqual({ surface: 'accent', align: 'center' });
		expect(child(doc, '3link').label).toBe('Read this');
		expect(child(doc, '3link').content).toMatchObject({ uri: 'https://example.org/new' });
		expect(child(doc, '3image').content).toMatchObject({ alt: 'A photo', image: blob });
		expect(child(doc, '3image').style).toMatchObject({
			surface: 'accent',
			color: { name: 'rose' }
		});
		expect(valid(doc)).toEqual([]);

		// Back to no colour of its own.
		text.color = undefined;
		editor.run(editor.items);
		expect(child(doc, '3text').style).toEqual({ align: 'center' });
	});

	it('adds and removes cards, with their write-step tasks', () => {
		const doc = docOf(cards);
		const editor = open(doc);
		const added: Item = {
			id: '3new',
			x: 0,
			y: 4,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: 8,
			mobileW: 4,
			mobileH: 4,
			cardType: 'link',
			cardData: {
				href: 'https://example.net/',
				title: 'Net',
				image: 'https://example.net/preview.png'
			},
			sectionId: 'grid'
		};
		editor.run([...editor.items, added]);
		expect(child(doc, '3new').content).toMatchObject({ uri: 'https://example.net/' });
		expect(doc.todo).toEqual([
			{
				kind: 'uploadImage',
				page: 'blento.self',
				node: '3new',
				field: 'content.image',
				url: 'https://example.net/preview.png'
			}
		]);
		// Removing it takes its task along; so does removing a stored card.
		editor.run(editor.items.slice(1));
		expect(grid(doc).children!.map((n) => n.id)).toEqual(['3link', '3image']);
		expect(doc.todo).toEqual([]);
		expect(valid(doc)).toEqual([]);
	});

	it('moves a card to another grid: the same node, its cell and its tasks go along', () => {
		const doc = docOf([
			...cards,
			card('3pic', 'link', { href: 'https://example.net/', image: 'https://example.net/a.png' })
		]);
		const page = doc.pages[0];
		// A second grid, as a Sections page adds one.
		const second = newSection(page.value, 'grid');
		addSection(page.value, second);
		const editor = open(doc);
		const moving = editor.items.find((item) => item.id === '3pic')!;
		const node = moving.node!;
		const tasks = JSON.stringify(doc.todo);
		moving.sectionId = second.id;
		moving.y = 0;
		moving.mobileY = 0;
		editor.run(editor.items);
		expect(grid(doc).children!.map((n) => n.id)).toEqual(['3text', '3link', '3image']);
		expect(second.children).toEqual([node]);
		expect(second.children![0]).toBe(node);
		expect(node.placement).toMatchObject({ wide: { y: 0 }, default: { y: 0 } });
		expect(JSON.stringify(doc.todo)).toBe(tasks);
		// Committing again changes nothing.
		const after = JSON.stringify(page.value);
		editor.run(editor.items);
		expect(JSON.stringify(page.value)).toBe(after);
		expect(valid(doc)).toEqual([]);
	});

	it('keeps a card that cannot be stored yet as a draft', () => {
		const doc = docOf(cards);
		const editor = open(doc);
		const pending: Item = {
			...editor.items[0].toJSON(),
			id: '3pending',
			cardType: 'image',
			cardData: { image: { objectUrl: 'blob:local' } }
		};
		expect(editor.run([...editor.items, pending]).drafts).toMatchObject([
			{ id: '3pending', cardType: 'image' }
		]);
		expect(grid(doc).children!.some((n) => n.id === '3pending')).toBe(false);
		// Once its file is uploaded it goes in.
		pending.cardData = { image: blob };
		expect(editor.run([...editor.items, pending]).drafts).toEqual([]);
		expect(child(doc, '3pending').content).toMatchObject({ image: blob });
	});

	it('never puts an unsafe link into a node', () => {
		const doc = docOf(cards);
		const editor = open(doc);
		editor.items[1].cardData.href = 'javascript:alert(1)';
		editor.run(editor.items);
		expect(JSON.stringify(doc)).not.toContain('javascript:');
		expect(child(doc, '3link').content).toMatchObject({ $type: 'page.atmo.content#text' });
	});

	it('shows unknown nodes and sections read-only and writes them back unchanged', () => {
		const doc = docOf(cards);
		const foreign = {
			id: 'foreign',
			kind: 'leaf',
			content: { $type: 'com.example.widget', anything: { goes: [1, 2] } },
			futureField: 'kept',
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: { x: 0, y: 20, width: 4, height: 4 },
				wide: { x: 0, y: 10, width: 2, height: 2 },
				futureCell: true
			}
		} as unknown as AnyNode;
		const withFallback = {
			...structuredClone(foreign),
			id: 'foreign-2',
			fallback: { title: 'A widget', uri: 'https://example.com/widget' }
		} as AnyNode;
		grid(doc).children!.push(foreign, withFallback);
		const carousel = {
			id: 'carousel',
			kind: 'container',
			layout: { $type: 'com.example.layout#carousel', speed: 3 },
			children: [
				{ id: 'slide', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } }
			]
		} as unknown as AnyNode;
		doc.pages[0].value.sections = [...sectionsOf(doc.pages[0].value), carousel];
		const stored = JSON.stringify([foreign, carousel]);

		const editor = open(doc);
		// Only the grid is editable; the carousel is not projected at all.
		expect(editor.items.map((item) => item.id)).toEqual([
			'3text',
			'3link',
			'3image',
			'foreign',
			'foreign-2'
		]);
		// Unknown content is locked, whether it shows as "unsupported" or through its fallback link.
		expect(editor.locked).toEqual(new Set(['foreign', 'foreign-2']));
		expect(editor.leaves.get('foreign')?.body).toMatchObject({ kind: 'fallback' });
		expect(editor.leaves.get('foreign-2')).toMatchObject({
			body: { kind: 'card' },
			item: { cardType: 'link', cardData: { title: 'A widget' } }
		});

		// Edits elsewhere, and an attempted edit of the locked card's data, leave them alone.
		editor.items[0].cardData.text = 'Edited';
		editor.items[3].cardData = { text: 'tampered' };
		editor.items[3].color = 'red';
		editor.items[4].cardData.title = 'tampered';
		editor.run(editor.items);
		expect(JSON.stringify([child(doc, 'foreign'), carousel])).toBe(stored);
		expect(child(doc, 'foreign-2')).toEqual(withFallback);

		// A locked card can still be moved (its cell is the grid's business) and removed.
		editor.items[3].y = 12;
		editor.run(editor.items);
		expect(child(doc, 'foreign')).toMatchObject({
			content: foreign.content,
			futureField: 'kept',
			placement: { futureCell: true, wide: { x: 0, y: 12, width: 2, height: 2 } }
		});
	});

	it('writes an edit as a difference: what the card does not know stays in the node', () => {
		const doc = docOf([
			card('3image', 'image', { image: blob, alt: 'A', aspectRatio: { width: 4, height: 3 } }),
			card(
				'3link',
				'link',
				{ href: 'https://example.com/', title: 'Example', description: 'About', image: blob },
				{ x: 2 }
			),
			card('3text', 'text', { text: 'Left', textAlign: 'left' }, { x: 4 }),
			card('3post', 'latestPost', { label: '' }, { x: 6 })
		]);
		// As another editor, or a later version of this one, might have stored them.
		Object.assign(child(doc, '3image').content as object, { credit: 'Someone', focus: { x: 1 } });
		Object.assign(child(doc, '3link').content as object, { rel: 'me' });
		child(doc, '3link').presentation = { $type: 'page.atmo.presentation#image', fit: 'contain' };
		child(doc, '3text').futureField = { kept: true };

		const editor = open(doc);
		expect(editor.locked.size).toBe(0);
		const [image, link, text, post] = editor.items;
		image.cardData.alt = 'A better description';
		link.cardData.title = 'A new title';
		text.cardData.text = 'Still left';
		post.cardData.label = 'Latest';
		editor.run(editor.items);

		expect(child(doc, '3image').content).toEqual({
			$type: 'page.atmo.content#image',
			image: blob,
			alt: 'A better description',
			aspectRatio: { width: 4, height: 3 },
			credit: 'Someone',
			focus: { x: 1 }
		});
		expect(child(doc, '3link').content).toMatchObject({
			title: 'A new title',
			description: 'About',
			rel: 'me',
			image: { image: blob }
		});
		expect(child(doc, '3link').presentation).toEqual({
			$type: 'page.atmo.presentation#image',
			fit: 'contain'
		});
		expect(child(doc, '3text')).toMatchObject({
			content: { text: 'Still left' },
			style: { align: 'start' },
			futureField: { kept: true }
		});
		expect(child(doc, '3post').label).toBe('Latest');
		expect(child(doc, '3post').fallback).toMatchObject({ title: 'Latest' });

		// Another image: the old one's aspect ratio goes, the rest stays.
		const other = { ...blob, ref: { $link: blobCid(new Uint8Array([9, 9])) }, size: 2 };
		image.cardData.image = other;
		editor.run(editor.items);
		expect(child(doc, '3image').content).toEqual({
			$type: 'page.atmo.content#image',
			image: other,
			alt: 'A better description',
			credit: 'Someone',
			focus: { x: 1 }
		});

		// A link turns the image into a link shown as its image; removing it turns it back.
		image.cardData.href = 'https://example.com/more';
		editor.run(editor.items);
		expect(child(doc, '3image')).toMatchObject({
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/more' },
			presentation: { $type: 'page.atmo.presentation#image' }
		});
		expect(valid(doc)).toEqual([]);
	});

	it('edits a node whose keys are in a repository’s order, and leaves the others alone', () => {
		const doc = docOf(cards);
		// A PDS returns records with their keys sorted, not in the order they were written.
		const sorted = (value: unknown): unknown =>
			Array.isArray(value)
				? value.map(sorted)
				: value && typeof value === 'object'
					? Object.fromEntries(
							Object.keys(value)
								.sort()
								.map((key) => [key, sorted((value as Record<string, unknown>)[key])])
						)
					: value;
		doc.pages[0].value = sorted(doc.pages[0].value) as never;
		const before = JSON.stringify(doc.pages[0].value);
		const editor = open(doc);
		expect(editor.locked.size).toBe(0);
		editor.run(editor.items);
		expect(JSON.stringify(doc.pages[0].value)).toBe(before);
		editor.items[0].cardData.text = 'Edited';
		editor.run(editor.items);
		expect(child(doc, '3text').content).toMatchObject({ text: 'Edited' });
		expect(JSON.stringify([child(doc, '3link'), child(doc, '3image')])).toBe(
			JSON.stringify([
				(JSON.parse(before).sections[1].children as AnyNode[])[1],
				(JSON.parse(before).sections[1].children as AnyNode[])[2]
			])
		);
	});

	it('edits only grids of the Bento shape', () => {
		const doc = docOf(cards);
		const sections = sectionsOf(doc.pages[0].value);
		const auto = structuredClone(grid(doc));
		auto.id = 'auto';
		(auto.layout as Record<string, unknown>).rows = 'auto';
		auto.children = [];
		doc.pages[0].value.sections = [...sections, auto];
		expect(bentoGrids(doc.pages[0].value).map((n) => n.id)).toEqual(['grid']);
	});
});

describe('site settings', () => {
	it('reads and writes identity, colours and the profile section', () => {
		const doc = docOf([card('3text', 'text', { text: 'Hello' })]);
		const page = doc.pages[0];
		const before = readSettings(doc, page);
		expect(before).toEqual({
			name: undefined,
			description: undefined,
			icon: undefined,
			accent: 'pink',
			base: 'stone',
			profile: 'side',
			url: undefined
		});
		writeSettings(
			doc,
			page,
			{ ...before, name: 'Alice', description: '', icon: blob, accent: 'teal', profile: 'top' },
			before
		);
		expect(doc.site.value).toMatchObject({
			name: 'Alice',
			description: '',
			icon: { image: blob },
			theme: { accent: { name: 'teal' }, base: { name: 'stone' }, preset: 'classic-1' }
		});
		expect(sectionsOf(page.value)[0]).toMatchObject({
			id: 'profile',
			presentation: { position: 'top' }
		});

		// Hidden, then shown again: the same node comes back.
		const shown = readSettings(doc, page);
		writeSettings(doc, page, { ...shown, profile: 'hidden' }, shown);
		expect(sectionsOf(page.value).map((n) => n.id)).toEqual(['grid']);
		writeSettings(doc, page, { ...shown, profile: 'side' }, { ...shown, profile: 'hidden' });
		expect(sectionsOf(page.value).map((n) => n.id)).toEqual(['profile', 'grid']);
		expect(readSettings(doc, page).profile).toBe('side');
		expect(validateRecord(doc.site.value)).toEqual([]);
		expect(validateRecord(page.value)).toEqual([]);
	});

	it('sets colours for the whole site, and keeps a page’s own colours as stored', () => {
		const doc = docOf([card('3text', 'text', { text: 'Hello' })]);
		const page = doc.pages[0];
		const own = { accent: { name: 'red' } };
		page.value.theme = structuredClone(own);
		const before = readSettings(doc, page);
		// The site's colours are shown, whichever page is open.
		expect(before.accent).toBe('pink');
		writeSettings(doc, page, { ...before, accent: 'teal', base: 'zinc' }, before);
		expect(doc.site.value.theme).toMatchObject({
			accent: { name: 'teal' },
			base: { name: 'zinc' }
		});
		expect(page.value.theme).toEqual(own);
	});
});

describe('the site address (Domain tab)', () => {
	it('writes canonicalUrl without a trailing slash, and removes it again', () => {
		const doc = docOf([card('3text', 'text', { text: 'Hello' })]);
		const page = doc.pages[0];
		const before = readSettings(doc, page);
		writeSettings(doc, page, { ...before, url: 'https://alice.atmo.page/' }, before);
		expect(doc.site.value.canonicalUrl).toBe('https://alice.atmo.page');
		expect(validateRecord(doc.site.value)).toEqual([]);
		const claimed = readSettings(doc, page);
		expect(claimed.url).toBe('https://alice.atmo.page');
		// Other settings changing leave it alone.
		writeSettings(doc, page, { ...claimed, name: 'Alice' }, claimed);
		expect(doc.site.value.canonicalUrl).toBe('https://alice.atmo.page');
		const named = readSettings(doc, page);
		writeSettings(doc, page, { ...named, url: undefined }, named);
		expect('canonicalUrl' in doc.site.value).toBe(false);
	});
});

describe('a site without records', () => {
	it('starts with a profile, gets a grid, and validates', () => {
		const doc = emptyDoc(did);
		const page = doc.pages[0];
		expect(doc.site.value.home).toBe(`at://${did}/page.atmo.page/${page.rkey}`);
		const added = ensureGrid(page.value);
		expect(ensureGrid(page.value)).toBe(added);
		expect(sectionsOf(page.value).map((n) => n.id)).toEqual(['profile', 'grid']);
		expect(validateRecord(doc.site.value)).toEqual([]);
		expect(validateRecord(page.value)).toEqual([]);
	});
});
