import { expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { validateRecord, type PageNode } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { PAGE_HOST } from '../page/context.ts';
import { cardSlot } from '../page/card.ts';
import { blockOptions } from '../page/blocks.ts';
import { sectionLook } from '../page/section-look.ts';
import { layoutCode, readLayout } from '../page/layout-link.ts';
import { appearance, boxed } from '../page-blocks/card/model.ts';
import { soloCard } from '../page-blocks/card/solo.ts';
import { kindOf, openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elementOf } from './registry.ts';
import { cardOf } from './compose.ts';
const { loadView } = await import('../atmo/view.server.ts');
const { default: Site } = await import('../atmo/view/Site.svelte');
const { default: Preview } = await import('./canvas/Preview.svelte');
const { leafOf } = await import('./bridge.ts');

vi.mock('$app/state', () => ({
	page: { data: {}, url: new URL('https://atmo.page/p/example.org'), params: {} }
}));

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function editor(host = new FakeRepo(did).host(), id = '3lcqwrgw7yy22') {
	const doc = blankDocument(did, id);
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	return ed;
}
function started() {
	const ed = editor();
	ed.start('links');
	ed.setSeveral(true);
	return ed;
}
/** What the section browser and the picker do: nothing is stored until a card is chosen. */
function add(ed: EditorState, cardType: string, settings?: Record<string, unknown>) {
	ed.slot = cardSlot(ed.open);
	const result = ed.addElement(elementOf(cardType)!, settings);
	if ('error' in result) throw new Error(result.error);
	const section = ed.find(result.id)!.parent!;
	return { id: result.id, section: section.id };
}
const cards = () => (ed: EditorState) => ed.content.filter((node) => kindOf(node) === 'card');
const guestbook = {
	uri: `at://${did}/app.bsky.feed.post/3lcqwrgw7yy22`,
	href: 'https://bsky.app/profile/example.org/post/3lcqwrgw7yy22'
};
const map = { lat: '52.5173885', lon: '13.3951309', name: 'Berlin', zoom: 11 };

it('offers every grid card and adds nothing until one is picked', () => {
	const ed = started();
	const before = ed.doc;
	ed.slot = cardSlot(ed.open);
	const offered = ed.fitting.map((entry) => entry.type.cardType);
	for (const type of ['image', 'text', 'mapLocation', 'button', 'youtubeVideo', 'guestbook'])
		expect(offered).toContain(type);
	// Cancelling the picker only clears the destination.
	ed.slot = null;
	expect(ed.doc).toBe(before);
	expect(cards()(ed)).toHaveLength(0);
	ed.slot = cardSlot(ed.open);
	expect(ed.addElement(elementOf('link')!, { href: 'not a link' })).toHaveProperty('error');
	expect(ed.doc).toBe(before);
});

it.each([
	['text', { text: '**Hello** there' }, false],
	['button', { text: 'Write', href: 'mailto:studio@example.test' }, false],
	['mapLocation', map, true],
	['youtubeVideo', { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }, true],
	['guestbook', guestbook, true]
] as const)(
	'holds one %s as a standard flow through undo, redo and save',
	async (kind, settings, box) => {
		const repo = new FakeRepo(did);
		const ed = editor(repo.host());
		ed.start('links');
		ed.setSeveral(true);
		const count = ed.content.length;
		const { id, section } = add(ed, kind, settings);
		const node = () => ed.find(section)!.node;
		expect(kindOf(node())).toBe('card');
		expect(node()).toMatchObject({
			kind: 'container',
			preset: 'card',
			layout: { $type: 'page.atmo.layout#flow' }
		});
		expect(node().children).toHaveLength(1);
		// An ordinary card: no grid cell and no role of its own.
		expect(node().children![0].placement).toBeUndefined();
		expect(ed.typeOf(node().children![0])?.cardType).toBe(kind);
		expect(soloCard(ed, node().children![0])?.boxed).toBe(box);
		expect(ed.currentId).toBe(section);
		// One step: the section never exists without its card.
		ed.undo();
		expect(ed.find(section)).toBeFalsy();
		expect(ed.content).toHaveLength(count);
		ed.redo();
		expect(ed.find(id)?.parent?.id).toBe(section);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const saved = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(saved)).toEqual([]);
		expect(JSON.stringify(saved)).toContain('"preset":"card"');
	}
);

