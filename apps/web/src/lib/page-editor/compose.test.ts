import { resolveObjectURL } from 'node:buffer';
import { it, expect, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { cellOf, contentOf, openEditor } from './document.ts';
import { cardOf, duplicateCard, transfer, destinations } from './compose.ts';
import { draftImages } from './drafts.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function fixture() {
	const repo = new FakeRepo(owner);
	const host = repo.host();
	const store = memoryDraftStore();
	const images = draftImages();
	host.drafts = {
		...store,
		set: async (key, value) => store.set(key, await images.pack(value)),
		get: async (key) => images.unpack(await store.get(key))
	};
	const open = (doc = blankDocument(owner, '3lcqwrgw7yy22')) =>
		new EditorState(openEditor(host, doc), async () => doc);
	const ed = open();
	ed.start('bento');
	return { ed, repo, open };
}

it.each(['undo', 'cancel'])('keeps a removed card after %s and a draft reload', async (action) => {
	const { ed, open } = fixture();
	ed.addFromUrl('https://example.org/studio');
	const id = ed.selected!;
	await ed.core.drafts.flush();
	if (action === 'undo') {
		ed.remove(id);
		expect(ed.find(id)).toBeUndefined();
		ed.undo();
	} else {
		const tx = ed.core.transaction();
		tx.run('removeNode', { page: ed.open, node: id });
		expect(ed.find(id)).toBeUndefined();
		await ed.core.drafts.flush();
		tx.cancel();
	}
	expect(ed.find(id)).toBeDefined();
	await ed.core.drafts.flush();
	const next = open();
	expect((await next.restoreDrafts()).stale).toEqual([]);
	expect(next.find(id)?.node).toEqual(ed.find(id)!.node);
});

it('keeps grid neighbors and both arrangements intact and rejects incompatible targets', () => {
	const { ed } = fixture();
	ed.addFromUrl('https://example.org/studio');
	const card = cardOf(ed)!;
	const original = card.node.placement;
	const id = duplicateCard(ed, card)!;
	for (const arrangement of ['default', 'wide'] as const) {
		const a = cellOf(card.node, arrangement);
		const b = cellOf(ed.find(id)!.node, arrangement);
		expect(b.x >= a.x + a.width || b.y >= a.y + a.height).toBe(true);
		expect(b.width + b.x).toBeLessThanOrEqual(8);
	}
	expect(ed.find(card.node.id)!.node.placement).toEqual(original);
	ed.undo();
	expect(ed.find(id)).toBeUndefined();
	ed.redo();
	expect(ed.find(id)).toBeDefined();
	ed.setSeveral(true);
	const section = ed.addSection('links', 'gallery');
	const current = cardOf(ed, id)!;
	expect(destinations(ed, current).some((o) => o.section === section)).toBe(false);
	const before = ed.doc;
	transfer(ed, current, { page: ed.open, section }, 'move');
	expect(ed.doc).toBe(before);
});

it('moves a pending gallery photo across layouts and pages with colliding IDs, draft restore and real Kit save', async ({
	onTestFinished
}) => {
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const blob = resolveObjectURL(String(input));
		if (!blob) throw Error('Local images only');
		return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
	});
	const { ed, repo, open } = fixture();
	const home = ed.open;
	const gallery = ed.addSection('links', 'gallery');
	const image = new File(
		[
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		],
		'pixel.png',
		{ type: 'image/png' }
	);
	ed.addImageFile(image);
	const id = ed.selected!;
	const frame = { x: 100, y: 300, zoom: 175, ratio: 'original' as const };
	ed.setImageFrame(ed.find(id)!.node, frame);
	ed.setLabel(ed.find(id)!.node, 'First light');
	const urls = new Set<string>();
	onTestFinished(() => {
		fetch.mockRestore();
		for (const url of urls) URL.revokeObjectURL(url);
	});
	for (const t of ed.doc.tasks) if (t.kind === 'uploadImage') urls.add(t.url);
	const current = ed.find(id)!.node;
	expect(ed.editCard(current, { ...ed.settingsOf(current), alt: 'An orange sun' })).toBeUndefined();
	const original = cardOf(ed, id)!;
	expect(original.source).toBe(gallery);
	const next = ed.addPage('Archive')!;
	const list = ed.addSection('links');
	const target = { page: next, section: list };
	expect(transfer(ed, original, target, 'copy')).toBe(id);
	expect(ed.pageTasks).toMatchObject([{ node: id, page: ed.page.key ?? next }]);
	ed.openPage(home);
	const moved = transfer(ed, cardOf(ed, id)!, target, 'move')!;
	expect(moved).not.toBe(id);
	expect(ed.find(id)).toBeUndefined();
	expect(ed.pageTasks).toHaveLength(0);
	ed.undo();
	expect(ed.pageTasks).toHaveLength(1);
	expect(
		contentOf(ed.pages.find((p) => p.rkey === next)).find((s) => s.id === list)!.children
	).toHaveLength(1);
	ed.redo();
	ed.openPage(next);
	expect(ed.pageTasks.map((t) => t.node).sort()).toEqual([id, moved].sort());
	const linked = ed.find(id)!.node;
	expect(
		ed.editCard(linked, { ...ed.settingsOf(linked), href: 'https://example.org/light' })
	).toBeUndefined();
	const grid = ed.addSection('grid');
	expect(transfer(ed, cardOf(ed, moved)!, { page: next, section: grid }, 'move')).toBe(moved);
	expect(ed.find(moved)!.node).toMatchObject({
		label: 'First light',
		style: { imageFrame: frame },
		placement: { $type: 'page.atmo.placement#gridCell' }
	});
	await ed.core.drafts.flush();
	const restored = open();
	expect((await restored.restoreDrafts()).stale).toEqual([]);
	restored.openPage(next);
	expect(restored.pageTasks).toHaveLength(2);
	for (const t of restored.pageTasks) if (t.kind === 'uploadImage') urls.add(t.url);
	await restored.core.refreshWritable();
	expect((await restored.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${next}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	expect(JSON.stringify(record)).not.toContain('blob:');
	expect(JSON.stringify(record)).toContain('First light');
	expect(JSON.stringify(record)).toContain('An orange sun');
	expect(JSON.stringify(record)).toContain('https://example.org/light');
	expect(restored.find(moved)!.node.content?.$type).toBe('page.atmo.content#image');
	// Uploads replace local URLs with blobs. Reopening must not offer that saved draft again.
	const published = open(restored.doc);
	expect(await published.restoreDrafts()).toEqual({ applied: [], stale: [] });
	const back = transfer(restored, cardOf(restored, id)!, { page: home, section: gallery }, 'copy');
	expect(back).toBeDefined();
	restored.openPage(home);
	expect(restored.settingsOf(restored.find(back!)!.node)).toMatchObject({
		href: 'https://example.org/light',
		alt: 'An orange sun'
	});
});
