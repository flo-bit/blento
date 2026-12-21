import { describe, expect, it, vi } from 'vitest';
import { resolveObjectURL } from 'node:buffer';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { leafOf } from './bridge.ts';
import { cellOf, kindOf, openEditor } from './document.ts';
import { importTrial, newGuest, readTrial, trialWriter } from './guest.ts';
import { profileLinks } from './starter.ts';
import { elementOf } from './registry.ts';
import { cardSlot } from '../page/card.ts';
import { legacySheet } from './sticker-sheet.fixture.ts';
import { draftImages } from './drafts.ts';
import { SiteIcons, iconCid } from './site-icons.ts';
import { isSocialGroup, readSocial } from '../page/social.ts';
import { centered, readFrame, panFrame } from '../page/image-frame.ts';
import { bridgeCards } from '../page/bridge/cards.ts';
import { sectionLook } from '../page/section-look.ts';
import { detectPlatform, platformsData } from '../page/platforms.ts';
import { pageSections, leaves } from '../page/layout.ts';
import type { AnyNode } from '../page/bridge/item.ts';
import { createCardRegistry } from '../page/registry.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function editor(doc = newGuest()) {
	return new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
}
describe('Guest draft revisions', () => {
	it('opens a legacy draft without rewriting it, then advances the revision only on commit', async () => {
		const initial = { doc: newGuest() };
		const change = vi.fn<NonNullable<Parameters<typeof trialWriter>[1]>>().mockResolvedValue(true);
		const writer = trialWriter(initial, change);
		expect(await writer.write(initial.doc)).toBe(true);
		expect(change).not.toHaveBeenCalled();
		const ed = editor(initial.doc);
		ed.start('links');
		const started = ed.doc;
		await writer.write(started);
		expect(change.mock.calls[0][0]).toBe('legacy');
		const revision = change.mock.calls[0][1]!.revision;
		expect(revision).toBeTruthy();
		ed.undo();
		ed.redo();
		await writer.write(ed.doc);
		await writer.check();
		expect(change.mock.calls[1][0]).toBe(revision);
	});
	it('coalesces rapid edits and serializes the next write behind a pending commit', async () => {
		const first = Promise.withResolvers<boolean>();
		const change = vi
			.fn<NonNullable<Parameters<typeof trialWriter>[1]>>()
			.mockReturnValueOnce(first.promise)
			.mockResolvedValue(true);
		const writer = trialWriter(undefined, change);
		const ed = editor();
		ed.start('links');
		const started = writer.write(ed.doc);
		await Promise.resolve();
		ed.setSiteText('name', 'N');
		const old = writer.write(ed.doc);
		ed.setSiteText('name', 'New');
		const latest = writer.write(ed.doc);
		expect(change).toHaveBeenCalledTimes(1);
		first.resolve(true);
		expect(await Promise.all([started, old, latest])).toEqual([true, undefined, true]);
		expect(change).toHaveBeenCalledTimes(2);
		expect(change.mock.calls[0][0]).toBeUndefined();
		expect(change.mock.calls[1][0]).toBe(change.mock.calls[0][1]!.revision);
		expect(change.mock.calls[1][1]!.doc).toBe(ed.doc);
	});
	it('replaces only the committed draft and never gives the old editor the new revision', async () => {
		const commit = Promise.withResolvers<boolean>();
		const change = vi
			.fn<NonNullable<Parameters<typeof trialWriter>[1]>>()
			.mockReturnValueOnce(commit.promise)
			.mockResolvedValueOnce(true)
			.mockResolvedValue(false);
		const writer = trialWriter(undefined, change);
		const pending = writer.write(newGuest());
		await Promise.resolve();
		const copy = {
			doc: newGuest(),
			images: new Map([['blob:photo', new Blob(['image'])]]),
			siteFiles: [new ArrayBuffer(8)]
		};
		const current = () => true;
		const switching = writer.replace(copy, current);
		const late = writer.write(newGuest());
		await Promise.resolve();
		expect(change).toHaveBeenCalledTimes(1);
		commit.resolve(true);
		expect(await Promise.all([pending, switching, late])).toEqual([true, true, false]);
		const revision = change.mock.calls[0][1]!.revision;
		expect(change.mock.calls[1]).toEqual([
			revision,
			{ ...copy, revision: expect.any(String) },
			current
		]);
		expect(change.mock.calls[1][1]!.revision).not.toBe(revision);
		expect(change.mock.calls[2][0]).toBe(revision);
	});
	it('reads stored photos into blobs of their own, so a later save cannot break them', async () => {
		// Firefox backs a stored Blob by the IndexedDB record that the next autosave replaces.
		const stored = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });
		const doc = newGuest();
		const page = doc.pages[0].rkey;
		const old = 'blob:http://127.0.0.1/old';
		doc.tasks = [
			{ kind: 'uploadImage', page, node: 'a', field: 'content.image', url: old },
			{ kind: 'uploadImage', page, node: 'b', field: 'content.image', url: old }
		] as typeof doc.tasks;
		const saved = { doc, images: new Map([[old, stored]]), revision: 'r1' };
		const request = <T>(result: T) => {
			const r = { result } as { result: T; onsuccess?: () => void };
			queueMicrotask(() => r.onsuccess?.());
			return r;
		};
		const tx: { oncomplete?: () => void; objectStore: () => unknown } = {
			objectStore: () => ({
				get: () => {
					const r = request(saved);
					// Completes after the read's handler has run.
					queueMicrotask(() => tx.oncomplete?.());
					return r;
				}
			})
		};
		vi.stubGlobal('indexedDB', {
			open: () => request({ transaction: () => tx, close() {} })
		});
		const create = vi.spyOn(URL, 'createObjectURL');
		try {
			expect(await readTrial('draft', 'older')).toBeUndefined();
			expect(create).not.toHaveBeenCalled();
			const trial = (await readTrial('draft', 'r1'))!;
			const blobs = create.mock.calls.map(([blob]) => blob as Blob);
			expect(blobs).toHaveLength(2);
			expect(blobs).not.toContain(stored);
			expect(blobs[0]).toBe(blobs[1]);
			expect(blobs[0].type).toBe('image/webp');
			expect([...new Uint8Array(await blobs[0].arrayBuffer())]).toEqual([1, 2, 3]);
			for (const task of trial.doc.tasks as { url: string }[]) URL.revokeObjectURL(task.url);
		} finally {
			create.mockRestore();
			vi.unstubAllGlobals();
		}
	});
	it('never adopts a conflicting revision for later edits, handoff or discard', async () => {
		const change = vi.fn<NonNullable<Parameters<typeof trialWriter>[1]>>().mockResolvedValue(false);
		const writer = trialWriter({ doc: newGuest(), revision: 'original' }, change);
		expect(await writer.write(newGuest())).toBe(false);
		expect(await writer.check()).toBe(false);
		expect(await writer.discard()).toBe(false);
		expect(change.mock.calls.map(([revision]) => revision)).toEqual([
			'original',
			'original',
			'original'
		]);
	});
});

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
		expect(ed.profileOf(ed.page)).toBe('top');
		expect(ed.content[0].children).toHaveLength(1);
		expect(ed.several).toBe(false);
	});
	it('moves the default side profile above a List in the same undo step', () => {
		const ed = editor();
		ed.start('blank');
		expect(ed.profileOf(ed.page)).toBe('side');
		ed.addSection('links');
		expect(ed.profileOf(ed.page)).toBe('top');
		ed.undo();
		expect(ed.content).toHaveLength(0);
		expect(ed.profileOf(ed.page)).toBe('side');
		ed.redo();
		ed.setLayout(ed.content[0], 'grid');
		expect(ed.profileOf(ed.page)).toBe('side');
		ed.setLayout(ed.content[0], 'links');
		expect(ed.profileOf(ed.page)).toBe('top');
		ed.undo();
		expect(kindOf(ed.content[0])).toBe('grid');
		expect(ed.profileOf(ed.page)).toBe('side');
	});
	it('keeps an explicit header in place when switching layout', () => {
		const ed = editor();
		ed.start('bento');
		ed.edit((draft) => {
			draft.pages[0].value.theme = { header: { layout: 'rail' } };
		});
		ed.addSection('links');
		expect(ed.profileOf(ed.page)).toBe('side');
		expect(ed.page.value.theme).toMatchObject({ header: { layout: 'rail' } });
	});
	it('only renames this site’s own menu entries, not external links sharing a page key', () => {
		const ed = editor();
		ed.start('bento');
		const external = { label: 'Elsewhere', uri: `https://example.org/${ed.page.rkey}` };
		ed.edit((draft) => {
			draft.site.value.navigation = [external];
		});
		expect(ed.inMenu(ed.page)).toBe(false);
		ed.setInMenu(ed.page, true);
		ed.rename(ed.page, 'Welcome');
		expect(ed.menu).toEqual([
			external,
			{ label: 'Welcome', uri: `at://${ed.did}/page.atmo.page/${ed.page.rkey}` }
		]);
	});
	it('respects manual profile choices and leaves mixed pages alone', () => {
		const ed = editor();
		ed.start('bento', 'pink', ['https://example.org']);
		ed.setLayout(ed.content[0], 'links');
		expect(ed.profileOf(ed.page)).toBe('top');
		ed.setProfile(ed.page, 'side');
		ed.setLayout(ed.content[0], 'grid');
		ed.setLayout(ed.content[0], 'links');
		expect(ed.profileOf(ed.page)).toBe('side');
		ed.setProfile(ed.page, 'none');
		ed.setLayout(ed.content[0], 'grid');
		expect(ed.profileOf(ed.page)).toBe('none');
		const mixed = editor();
		mixed.start('bento', 'pink', ['https://example.org']);
		mixed.addSection('links');
		expect(mixed.profileOf(mixed.page)).toBe('side');
	});
	it('only offers to undo a removal until the next edit', () => {
		const ed = editor();
		ed.start('links', 'pink', ['https://example.org']);
		const link = ed.content[0].children![0];
		ed.remove(link.id);
		expect(ed.note?.action?.label).toBe('Undo');
		ed.runNoteAction();
		expect(ed.find(link.id)?.node).toEqual(link);
		ed.remove(link.id);
		ed.addFromUrl('https://example.org/next');
		expect(ed.note?.action).toBeUndefined();
	});
	it('does not turn a missing or invalid link into a text card', () => {
		const ed = editor();
		ed.start('links');
		const link = ed.fitting.find((e) => e.type.cardType === 'link')!;
		expect(ed.addElement(link)).toHaveProperty('error');
		expect(ed.addElement(link, { href: 'bad address' })).toHaveProperty('error');
		expect(ed.section?.children ?? []).toHaveLength(0);
	});
	it('bounds image framing to the visible area and ignores invalid stored values', () => {
		const plain = { ...centered, ratio: 'original' as const };
		expect(readFrame({ imageFrame: { ratio: '__proto__', x: -1, y: 1.5, zoom: '500%' } })).toEqual(
			plain
		);
		expect(panFrame(plain, 2, 200, 200, 1000, -1000)).toEqual({ ...plain, x: 0 });
		expect(panFrame(plain, 0.5, 200, 200, -1000, -50)).toEqual({ ...plain, y: 750 });
		expect(panFrame({ ...plain, zoom: 200 }, 2, 200, 200, -60, 50)).toMatchObject({
			x: 600,
			y: 250
		});
	});
	it('keeps link icons and previews through background, title, layout and publication changes', async () => {
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		ed.start('links', 'pink', ['https://example.org']);
		const image =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
		const link = () => ed.content[0].children![0];
		const change = (patch: Record<string, unknown>) => {
			expect(ed.editCard(link(), { ...ed.settingsOf(link()), ...patch })).toBeUndefined();
		};
		ed.setCardColor(link(), 'blue');
		change({ favicon: image, title: 'Studio', description: 'Art' });
		ed.setLayout(ed.content[0], 'grid');
		change({ image, showBackgroundImage: true });
		const crop = { ratio: 'original' as const, zoom: 182, x: 100, y: 300 };
		ed.setImageFrame(link(), crop);
		change({ title: 'My studio' });
		change({ showBackgroundImage: false });
		ed.setLayout(ed.content[0], 'links');
		expect(ed.settingsOf(link())).toMatchObject({
			favicon: image,
			image,
			title: 'My studio',
			description: 'Art'
		});
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		expect(link().style).toMatchObject({
			surface: 'accent',
			color: { name: 'blue' },
			imageFrame: crop
		});
		expect(link().content).toMatchObject({
			icon: { image: { $type: 'blob' } },
			image: { image: { $type: 'blob' } }
		});
		expect(JSON.stringify([...repo.records.values()])).not.toContain('data:image');
	});
	it('restores and publishes local images, a linked replacement and a reordered social icon', async ({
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
		const image = source.selectedNode!;
		const edit = { ...source.settingsOf(image), alt: 'A pixel', href: 'https://example.org/pixel' };
		expect(source.editCard(image, edit)).toBeUndefined();
		const crop = { ratio: 'portrait' as const, zoom: 194, x: 543, y: 230 };
		const photo = () => source.find(image.id)!.node;
		source.setImageFrame(photo(), crop);
		source.addImageFile(file, photo());
		expect(readFrame(photo().style)).toEqual({ ...centered, ratio: 'portrait' });
		source.undo();
		expect(readFrame(photo().style)).toEqual(crop);
		source.redo();
		source.setImageFrame(photo(), crop);
		expect(source.settingsOf(source.find(image.id)!.node)).toMatchObject({
			alt: edit.alt,
			href: edit.href
		});
		source.saveSocial({
			align: 'center',
			verticalAlign: 'center',
			links: [
				{ href: 'https://github.com/example', platform: 'github' },
				{ href: 'https://example.org/custom', platform: 'link' }
			]
		});
		const social = source.selectedNode!;
		const current = () => source.find(social.id)!.node;
		expect(
			source.saveSocial(readSocial(social), social, { index: 1, image: file })
		).toBeUndefined();
		const group = readSocial(current());
		group.links.reverse();
		expect(source.saveSocial(group, current())).toBeUndefined();
		expect(source.doc.tasks).toContainEqual(
			expect.objectContaining({ node: group.links[0].id, field: 'content.icon' })
		);
		expect(source.saveSocial(group, current(), { index: 0, image: null })).toBeUndefined();
		expect(source.doc.tasks).toHaveLength(1);
		source.undo();
		expect(source.doc.tasks).toHaveLength(2);
		source.addImageFile(file);
		const unlinked = source.selectedNode!;
		source.setImageFrame(unlinked, { ...crop, ratio: 'banner' });
		source.setLayout(source.content[0], 'grid');
		source.setLayout(source.content[0], 'links');
		const first = source.doc.tasks[0];
		if (first?.kind !== 'uploadImage') throw new Error('missing image');
		const record = await draftImages().pack({
			value: source.doc,
			calls: [{ args: { tasks: source.doc.tasks } }]
		});
		for (const task of source.doc.tasks)
			if (task.kind === 'uploadImage') URL.revokeObjectURL(task.url);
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
		const nodes = (
			repo.records.get(`page.atmo.page/${target.open}`)!.value.sections as AnyNode[]
		).flatMap((s) => s.children ?? []);
		expect(nodes.find((n) => n.id === image.id)).toMatchObject({
			style: { imageFrame: crop },
			content: { $type: 'page.atmo.content#link' }
		});
		expect(nodes.find((n) => n.id === unlinked.id)).toMatchObject({
			style: { imageFrame: { ...crop, ratio: 'banner' } },
			content: { $type: 'page.atmo.content#image' }
		});
		expect(stored).toContain('A pixel');
		expect(stored).toContain('https://example.org/pixel');
		const published = target.content[0].children!.find(isSocialGroup)!;
		expect(readSocial(published).links).toMatchObject([
			{ href: 'https://example.org/custom', image: { $type: 'blob' } },
			{ href: 'https://github.com/example' }
		]);
		expect(readSocial(published).links[1].image).toBeUndefined();
		expect(stored).not.toContain('blob:');
		for (const task of restored.value.tasks)
			if (task.kind === 'uploadImage') URL.revokeObjectURL(task.url);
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
		const favicon = await local.add(new Blob([file, 'tab']));
		const share = await local.add(new Blob([file, 'share']));
		expect(guest.setSitePicture(image)).toBe(true);
		guest.setSharingImage('favicon', favicon);
		guest.setSharingImage('openGraphImage', share);
		guest.setSharingImage('favicon');
		expect(iconCid(guest.doc.site.value, 'favicon')).toBeUndefined();
		expect(iconCid(guest.doc.site.value, 'openGraphImage')).toBe(share.ref.$link);
		guest.undo();
		const frame = { ratio: 'original' as const, x: 250, y: 500, zoom: 175 };
		guest.setImageFrame(guest.profile!, frame);
		guest.setSitePicture();
		expect(guest.profile?.style ?? {}).not.toHaveProperty('imageFrame');
		guest.undo();
		expect(guest.profile?.style).toMatchObject({ imageFrame: frame });
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const icons = new SiteIcons();
		icons.restore(structuredClone(local.bytes(guest.doc.site.value)));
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
		expect(repo.blobs.has(favicon.ref.$link)).toBe(true);
		expect(repo.blobs.has(share.ref.$link)).toBe(true);
		const stored = repo.records.get('page.atmo.site/self')?.value;
		expect(iconCid(stored)).toBe(image.ref.$link);
		expect(iconCid(stored, 'favicon')).toBe(favicon.ref.$link);
		expect(iconCid(stored, 'openGraphImage')).toBe(share.ref.$link);
		expect(repo.records.get(`page.atmo.page/${target.page.rkey}`)?.value).toMatchObject({
			sections: expect.arrayContaining([
				expect.objectContaining({ style: expect.objectContaining({ imageFrame: frame }) })
			])
		});
	});
	it('reads migrated icon leaves and keeps Germ captions separate from grouped links', () => {
		const ed = editor();
		ed.start('bento');
		const migrated = {
			id: 'legacy',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#link', uri: 'https://github.com/example' },
			presentation: { $type: 'page.atmo.presentation#icon', platform: 'github' }
		} as const;
		expect(ed.elementOf(migrated)?.name).toBe('Big social icon');
		expect(leafOf(migrated, ed.doc, undefined, undefined)?.item.cardType).toBe('bigsocial');
		expect(ed.addFromUrl('https://ger.mx/example')).toHaveProperty('id');
		expect(ed.typeOf(ed.selectedNode!)?.type).toBe('germ');
		expect(ed.settingsOf(ed.selectedNode!).label).toBe('Message me on Germ');
	});
	it('keeps singles and one-icon groups distinct through edits, layouts and publication', async () => {
		const repo = new FakeRepo(owner);
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		ed.start('bento');
		const element = ed.fitting.find((e) => e.name === 'Big social icon')!;
		const list = ed.fitting.find((e) => e.name === 'Social icons')!;
		expect(ed.detect('https://www.instagram.com/example')?.element).toBe(element);
		ed.addElement(element, { href: 'https://github.com/example', platform: 'github' });
		const single = ed.selectedNode!;
		expect(ed.elementOf(single)).toBe(element);
		expect(cellOf(single, 'wide')).toMatchObject({ width: 2, height: 2 });
		expect(cellOf(single, 'default')).toMatchObject({ width: 4, height: 4 });
		expect(
			ed.editCard(single, { href: 'https://www.instagram.com/example', platform: 'instagram' })
		).toBeUndefined();
		const edited = ed.find(single.id)!.node;
		expect(edited.presentation).toMatchObject({
			$type: 'page.atmo.presentation#icon',
			platform: 'instagram'
		});
		expect(edited.children).toBeUndefined();
		expect(ed.saveSocial(readSocial(edited), edited)).toBeTruthy();
		ed.undo();
		expect(ed.find(single.id)!.node).toEqual(single);
		ed.redo();
		ed.addElement(list, { href: 'https://github.com/example' });
		const icons = ed.selectedNode!;
		expect(ed.elementOf(icons)).toBe(list);
		expect(cellOf(icons, 'wide')).toMatchObject({ width: 4, height: 2 });
		expect(cellOf(icons, 'default')).toMatchObject({ width: 8, height: 4 });
		expect(leafOf(icons, ed.doc, undefined, undefined)?.body.kind).toBe('social');
		const group = readSocial(icons);
		expect(group.links[0].platform).toBe('github');
		group.links.push({ href: 'example.com/music', platform: 'spotify' });
		group.verticalAlign = 'bottom';
		group.align = 'end';
		expect(ed.saveSocial(group, icons)).toBeUndefined();
		const card = ed.find(icons.id)!.node;
		expect(card.placement).toEqual(icons.placement);
		expect(isSocialGroup(card)).toBe(true);
		ed.undo();
		expect(ed.find(icons.id)!.node).toEqual(icons);
		ed.redo();
		ed.setCardColor(card, 'violet');
		const changed = readSocial(card);
		changed.links.reverse();
		expect(ed.saveSocial(changed, ed.find(icons.id)!.node)).toBeUndefined();
		expect(readSocial(ed.find(icons.id)!.node)).toEqual(changed);
		const grid = ed.content[0];
		ed.setLayout(grid, 'links');
		expect(ed.content[0]).toBe(grid);
		// Simulate a List created before large icons became grid-only in the picker.
		ed.edit((draft) => {
			const section = (draft.pages[0].value.sections as AnyNode[]).find((s) => s.id === grid.id)!;
			Object.assign(section, { preset: 'links', layout: { $type: 'page.atmo.layout#flow' } });
			for (const child of section.children ?? []) delete child.placement;
		});
		expect(kindOf(ed.content[0])).toBe('links');
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value.sections as AnyNode[];
		const { types, leaf } = bridgeCards({
			did: owner,
			todo: [],
			detectPlatform,
			platformHex: (key) => platformsData[key]?.hex,
			view: async () => {
				throw new Error('No component needed');
			}
		});
		const published = leaves(
			pageSections(stored, { cards: createCardRegistry(types), leaf, fallback: leaf })
		);
		expect(published).toHaveLength(2);
		const tile = published.find((item) => item.id === single.id)!;
		expect(tile.body.kind).toBe('card');
		expect(tile.item.cardType).toBe('bigsocial');
		expect(tile.item.cardData).toMatchObject({ platform: 'instagram' });
		expect(leafOf(edited, ed.doc, undefined, undefined)?.item.cardData).toEqual(tile.item.cardData);
		const row = published.find((item) => item.id === icons.id)!;
		expect(row.body).toEqual({ kind: 'social', group: changed });
		expect(row.item.color).toBe('violet');
	});
	it('publishes pinned artwork as an AT link, including the bridge back to page views', async () => {
		const repo = new FakeRepo(owner);
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		ed.start('personal');
		expect(ed.content.map(kindOf)).toEqual(['now', 'neighbors']);
		ed.edit((draft) => {
			(draft.pages[0].value.sections as unknown[]).splice(2, 0, legacySheet);
		});
		const ref = {
			uri: 'at://did:plc:bbbbbbbbbbbbbbbbbbbbbbbb/blue.moji.collection.item/sun' as const,
			cid: `bafyrei${'b'.repeat(52)}`,
			alt: 'Summer',
			name: ':sun:',
			rendition: { cid: `bafkrei${'a'.repeat(52)}`, mimeType: 'image/png' }
		};
		const sheet = ed.content.find((section) => kindOf(section) === 'stickers')!;
		ed.setBlock(sheet, { pins: [ref] });
		const node = ed.find(sheet.id)!.node;
		expect(
			ed.replaceBlock({
				...node,
				children: [
					{
						id: 'pinned',
						kind: 'leaf',
						content: { $type: 'page.atmo.content#link', uri: ref.uri, title: ref.alt }
					}
				]
			})
		).toBe(true);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		expect(repo.blobs.size).toBe(0);
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value.sections as AnyNode[];
		const { types, leaf } = bridgeCards({
			did: owner,
			todo: [],
			detectPlatform,
			platformHex: (key) => platformsData[key]?.hex,
			view: async () => {
				throw new Error('No component needed');
			}
		});
		const published = pageSections(stored, {
			cards: createCardRegistry(types),
			leaf,
			fallback: leaf
		});
		// Saved in the shape a PDS accepts; `{ cid, mimeType }` reads as a legacy blob.
		expect(published.find((n) => n.id === sheet.id)).toMatchObject({
			options: { pins: [{ ...ref, rendition: { cid: ref.rendition.cid, mime: 'image/png' } }] }
		});
		expect(leaves(published).find((n) => n.id === 'pinned')?.item.cardData?.href).toBe(ref.uri);
	});
	it('gives social rows room when switching a List to a Grid', () => {
		const ed = editor();
		ed.start('links');
		const links = ['github.com/me', 'instagram.com/me', 'youtube.com/me'].map((href) => ({
			href,
			platform: ''
		}));
		expect(ed.saveSocial({ links, align: 'start', verticalAlign: 'center' })).toBeUndefined();
		ed.setLayout(ed.content[0], 'grid');
		const card = ed.content[0].children![0];
		expect(card.placement).toMatchObject({ default: { width: 8 }, wide: { width: 4 } });
		expect(readSocial(card).links.map((link) => link.platform)).toEqual([
			'github',
			'instagram',
			'youtube'
		]);
	});
	it('rejects empty or invalid social groups without inserting a card', () => {
		const ed = editor();
		ed.start('links');
		const position = { align: 'center', verticalAlign: 'center' } as const;
		expect(ed.saveSocial({ ...position, links: [] })).toBeTruthy();
		expect(
			ed.saveSocial({ ...position, links: [{ href: 'not an address', platform: 'github' }] })
		).toBeTruthy();
		expect(ed.content[0].children ?? []).toHaveLength(0);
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
	it('keeps new section presets, their options and real text children through undo and publish', async () => {
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		ed.start('links');
		ed.setSeveral(true);
		const id = ed.addSection('links', 'quote');
		const quote = () => ed.find(id)!.node;
		expect(kindOf(quote())).toBe('quote');
		ed.replaceBlock({
			...quote(),
			children: [
				{ id: 'one', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'Hi' } }
			]
		});
		ed.setBlock(quote(), { font: 'serif' });
		ed.undo();
		expect(quote().style).toBeUndefined();
		ed.redo();
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value.sections as AnyNode[];
		expect(stored.find((n) => n.id === id)).toMatchObject({
			preset: 'quote',
			style: { block: { font: 'serif' } },
			children: [{ content: { text: 'Hi' } }]
		});
	});
	it('duplicates a whole section and moves it across colliding page ids with its own image tasks', () => {
		const ed = editor();
		ed.start('links');
		ed.setSeveral(true);
		const home = ed.open;
		const other = ed.addPage('Pictures')!;
		expect(ed.content).toHaveLength(0);
		ed.addSection('links');
		ed.openPage(home);
		ed.addImageFile(new File(['image'], 'photo.png', { type: 'image/png' }));
		const original = ed.content[0];
		const id = original.children![0].id;
		ed.setSectionLook(original, { name: 'Exhibition', surface: 'gradient' });
		const copy = ed.transferSection(original)!;
		const duplicate = ed.find(copy)!.node;
		const photo = duplicate.children![0].id;
		expect(photo).not.toBe(id);
		expect(ed.pageTasks.map((task) => task.node)).toEqual([id, photo]);
		expect(ed.sectionName(duplicate)).toBe('Exhibition');
		const moved = ed.transferSection(
			original,
			ed.pages.find((page) => page.rkey === other)
		)!;
		expect(ed.pageTasks.map((task) => task.node)).toEqual([photo]);
		ed.openPage(other);
		expect(ed.content).toHaveLength(2);
		expect(ed.find(moved)!.node.children?.[0].id).toBe(ed.pageTasks[0].node);
		expect(sectionLook(ed.find(moved)!.node).surface).toBe('gradient');
		ed.undo();
		expect(ed.content).toHaveLength(1);
		expect(ed.pageTasks).toHaveLength(0);
		ed.openPage(home);
		expect(ed.pageTasks).toHaveLength(2);
		ed.undo();
		expect(ed.pageTasks.map((task) => task.node)).toEqual([id]);
	});
	it('omits hidden sections and outline names from the view, not from the record', () => {
		const ed = editor();
		ed.start('links');
		const layout = () =>
			pageSections(ed.content as AnyNode[], {
				cards: createCardRegistry([]),
				leaf: () => null,
				fallback: () => null
			});
		ed.setSectionLook(ed.content[0], {
			name: 'Draft',
			width: 'wide',
			surface: 'solid',
			color: 'red;display:none'
		});
		expect(layout()[0]).toMatchObject({ frame: { width: 'wide', surface: 'solid' } });
		expect(JSON.stringify(layout())).not.toContain('Draft');
		expect(JSON.stringify(layout())).not.toContain('display');
		ed.setSectionLook(ed.content[0], { hidden: true });
		expect(layout()).toEqual([]);
		expect(ed.sectionName(ed.content[0])).toBe('Draft');
		ed.undo();
		expect(layout()).toHaveLength(1);
	});
	it('opens templates without example content or imported links', () => {
		const ed = editor();
		ed.start('landing', 'orange', ['https://example.org']);
		expect(ed.content.map(kindOf)).toEqual(['hero', 'split', 'accordion']);
		expect(ed.profile).toBeUndefined();
		expect(ed.several).toBe(true);
		expect(ed.content.every((s) => !s.children?.length)).toBe(true);
		expect(sectionLook(ed.content[0]).width).toBe('full');
		ed.undo();
		expect(ed.blank).toBe(true);
	});
	it('preserves gallery uploads between compatible layouts and rejects lossy conversions', () => {
		const ed = editor();
		ed.start('photographer');
		expect(ed.several).toBe(false);
		expect(ed.fitting.map((e) => e.type.cardType)).toEqual(['image', 'grain-gallery']);
		ed.addImageFile(new File(['image'], 'photo.png', { type: 'image/png' }));
		const [task] = ed.pageTasks;
		for (const kind of ['grid', 'links', 'carousel', 'gallery'] as const) {
			ed.setLayout(ed.content[0], kind);
			expect(kindOf(ed.content[0])).toBe(kind);
			expect(ed.pageTasks).toEqual([task]);
		}
		ed.setLayout(ed.content[0], 'hero');
		expect(kindOf(ed.content[0])).toBe('gallery');
		expect(ed.pageTasks).toEqual([task]);
		const studio = editor();
		studio.start('scrapbook');
		studio.setBlock(studio.content[0], { pieces: [{ kind: 'heart' }] });
		studio.setLayout(studio.content[0], 'grid');
		expect(kindOf(studio.content[0])).toBe('collage');
	});
	it('starts Sections in advanced mode with text and a grid', () => {
		const ed = editor();
		ed.start('sections');
		expect(ed.content.map(kindOf)).toEqual(['text', 'grid']);
		expect(ed.several).toBe(true);
	});
	it('rebinds owner fallbacks on import without changing explicit friends, posts or prose', async () => {
		const source = editor();
		source.start('blank');
		source.setSeveral(true);
		const guestUrl = `https://bsky.app/profile/${source.did}`;
		const friend = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
		const uri = `at://${friend}/app.bsky.feed.post/3lcqwrgw7yy33`;
		const add = (kind: string, settings?: Record<string, unknown>) => {
			source.slot = cardSlot(source.open);
			const result = source.addElement(elementOf(kind)!, settings);
			if ('error' in result) throw new Error(result.error);
			return result.id;
		};
		const friends = add('friends', { friends: [friend] });
		const book = add('guestbook', {
			uri,
			href: `https://bsky.app/profile/${friend}/post/3lcqwrgw7yy33`
		});
		const text = add('text', { text: guestUrl });
		const ids = [
			'latestPost',
			'pinnedPost',
			'blueskyFeed',
			'recentPopfeedReviews',
			'atprotocollections',
			'atmochiPet',
			'rpgActor'
		].map((kind) => add(kind));
		const blank = blankDocument(owner, '3lcqwrgw7yy22');
		const repo = new FakeRepo(owner);
		const target = new EditorState(openEditor(repo.host(), blank), async () => blank);
		const draft = importTrial(source.doc, blank);
		target.edit((current) => {
			current.site = draft.site;
			current.pages = draft.pages;
			current.tasks = draft.tasks;
		});
		for (const id of ids) {
			const node = JSON.stringify(target.find(id)!.node);
			expect(node).not.toContain(source.did);
			expect(node).toContain(owner);
		}
		expect(target.settingsOf(target.find(friends)!.node).friends).toEqual([friend]);
		expect(target.settingsOf(target.find(book)!.node).uri).toBe(uri);
		expect(target.settingsOf(target.find(text)!.node).text).toBe(guestUrl);
		expect(JSON.stringify(source.doc)).not.toContain(owner);
		await target.core.refreshWritable();
		expect((await target.core.save()).error).toBeFalsy();
		expect(JSON.stringify([...repo.records.values()]).split(source.did)).toHaveLength(2);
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
