import { expect, it } from 'vitest';
import { validateRecord, type PageNode } from '@atmo-dev/kit/page';
import {
	blankDocument,
	FakeRepo,
	locate,
	memoryDraftStore,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import { leafOf } from './bridge.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elementOf, registry } from './registry.ts';
import { importTrial, newGuest } from './guest.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const ink = (x: number) => ({
	viewBox: '0 0 100 100',
	strokesJson: JSON.stringify([{ points: [[x, 50, 0.5]], size: 8 }])
});
function setup(initial?: PageDocument) {
	const repo = new FakeRepo(did);
	const host = { ...repo.host(), cards: registry, drafts: memoryDraftStore() };
	const open = (doc = blankDocument(did, '3lcqwrgw7yy22')) =>
		new EditorState(openEditor(host, doc), async () => doc);
	const ed = open(initial);
	ed.start('bento');
	const add = (x = 20) => {
		expect(ed.addElement(elementOf('draw')!, ink(x))).toHaveProperty('id');
		return ed.selected!;
	};
	return { repo, ed, open, add };
}

function drawing(ed: EditorState, id: string) {
	const node = ed.find(id)!.node;
	const tasks = ed.pageTasks.filter((t) => t.kind === 'uploadDrawing').filter((t) => t.node === id);
	expect(tasks).toHaveLength(1);
	const [task] = tasks;
	expect(node.content).toMatchObject({ image: { ref: { $link: task.cid } } });
	expect(leafOf(node, ed.doc, undefined, undefined)?.body).toMatchObject({
		src: `data:image/svg+xml,${encodeURIComponent(task.svg)}`
	});
	return task;
}

