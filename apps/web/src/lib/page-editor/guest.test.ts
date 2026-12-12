import { describe, expect, it, vi } from 'vitest';
import { resolveObjectURL } from 'node:buffer';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { kindOf, openEditor } from './document.ts';
import { importTrial, newGuest } from './guest.ts';
import { profileLinks } from './starter.ts';
import { draftImages } from './drafts.ts';
import { SiteIcons, iconCid } from './site-icons.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function editor(doc = newGuest()) {
	return new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
}
describe('Getting started', () => {
	it('only offers usable profile links, and never duplicates them', () => {
		expect(profileLinks(undefined, 'No links')).toEqual([]);
		expect(profileLinks('handle.invalid', 'https://me:password@example.org')).toEqual([]);
		expect(profileLinks('flo.example', 'See https://example.org. https://example.org/')).toEqual([
			'https://bsky.app/profile/flo.example',
			'https://example.org/'
		]);
	});
	it('starts Links in a column and opts in to a real profile link', () => {
		const ed = editor();
		ed.start('links', 'pink', ['https://example.org']);
		expect(ed.content.map(kindOf)).toEqual(['links']);
		expect(ed.content[0].children).toHaveLength(1);
		expect(ed.several).toBe(false);
	});
	it('does not turn a missing or invalid link into a text card', () => {
		const ed = editor();
		ed.start('links');
		const link = ed.fitting.find((e) => e.type.cardType === 'link')!;
		expect(ed.addElement(link)).toHaveProperty('error');
		expect(ed.addElement(link, { href: 'bad address' })).toHaveProperty('error');
		expect(ed.section?.children ?? []).toHaveLength(0);
	});
	it('restores a local image in both the signed-in replay log and the page, then publishes the image', async ({
		onTestFinished
	}) => {
		const blobs = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const blob = resolveObjectURL(String(input));
			if (!blob) throw new Error('Not a local image');
			return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
		});
		onTestFinished(() => {
			blobs.mockRestore();
		});
		const source = editor();
		source.start('links');
		const file = new File(
			[
				Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
					'base64'
				)
			],
			'pixel.png',
			{ type: 'image/png' }
		);
		source.addImageFile(file);
		source.setLayout(source.content[0], 'grid');
		source.setLayout(source.content[0], 'links');
		const first = source.doc.tasks[0];
		if (first?.kind !== 'uploadImage') throw new Error('missing image');
		const record = await draftImages().pack({
			value: source.doc,
			calls: [{ args: { tasks: source.doc.tasks } }]
		});
		URL.revokeObjectURL(first.url);
		const reader = draftImages();
		const restored = reader.unpack(structuredClone(record));
		const url = restored.calls[0].args.tasks[0].url;
		expect(url).not.toBe(first.url);
		expect(restored.value.tasks[0].url).toBe(url);
		expect(JSON.stringify(restored)).not.toContain(first.url);
		expect(reader.unpack(structuredClone(record))).toEqual(restored);
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const target = new EditorState(openEditor(repo.host(), blank), async () => blank);
		const draft = importTrial(restored.value, blank);
		target.edit((current) => {
			current.site = draft.site;
			current.pages = draft.pages;
			current.tasks = draft.tasks;
		});
		await target.core.refreshWritable();
		expect((await target.core.save()).error).toBeFalsy();
		const stored = JSON.stringify([...repo.records.values()]);
		expect(stored).toContain('page.atmo.content#image');
		expect(stored).not.toContain('blob:');
		URL.revokeObjectURL(url);
	});
	it('restores an imported site before first publish even when the server assigns a new home ID', async () => {
		const guest = editor();
		guest.start('multipage');
		guest.addFromUrl('https://example.org/hello');
		const host = new FakeRepo(owner).host();
		host.drafts = memoryDraftStore();
		const open = (id: string) => {
			const doc = blankDocument(owner, id);
			return new EditorState(openEditor(host, doc), async () => doc);
		};
		const first = open('3lcqwrgw7yy22');
		const trial = importTrial(guest.doc, first.doc);
		first.edit((d) => {
			d.site = trial.site;
			d.pages = trial.pages;
			d.tasks = trial.tasks;
		});
		await first.core.drafts.flush();
		const next = open('3lcqwrgw7yy23');
		expect((await next.restoreDrafts()).stale).toEqual([]);
		expect(next.open).toBe(first.open);
		expect(next.doc.site.value.home).toBe(first.doc.site.value.home);
		expect(next.pages).toHaveLength(2);
		expect(next.content).toEqual(first.content);
		expect(JSON.stringify(next.content)).toContain('example.org/hello');
	});
	it('keeps the guest site picture through import, without uploading before Publish', async () => {
		const guest = editor();
		guest.start('bento');
		const file = new Blob(
			[
				Buffer.from(
					'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
					'base64'
				)
			],
			{ type: 'image/png' }
		);
		const local = new SiteIcons();
		const image = await local.add(file);
		expect(
			guest.edit((draft) => {
				draft.site.value.icon = { image };
			})
		).toBe(true);
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const icons = new SiteIcons();
		await icons.add(structuredClone(local.file(guest.doc.site.value)!));
		const host = repo.host();
		icons.attach(host.repo);
		const target = new EditorState(openEditor(host, blank), async () => blank);
		const draft = importTrial(guest.doc, blank);
		expect(
			target.edit((current) => {
				current.site = draft.site;
				current.pages = draft.pages;
			})
		).toBe(true);
		expect(iconCid(target.doc.site.value)).toBe(image.ref.$link);
		expect(repo.blobs.size).toBe(0);
		await target.core.refreshWritable();
		expect((await target.core.save()).error).toBeFalsy();
		expect(repo.blobs.has(image.ref.$link)).toBe(true);
		expect(iconCid(repo.records.get('page.atmo.site/self')?.value)).toBe(image.ref.$link);
	});
	it('does not silently add a second section to a simple posts page', () => {
		const ed = editor();
		ed.start('posts');
		expect(ed.addFromUrl('https://example.org')).toHaveProperty('error');
		expect(ed.content).toHaveLength(1);
		ed.setSeveral(true);
		ed.addFromUrl('https://example.org');
		expect(ed.content).toHaveLength(2);
		ed.setSeveral(false);
		expect(ed.several).toBe(true);
	});
	it('starts Sections in advanced mode with text and a grid', () => {
		const ed = editor();
		ed.start('sections');
		expect(ed.content.map(kindOf)).toEqual(['text', 'grid']);
		expect(ed.several).toBe(true);
	});
	it('imports into an empty editor, then publishes only on request to the new owner', async () => {
		const source = editor();
		source.start('multipage');
		source.setSiteText('name', 'Sample');
		source.addFromUrl('https://example.org');
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const target = new EditorState(openEditor(repo.host(), blank), async () => blank);
		const draft = importTrial(source.doc, target.doc);
		expect(
			target.edit((current) => {
				current.site = draft.site;
				current.pages = draft.pages;
				current.tasks = draft.tasks;
			})
		).toBe(true);
		expect(target.doc.site.value.home).toBe(`at://${owner}/page.atmo.page/3lcqwrgw7yy22`);
		expect(target.doc.site.value.name).toBe('Sample');
		expect(target.content[0].children).toHaveLength(1);
		expect(target.pages).toHaveLength(2);
		expect(target.menu).toHaveLength(2);
		expect(JSON.stringify(target.doc)).not.toContain('did:example:');
		expect(source.doc.did).not.toBe(owner);
		expect(target.doc.site.cid).toBeNull();
		expect(() => importTrial(source.doc, target.doc)).toThrow();
		target.undo();
		expect(target.blank).toBe(true);
		target.redo();
		expect(repo.records.size).toBe(0);
		await target.core.refreshWritable();
		expect((await target.core.save()).error).toBeFalsy();
		expect(repo.records.size).toBe(3);
		expect(JSON.stringify([...repo.records.values()])).not.toContain('did:example:');
	});
});
