import { expect, it } from 'vitest';
import { validateRecord, type PageNode } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, locate, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { leafOf } from './bridge.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { elementOf, registry } from './registry.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const ink = (x: number) => ({
	viewBox: '0 0 100 100',
	strokesJson: JSON.stringify([{ points: [[x, 50, 0.5]], size: 8 }])
});
function setup() {
	const repo = new FakeRepo(did);
	const host = { ...repo.host(), cards: registry, drafts: memoryDraftStore() };
	const open = (doc = blankDocument(did, '3lcqwrgw7yy22')) =>
		new EditorState(openEditor(host, doc), async () => doc);
	const ed = open();
	ed.start('bento');
	const add = () => {
		expect(ed.addElement(elementOf('draw')!, ink(20))).toHaveProperty('id');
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