it('replaces only the chosen drawing, including its upload, in one undo step per edit', async () => {
	const { repo, ed, open, add } = setup();
	const id = add();
	const sibling = add();
	const node = () => ed.find(id)!.node;
	const original = drawing(ed, id);
	const other = drawing(ed, sibling);
	expect(ed.editCard(node(), ink(40))).toBeUndefined();
	const middle = drawing(ed, id);
	expect(middle.cid).not.toBe(original.cid);
	expect(ed.editCard(node(), ink(80))).toBeUndefined();
	const latest = drawing(ed, id);
	expect(latest.cid).not.toBe(middle.cid);
	ed.undo();
	expect(drawing(ed, id)).toEqual(middle);
	ed.undo();
	expect(drawing(ed, id)).toEqual(original);
	ed.redo();
	ed.redo();
	expect(drawing(ed, sibling)).toEqual(other);
	await ed.core.drafts.flush();
	const loaded = open();
	expect((await loaded.restoreDrafts()).stale).toEqual([]);
	expect(drawing(loaded, id)).toEqual(latest);
	await loaded.core.refreshWritable();
	expect((await loaded.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${loaded.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	const saved = (record as { sections: PageNode[] }).sections
		.flatMap((s) => s.children ?? [])
		.find((n) => n.id === id)!;
	expect(saved.content).toEqual(node().content);
	expect(new TextDecoder().decode(repo.blobs.get(latest.cid)!.bytes)).toBe(latest.svg);
	expect(repo.blobs.has(middle.cid)).toBe(false);
	expect(leafOf(saved, loaded.doc, undefined, 'https://pds.example')?.body).toMatchObject({
		src: expect.stringContaining(`cid=${latest.cid}`)
	});
});

it('keeps metadata and unrelated uploads when replacing a stored drawing', () => {
	const { ed, open, add } = setup();
	const id = add();
	const doc = structuredClone(ed.doc);
	const original = drawing(ed, id);
	const icon = {
		kind: 'uploadImage' as const,
		page: original.page,
		node: id,
		field: 'fallback.icon',
		url: 'https://example.com/icon.png'
	};
	doc.tasks = [icon];
	const stored = locate(doc, ed.open, id)!.node;
	stored.label = 'Sketch';
	Object.assign(stored.content!, { alt: 'A dot' });
	Object.assign(stored.presentation!, { extra: true });
	const loaded = open(doc);
	const node = () => loaded.find(id)!.node;
	expect(loaded.editCard(node(), ink(70))).toBeUndefined();
	expect(drawing(loaded, id).cid).not.toBe(original.cid);
	expect(node()).toMatchObject({
		label: stored.label,
		placement: stored.placement,
		content: { alt: 'A dot' },
		presentation: stored.presentation
	});
	expect(loaded.doc.tasks).toContainEqual(icon);
	loaded.undo();
	expect(node()).toEqual(stored);
	expect(loaded.doc.tasks).toEqual([icon]);
});

it('opens an old multi-upload draft with the SVG referenced by the node, not the first task', () => {
	const { ed, open, add } = setup();
	const id = add();
	const old = drawing(ed, id);
	ed.editCard(ed.find(id)!.node, ink(80));
	const latest = drawing(ed, id);
	const draft = structuredClone(ed.doc);
	draft.tasks.unshift(old);
	const loaded = open(draft);
	expect(drawing(loaded, id)).toEqual(latest);
	expect(draft.tasks).toHaveLength(2);
});

// Before replacements used replaceNode, signed-in drafts recorded a generic editCard.
// Replaying it queues a second SVG without removing the one from the insert.
function oldReplacement(ed: EditorState, id: string) {
	const old = drawing(ed, id);
	ed.core.run('editCard', { page: ed.open, node: id, settings: ink(80) });
	const uploads = ed.pageTasks
		.filter((t) => t.kind === 'uploadDrawing')
		.filter((t) => t.node === id);
	expect(uploads).toHaveLength(2);
	const latest = uploads[1];
	expect(ed.find(id)!.node.content).toMatchObject({ image: { ref: { $link: latest.cid } } });
	return { old, latest };
}

it.each(['signed-in replay', 'published replay', 'guest import', 'reapply'] as const)(
	'recovers the referenced SVG in the same history entry on %s and saves only current bytes',
	async (path) => {
		const { repo, ed, open, add } = setup(path === 'guest import' ? newGuest() : undefined);
		if (path === 'published replay') {
			await ed.core.refreshWritable();
			expect((await ed.core.save()).error).toBeFalsy();
		}
		const loaded = open(path === 'published replay' ? ed.doc : undefined);
		const id = add();
		const sibling = add(45);
		const other = drawing(ed, sibling);
		const { old, latest } = oldReplacement(ed, id);
		const before = structuredClone(ed.doc);
		if (path !== 'guest import') {
			await ed.core.drafts.flush();
			if (path === 'reapply') {
				loaded.stale = await loaded.core.drafts.list();
				await loaded.reapply();
			} else expect((await loaded.restoreDrafts()).stale).toEqual([]);
		} else {
			const draft = importTrial(ed.doc, loaded.doc);
			expect(
				loaded.edit((d) => {
					d.site = draft.site;
					d.pages = draft.pages;
					d.tasks = draft.tasks;
				})
			).toBe(true);
		}
		expect(ed.doc).toEqual(before);
		expect(drawing(loaded, id)).toEqual({ ...latest, page: loaded.open });
		expect(drawing(loaded, sibling)).toEqual({ ...other, page: loaded.open });
		expect(loaded.snap.dirty).toBe(true);
		expect(repo.blobs.size).toBe(0);
		loaded.undo();
		expect(loaded.find(id)).toBeUndefined();
		expect(loaded.doc.tasks).toEqual([]);
		loaded.redo();
		expect(drawing(loaded, id)).toEqual({ ...latest, page: loaded.open });
		expect(drawing(loaded, sibling)).toEqual({ ...other, page: loaded.open });
		await loaded.reload();
		expect(loaded.stale).toEqual([]);
		expect(drawing(loaded, id)).toEqual({ ...latest, page: loaded.open });
		await loaded.core.refreshWritable();
		expect((await loaded.core.save()).error).toBeFalsy();
		expect(repo.blobs.has(old.cid)).toBe(false);
		for (const upload of [latest, other]) {
			expect(new TextDecoder().decode(repo.blobs.get(upload.cid)!.bytes)).toBe(upload.svg);
		}
		expect(loaded.doc.tasks).toEqual([]);
		expect(loaded.snap.dirty).toBe(false);
		const record = repo.records.get(`page.atmo.page/${loaded.open}`)!.value;
		expect(validateRecord(record)).toEqual([]);
		expect(JSON.stringify(record)).toContain(latest.cid);
		expect(JSON.stringify(record)).not.toContain(old.cid);
	}
);

it('keeps a referenced earlier drawing and unrelated uploads on the same node', () => {
	const { ed, open, add } = setup();
	const id = add();
	const { old } = oldReplacement(ed, id);
	ed.core.run('editCard', { page: ed.open, node: id, settings: ink(20) });
	const icon = {
		kind: 'uploadImage' as const,
		page: ed.open,
		node: id,
		field: 'fallback.icon',
		url: 'blob:local'
	};
	const doc = { ...ed.doc, tasks: [...ed.doc.tasks, icon] };
	const loaded = open(doc);
	expect(drawing(loaded, id)).toEqual(old);
	expect(loaded.doc.tasks).toContainEqual(icon);
	expect(doc.tasks).toHaveLength(3);
});

it('leaves ambiguous queues intact when a CID is missing or disagrees with the SVG bytes', () => {
	const { ed, open, add } = setup();
	const id = add();
	const { old, latest } = oldReplacement(ed, id);
	for (const tasks of [
		[old, { ...latest, cid: old.cid }],
		[old, { ...latest, svg: old.svg }],
		[old, latest, { ...latest, svg: old.svg }],
		[old, { ...latest, field: 'fallback.image' }],
		[old, { ...latest, page: 'another' }]
	]) {
		const doc = { ...ed.doc, tasks };
		expect(open(doc).doc.tasks).toEqual(tasks);
	}
});