it('replaces the card without losing it on a stale or failed choice, in one undo step', () => {
	const ed = started();
	const { id, section } = add(ed, 'text', { text: 'Keep me' });
	const node = () => ed.find(section)!.node;
	ed.setBlock(node(), { frame: 'bleed', heightPx: 480 });
	ed.setSectionLook(node(), { width: 'wide', surface: 'accent' });

	// A stale dialog: the section changed after the picker opened.
	const stale = cardSlot(ed.open, node());
	ed.setBlock(node(), { align: 'end' });
	ed.slot = stale;
	expect(ed.addElement(elementOf('mapLocation')!, map)).toEqual({
		error: 'This section changed. Choose a card again.'
	});
	expect(node().children![0].id).toBe(id);

	// An invalid choice leaves the original.
	ed.slot = cardSlot(ed.open, node());
	expect(ed.addElement(elementOf('link')!, { href: 'nope' })).toHaveProperty('error');
	expect(node().children![0].id).toBe(id);
	expect(ed.addFromUrls(['https://example.org/a', 'https://example.org/b'])).toEqual({
		error: 'A Card section holds one card. Paste one link.'
	});
	expect(node().children).toHaveLength(1);

	ed.slot = cardSlot(ed.open, node());
	const next = ed.addElement(elementOf('mapLocation')!, map);
	if ('error' in next) throw new Error(next.error);
	expect(node().children).toHaveLength(1);
	expect(ed.typeOf(node().children![0])?.cardType).toBe('mapLocation');
	// The section's own choices stay.
	expect(blockOptions(node())).toMatchObject({ frame: 'bleed', heightPx: 480, align: 'end' });
	expect(sectionLook(node())).toMatchObject({ width: 'wide', surface: 'accent' });
	expect(ed.slot).toBeNull();
	ed.undo();
	expect(node().children![0].id).toBe(id);
	expect(JSON.stringify(node())).toContain('Keep me');
	ed.redo();
	expect(ed.typeOf(node().children![0])?.cardType).toBe('mapLocation');
});

it('never swallows extra cards another app stored in the section', () => {
	const ed = started();
	const { section } = add(ed, 'text', { text: 'One' });
	const node = () => ed.find(section)!.node;
	const extra: PageNode = {
		id: 'other-app',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#text', text: 'Two' }
	};
	ed.core.run('insertNode', { page: ed.open, node: extra, parent: section });
	expect(node().children).toHaveLength(2);
	ed.slot = cardSlot(ed.open, node());
	expect(ed.addElement(elementOf('mapLocation')!, map)).toEqual({
		error: 'This section holds other content. Add a new Card section instead.'
	});
	expect(node().children).toHaveLength(2);
	// Deleting one of several keeps the section and the other.
	ed.slot = null;
	ed.remove('other-app');
	expect(node().children).toHaveLength(1);
});

it('deletes, duplicates and pastes without empty or overfull sections', async () => {
	const blobs = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(''));
	const ed = started();
	const { id, section } = add(ed, 'text', { text: 'Solo' });
	const count = ed.content.length;

	// The card is not transferable: no move, copy or duplicate inside the section.
	expect(cardOf(ed, id)).toBeUndefined();

	// Adding to the page while a Card section is current starts a grid, not a second card.
	ed.currentId = section;
	ed.slot = null;
	const other = ed.addFromUrls(['https://example.org/a', 'https://example.org/b']);
	expect(other).toHaveProperty('id');
	expect(ed.find(section)!.node.children).toHaveLength(1);
	ed.undo();
	expect(ed.content).toHaveLength(count);

	// A duplicate is a whole section with a fresh card id.
	const copy = ed.transferSection(ed.find(section)!.node)!;
	expect(copy).not.toBe(section);
	const copied = ed.find(copy)!.node;
	expect(kindOf(copied)).toBe('card');
	expect(copied.children).toHaveLength(1);
	expect(copied.children![0].id).not.toBe(id);
	expect(ed.find(section)!.node.children![0].id).toBe(id);
	ed.undo();
	expect(ed.find(copy)).toBeFalsy();

	// Deleting the only card removes its section too, and Undo restores both.
	ed.remove(id);
	expect(ed.find(section)).toBeFalsy();
	expect(ed.content).toHaveLength(count - 1);
	ed.undo();
	expect(ed.find(id)?.parent?.id).toBe(section);
	blobs.mockRestore();
});

