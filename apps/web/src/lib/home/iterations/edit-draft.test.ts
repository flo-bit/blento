import { readFileSync } from 'node:fs';
import { resolveObjectURL } from 'node:buffer';
import {
	FakeRepo,
	isBlank,
	locate,
	moveNavigation,
	navPage,
	saveDocument,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { attachPhoto } from '#lib/page-blocks/story/photo.ts';
import { designs, suggested, type Choice } from '#lib/page-editor/design/catalog.ts';
import { kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { importTrial, newGuest } from '#lib/page-editor/guest.ts';
import { copyLayout, editSections, issues } from './edit-draft.ts';
import { SiteIcons } from '#lib/page-editor/site-icons.ts';
import { projectTarget } from '#lib/page-editor/cover-links.ts';
import { legacyProjects, projectPages } from './legacy-projects.fixture.ts';
import { osaka, snapshotField, snapshotOf } from '#lib/page/cards/atlas/snapshot.ts';
import { release, revive } from './revive.ts';
import { siteOf } from './preview-content.ts';
import { media } from './preview-media.ts';
import { layouts, type LayoutId } from './SwitcherLayouts.ts';

const origin = 'https://atmo.page';
const png = Uint8Array.from(
	atob(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
	),
	(c) => c.charCodeAt(0)
);
const load = async () => new Blob([png], { type: 'image/png' });
const editable = layouts.map(({ id }) => id).filter((id) => editSections(id, origin));
const make = (layout: LayoutId, choice: Choice = suggested(designs[0])) =>
	copyLayout(layout, choice, origin, load);
const open = (doc: PageDocument) =>
	new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);

describe('editable copies of the homepage', () => {
	it('covers every layout', () => {
		expect(editable).toEqual(layouts.map(({ id }) => id));
	});

	it('keeps the Canvas board and every cell through a save and reload', async () => {
		const [source] = editSections('canvas', origin)!;
		const { doc, images } = await make('canvas');
		const ed = open(revive(structuredClone(doc), images));
		const [board] = ed.content;
		expect(kindOf(board)).toBe('grid');
		expect(board.style).toMatchObject({ board: { version: 1 } });
		const cells = (node: typeof board) =>
			(node.children as (typeof board)[]).map(({ id, placement }) => ({ id, placement }));
		expect(cells(board)).toEqual(cells(source));
	});

	it.each(editable)('%s: passes a whole Kit save, with no leftover stand-ins', async (layout) => {
		const { doc, images } = await make(layout);
		expect(issues(doc)).toEqual([]);
		expect(isBlank(doc)).toBe(false);
		expect(doc.pages).toHaveLength(1);
		expect(doc.site.value.navigation ?? []).toHaveLength(0);
		expect(JSON.stringify(doc)).not.toMatch(/"(?:projectPage|itemPage|menuHeader)"/);
		expect(JSON.stringify(doc)).not.toContain('did:web:atmo.page');
		for (const name of Object.keys(media))
			expect(JSON.stringify(doc)).not.toContain(`"$link":"${name}"`);
		// One task per node that needs one, and every file of a photo.
		const nodes = doc.tasks.map((task) => `${task.page}:${task.node}`);
		for (const task of doc.tasks) expect(locate(doc, task.page, task.node)).toBeDefined();
		expect(new Set(nodes).size).toBe(nodes.length);
		const urls = doc.tasks.flatMap((task) => (task.kind === 'uploadImage' ? [task.url] : []));
		expect(new Set(urls)).toEqual(new Set(images.keys()));

		// As in guest.test.ts: the test environment's fetch does not read local files.
		const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const blob = resolveObjectURL(String(input));
			if (!blob) throw new Error('Not a local image');
			return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
		});
		onTestFinished(() => fetched.mockRestore());
		const repo = new FakeRepo(doc.did);
		const { result } = await saveDocument(repo.host(), revive(structuredClone(doc), images));
		expect(result.error).toBeUndefined();
		expect(result.simplified).toEqual([]);
		const saved = JSON.stringify(repo.get('page.atmo.page', doc.pages[0].rkey));
		for (const { rkey } of doc.pages) {
			const record = JSON.stringify(repo.get('page.atmo.page', rkey));
			expect(record).toContain('sections');
			expect(record).not.toContain('blob:');
		}
		if (layout === 'feed') {
			expect(saved).toContain('app.bsky.feed.getAuthorFeed');
			expect(saved).toContain('page.atmo.source#ownerDid');
			expect(saved).not.toMatch(/flo-bit\.dev|app\.bsky\.feed\.post|authorDid|shipcember/);
			expect(saved).not.toContain('itemPage');
		}
	});

	it('uploads the actual Osaka still separately from the photos and preserves label and location', async () => {
		const { doc, images, siteFiles } = await copyLayout(
			'grid',
			suggested(designs[0]),
			origin,
			async (url) =>
				new Blob([readFileSync(`static${new URL(url).pathname}`)], { type: 'image/webp' })
		);
		const restored = revive(structuredClone(doc), images);
		onTestFinished(() => release(restored));
		const task = restored.tasks.find((t) => t.node === 'preview-map')!;
		expect(task).toMatchObject({ kind: 'uploadImage', field: snapshotField });
		const repo = new FakeRepo(doc.did);
		const icons = new SiteIcons();
		icons.restore(siteFiles);
		const host = repo.host();
		icons.attach(host.repo);
		const ed = new EditorState(openEditor(host, restored), async () => restored);
		const map = () => ed.find('preview-map')!.node;
		const content = structuredClone(map().content);
		expect(content).toMatchObject({
			$type: 'page.atmo.content#location',
			latitude: '34.6525',
			longitude: '135.5063',
			zoom: 12
		});
		ed.setLabel(map(), 'My ride');
		expect(ed.doc.tasks).toContainEqual(task);
		const local = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const file = resolveObjectURL(String(input));
			if (!file) throw Error('Not a local image');
			return new Response(await file.arrayBuffer(), { headers: { 'Content-Type': file.type } });
		});
		onTestFinished(() => local.mockRestore());
		expect((await ed.core.save()).error).toBeFalsy();
		expect(map().content).toEqual(content);
		expect(map().label).toBe('My ride');
		expect(snapshotOf(map().style)).toMatchObject({
			key: osaka.key,
			image: { ref: { $link: osaka.cid } }
		});
		expect(repo.blobs.has(osaka.cid)).toBe(true);
		expect(ed.doc.tasks).toEqual([]);
	});

	it('Legacy Projects: navigation and each page’s own uploads survive a draft round trip', async () => {
		const { doc, images } = await make('carousel');
		legacyProjects(doc);
		const ed = open(revive(structuredClone(doc), images));
		const header = { layout: 'bar', separate: true };
		expect(ed.doc.site.value.theme).toMatchObject({ menuHeader: header });
		expect(ed.pages).toHaveLength(4);
		expect(ed.menu.map(({ label }) => label)).toEqual([
			'Projects',
			...projectPages.map((p) => p.title)
		]);
		expect(ed.menu.map((entry) => navPage(ed.doc, entry))).toEqual(ed.pages);
		for (const page of ed.pages) {
			ed.openPage(page.rkey);
			expect(ed.profile).toBeFalsy();
			expect(page.value.theme).toMatchObject({ header });
			expect(ed.pageTasks).toHaveLength(page === ed.home ? 3 : 1);
			for (const task of ed.pageTasks) {
				expect(task.kind).toBe('uploadImage');
				if (task.kind === 'uploadImage')
					expect(ed.find(task.node)?.node.content).toMatchObject({ uri: task.url });
			}
		}
	});

	it('Legacy Projects: covers follow renamed pages and keep their links on replacement', async () => {
		const { doc, images } = await make('carousel');
		legacyProjects(doc);
		const ed = open(revive(structuredClone(doc), images));
		const { cover } = projectPages[0];
		const study = ed.pages[1];
		ed.contentOnly = true;
		const split = ed.find(cover)!.parent!;
		const before = ed.pageTasks.find((t) => t.node === cover)!;
		attachPhoto(
			ed,
			{ page: ed.open, id: split.id, kind: 'split' },
			new File([png], 'replacement.png', { type: 'image/png' })
		);
		// Replacing a photo preserves the node and its link. Only this page's upload changes,
		// even though the study uses the same node ID and original object URL.
		const replacement = ed.find(split.id)!.node.children!.at(-1)!;
		expect(replacement.id).toBe(cover);
		const uploads = ed.pageTasks.filter((task) => task.node === cover);
		expect(uploads).toHaveLength(1);
		const [after] = uploads;
		if (before.kind !== 'uploadImage' || after.kind !== 'uploadImage')
			throw new Error('Missing cover upload');
		expect(after.url).not.toBe(before.url);
		expect(resolveObjectURL(after.url)).toBeTruthy();
		expect(replacement.content).toMatchObject({ uri: after.url });
		ed.undo();
		expect(ed.find(cover)!.node.content).toMatchObject({ uri: before.url });
		ed.redo();
		expect(ed.find(cover)!.node.content).toMatchObject({ uri: after.url });
		ed.openPage(study.rkey);
		expect(resolveObjectURL(before.url)).toBeTruthy();
		expect(ed.find(cover)!.node.content).toMatchObject({ uri: before.url });
		expect(ed.pageTasks).toContainEqual(
			expect.objectContaining({ kind: 'uploadImage', node: cover, url: before.url })
		);
		ed.rename(ed.page, 'New name');
		ed.setPath(ed.page, 'another-slug');
		ed.edit((draft) => moveNavigation(draft, 1, 3));
		const reopened = open(structuredClone(ed.doc));
		expect(reopened.menu[3].label).toBe('New name');
		expect(projectTarget(reopened, replacement.id)).toEqual({
			rkey: study.rkey,
			title: 'New name'
		});
		expect(issues(reopened.doc)).toEqual([]);
	});

	it('links: copies the example links without any editor call to action', async () => {
		const { doc } = await make('links');
		expect(JSON.stringify(doc)).not.toContain('/edit/try');
		expect(JSON.stringify(doc)).toContain('https://atproto.com');
		expect(doc.site.value.description).not.toContain('](');
	});

	it.each(editable)('%s: takes none of the site’s legal links along', async (layout) => {
		const { doc } = await make(layout);
		expect(JSON.stringify([doc, editSections(layout, origin)])).not.toMatch(
			/\b(privacy|terms|imprint|colophon|legal)\b/i
		);
		// Nor an empty card or section where they were.
		for (const section of open(doc).content) {
			// A text, a line or a list holds no cards of its own.
			if (section.children)
				expect(section.children.length + Number(kindOf(section) === 'divider')).toBeGreaterThan(0);
			for (const { content } of (section.children ?? []) as { content?: { text?: string } }[])
				expect(content?.text).not.toBe('');
		}
	});

	it.each(editable)('%s: opens with its own sections and can be edited', async (layout) => {
		const { doc } = await make(layout);
		const ed = open(doc);
		expect(ed.blank).toBe(false);
		expect(ed.content.map(kindOf)).toEqual(
			editSections(layout, origin)!.map((node) => kindOf(node))
		);
		ed.setSiteText('name', 'Mine');
		expect(ed.doc.site.value.name).toBe('Mine');
		ed.undo();
		expect(ed.doc.site.value.name).toBe(layout === 'blank' ? undefined : siteOf(layout).name);
	});

	it('keeps the chosen theme and mixed colors', async () => {
		const accent = { r: 12, g: 34, b: 56 };
		const design = designs[4];
		const choice: Choice = { ...suggested(design), locked: true, overrides: { accent } };
		const { doc } = await make('strip', choice);
		expect(doc.site.value.theme).toMatchObject({
			designName: design.name,
			scheme: 'auto',
			accent,
			designPalette: { customAccent: true, locked: true }
		});
	});

	it('shares no objects with the preview or another copy', async () => {
		const before = JSON.stringify(editSections('grid', origin));
		const [one, two] = [await make('grid'), await make('grid')];
		(one.doc.pages[0].value.sections as { id: string }[])[1].id = 'changed';
		expect(JSON.stringify(two.doc)).not.toContain('"changed"');
		expect(JSON.stringify(editSections('grid', origin))).toBe(before);
	});

	it('stops when a photo is missing, without leaving URLs behind', async () => {
		const revoke = vi.spyOn(URL, 'revokeObjectURL');
		let calls = 0;
		const failing = async () => {
			if (calls++) throw new Error('Photo missing');
			return load();
		};
		await expect(copyLayout('gallery', suggested(designs[0]), origin, failing)).rejects.toThrow(
			'Photo missing'
		);
		expect(revoke).toHaveBeenCalledTimes(1);
		revoke.mockRestore();
	});

	it('does not open a stored copy that lost a photo', async () => {
		const { doc } = await make('gallery');
		expect(() => revive(doc, new Map())).toThrow('Photo missing');
	});

	it('imports into an empty account and never over an existing site', async () => {
		const { doc } = await make('links');
		const empty = { ...newGuest(), did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa' };
		const draft = importTrial(doc, empty);
		expect(draft.did).toBe(empty.did);
		expect(JSON.stringify(draft)).not.toContain('did:example:');
		expect(() => importTrial(doc, { ...empty, origin: 'stored' })).toThrow();
	});
});