it('keeps an uploaded image with its section through replace, duplicate and undo', () => {
	const ed = started();
	const file = new File(['image'], 'photo.png', { type: 'image/png' });
	ed.slot = cardSlot(ed.open);
	ed.addImageFile(file);
	const section = ed.content.find((node) => kindOf(node) === 'card')!.id;
	const node = () => ed.find(section)!.node;
	expect(ed.slot).toBeNull();
	expect(node().children).toHaveLength(1);
	const image = node().children![0];
	expect(ed.typeOf(image)?.cardType).toBe('image');
	expect(ed.pageTasks).toHaveLength(1);

	// Replacing the photo keeps the card, with exactly one pending upload.
	ed.addImageFile(new File(['other'], 'next.png', { type: 'image/png' }), image);
	expect(node().children![0].id).toBe(image.id);
	expect(ed.pageTasks).toHaveLength(1);

	const copy = ed.transferSection(node())!;
	expect(ed.pageTasks).toHaveLength(2);
	ed.undo();
	expect(ed.find(copy)).toBeFalsy();
	expect(ed.pageTasks).toHaveLength(1);

	// Another card drops the upload, and Undo brings it back.
	ed.slot = cardSlot(ed.open, node());
	expect(ed.addElement(elementOf('text')!, { text: 'Words' })).toHaveProperty('id');
	expect(ed.pageTasks).toHaveLength(0);
	ed.undo();
	expect(ed.pageTasks).toHaveLength(1);
	expect(node().children![0].id).toBe(image.id);
	ed.undo();
	ed.undo();
	expect(ed.find(section)).toBeFalsy();
	expect(ed.pageTasks).toHaveLength(0);
});

it('restores the section, its card and its options from a local draft', async () => {
	const host = new FakeRepo(did).host();
	host.drafts = memoryDraftStore();
	const first = editor(host);
	first.start('links');
	first.setSeveral(true);
	const { id, section } = add(first, 'mapLocation', map);
	first.setBlock(first.find(section)!.node, { height: 'tall', frame: 'clear' });
	first.setLook(first.find(id)!.node, 'standard');
	await first.core.drafts.flush();
	const next = editor(host, '3lcqwrgw7yy23');
	expect((await next.restoreDrafts()).stale).toEqual([]);
	expect(next.content).toEqual(first.content);
	const restored = next.find(section)!.node;
	expect(kindOf(restored)).toBe('card');
	expect(appearance(blockOptions(restored))).toMatchObject({ height: 'tall', frame: 'clear' });
	expect(JSON.stringify(restored)).toContain('"look":"standard"');
});

it('reads only valid options and carries them in a layout link', () => {
	expect(appearance({})).toEqual({
		height: undefined,
		custom: undefined,
		frame: 'card',
		align: 'center'
	});
	expect(appearance({ height: 'viewport', frame: 'bleed', align: 'end' })).toMatchObject({
		height: 'viewport',
		frame: 'bleed',
		align: 'end'
	});
	// A custom height wins, as whole pixels within bounds only.
	expect(appearance({ height: 'tall', heightPx: 480 })).toMatchObject({
		height: 'custom',
		custom: 480
	});
	for (const heightPx of [480.5, 20, 99999, '480', null])
		expect(appearance({ height: 'tall', heightPx })).toMatchObject({ height: 'tall' });
	expect(appearance({ height: 'url(x)', frame: '</style>', align: 'javascript:' })).toMatchObject({
		height: undefined,
		frame: 'card',
		align: 'center'
	});

	const ed = started();
	const { section } = add(ed, 'text', { text: 'Private words' });
	ed.setBlock(ed.find(section)!.node, { heightPx: 480, frame: 'bleed' });
	const code = layoutCode(ed.sections, {})!;
	const part = readLayout(code)!.parts.find((entry) => entry.kind === 'card');
	expect(part?.options).toEqual({ heightPx: 480, frame: 'bleed' });
	expect(atob(code.replaceAll('-', '+').replaceAll('_', '/'))).not.toContain('Private');
});

it('draws each card once, without a grid, in Preview and the published page', async () => {
	const repo = new FakeRepo(did);
	const ed = editor(repo.host());
	ed.start('links');
	ed.setSeveral(true);
	const text = add(ed, 'text', { text: 'Natural **words**' });
	const button = add(ed, 'button', { text: 'Write to us', href: 'mailto:studio@example.test' });
	const place = add(ed, 'mapLocation', map);
	const video = add(ed, 'youtubeVideo', { href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' });
	const book = add(ed, 'guestbook', guestbook);
	const empty = ed.addSection('links', 'card');
	ed.setBlock(ed.find(place.section)!.node, { frame: 'bleed', height: 'viewport' });
	ed.setSectionLook(ed.find(place.section)!.node, { width: 'full' });
	ed.setBlock(ed.find(video.section)!.node, { heightPx: 480, frame: 'clear' });
	ed.setBlock(ed.find(text.section)!.node, { height: 'tall', align: 'end' });
	ed.setLook(ed.find(place.id)!.node, 'standard');
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const page = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	const site = repo.records.get('page.atmo.site/self')!.value;
	vi.stubGlobal(
		'fetch',
		vi.fn(async (input: RequestInfo | URL) => {
			const request = new URL(input instanceof Request ? input.url : String(input));
			if (request.pathname.endsWith('getProfile'))
				return Response.json({ did, handle: 'alice.example.com' });
			return Response.json({ error: 'NotFound' }, { status: 404 });
		})
	);
	const { view, data } = await loadView({
		did,
		path: '/',
		base: '/p/example.org',
		loaded: {
			site: site as never,
			pages: [{ uri: `at://${did}/page.atmo.page/${ed.open}`, value: page as never }],
			migrated: false,
			todo: [],
			known: []
		}
	});
	vi.unstubAllGlobals();
	// An empty Card section draws nothing at all.
	expect(view.sections.some((node) => node.id === empty)).toBe(false);
	const flows = view.sections.filter((node) => node.type === 'flow' && node.sectionKind === 'card');
	expect(flows.map((node) => node.id)).toEqual(
		[text, button, place, video, book].map((entry) => entry.section)
	);
	for (const flow of flows) {
		if (flow.type !== 'flow') continue;
		const leaf = flow.children[0];
		if (leaf.type !== 'leaf') throw new Error('expected a card');
		const sized = !!appearance(flow.options ?? {}).height;
		expect(boxed(leaf, sized)).toBe(![text.section, button.section].includes(flow.id));
	}
	const html = render(Site, { props: { view, data } }).body;
	const context = new Map([[PAGE_HOST, { did }]]);
	const preview = ed.content
		.map(
			(section) =>
				render(Preview, {
					props: {
						section,
						phone: true,
						leaves: new Map(
							(section.children ?? []).map((child) => [
								child.id,
								leafOf(child, ed.doc, undefined, undefined)
							])
						)
					},
					context
				}).body
		)
		.join('');
	for (const output of [html, preview]) {
		expect(output.match(/data-solo/g)).toHaveLength(5);
		expect(output).toContain('Natural <strong>words</strong>');
		expect(output).toContain('Write to us');
		expect(output).toContain('mailto:studio@example.test');
		expect(output).toContain('data-frame="bleed"');
		expect(output).toContain('data-height="viewport"');
		expect(output).toContain('data-height="custom"');
		expect(output).toContain('--solo-height: 480px');
		expect(output).toContain('data-height="tall" data-align="end"');
		expect(output).not.toContain('Choose a card');
		expect(output).not.toContain('grid-card');
		for (const entry of [text, button, place, video, book])
			expect(output.split(` id="${entry.id}"`).length).toBe(2);
	}
	// Transparent uses the card's own colour: no second surface around it.
	expect(html).toMatch(/data-frame="clear"[^]*?data-card-surface="transparent"/);
});

it('falls back to a plain list in readers that do not know the preset', async () => {
	const ed = started();
	const { section } = add(ed, 'button', { text: 'Go', href: 'https://example.org' });
	const node = ed.find(section)!.node;
	// Without the preset it is exactly a one-row list section.
	const plain = { ...node, preset: 'links' };
	expect(kindOf(plain as PageNode)).toBe('links');
	expect(node.children![0]).not.toHaveProperty('style.splitSide');
});
