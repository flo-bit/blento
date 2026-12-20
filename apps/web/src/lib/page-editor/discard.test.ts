import { afterEach, expect, it, vi } from 'vitest';
import {
	blankDocument,
	blankSection,
	FakeRepo,
	memoryDraftStore
} from '@atmo-dev/kit/page-editor/core';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { discardChanges } from './discard.ts';
import { idbDrafts } from './drafts.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function fixture() {
	const repo = new FakeRepo(did);
	const host = repo.host({ drafts: memoryDraftStore() });
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	doc.origin = 'stored';
	doc.site.cid = 'site';
	doc.pages[0].cid = 'home';
	doc.pages[0].value.sections = [blankSection('grid', 'grid')];
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.setSiteText('name', 'Unpublished garden');
	const reviewed = ed.doc;
	const fresh = structuredClone(doc);
	fresh.site.cid = 'fresh';
	fresh.site.value.name = 'Published from another tab';
	const read = vi.fn(async (url: string) =>
		Response.json(url === '/api/session' ? { did } : fresh)
	);
	vi.stubGlobal('fetch', read);
	const discard = vi.fn(async () => {});
	const confirm = () => discardChanges(ed, reviewed, { discard }, () => true);
	return { repo, ed, fresh, read, discard, confirm };
}
afterEach(() => vi.unstubAllGlobals());

it('reads the current publication and verifies the session before retiring the exact draft', async () => {
	const { confirm, read, fresh, discard, repo } = fixture();
	await expect(confirm()).resolves.toEqual(fresh);
	expect(read.mock.calls.map(([url]) => url)).toEqual(['/api/editor/published', '/api/session']);
	expect(discard).toHaveBeenCalledExactlyOnceWith(did, expect.any(Function));
	expect(repo.log).toEqual([]);
});

it('waits for autosave and prevents concurrent publish and discard while confirming', async () => {
	const { confirm, ed, discard, repo } = fixture();
	const pending = Promise.withResolvers<void>();
	const flush = vi.spyOn(ed.core.drafts, 'flush').mockReturnValueOnce(pending.promise);
	const result = confirm();
	await vi.waitFor(() => expect(flush).toHaveBeenCalled());
	await ed.save();
	await ed.overwrite();
	expect(await confirm()).toMatch(/changed/);
	expect(discard).not.toHaveBeenCalled();
	pending.resolve();
	await result;
	expect(discard).toHaveBeenCalledOnce();
	expect(repo.log).toEqual([]);
});

it.each(['save', 'overwrite'] as const)(
	'blocks %s, including retries, from a discarded generation',
	async (action) => {
		const { ed, repo } = fixture();
		if (action === 'overwrite') ed.publish = 'conflict';
		ed.checkDraftGeneration = vi.fn().mockResolvedValue(false);
		await ed[action]();
		expect(ed.draftDiscarded).toBe(true);
		expect(ed.publish).toBe('idle');
		expect(ed.doc.site.value.name).toBe('Unpublished garden');
		await ed.save();
		await ed.overwrite();
		expect(ed.checkDraftGeneration).toHaveBeenCalledOnce();
		expect(repo.log).toEqual([]);
	}
);

it('keeps edits on a failed generation read and allows recovery without requiring IndexedDB', async () => {
	const { ed, repo } = fixture();
	ed.checkDraftGeneration = vi.fn().mockRejectedValue(new Error('Read failed'));
	await ed.save();
	expect(ed.note?.text).toMatch(/browser storage/);
	expect(ed.dirty).toBe(true);
	expect(ed.draftDiscarded).toBe(false);
	expect(repo.log).toEqual([]);
	const unavailable = idbDrafts();
	await unavailable.get(`page.atmo.draft:${did}:index`);
	ed.checkDraftGeneration = unavailable.currentGeneration;
	const save = vi.spyOn(ed.core, 'save');
	await ed.save();
	expect(save).toHaveBeenCalledOnce();
});

it.each(['partial', 'stale', 'saving', 'unpublished', 'changed', 'image'])(
	'keeps %s edits without beginning a discard',
	async (reason) => {
		const { ed, read, discard, confirm } = fixture();
		if (reason === 'partial') ed.partialPublish = true;
		if (reason === 'stale') ed.stale = await ed.core.drafts.list();
		if (reason === 'saving') ed.publish = 'saving';
		if (reason === 'unpublished') ed.doc.site.cid = null;
		if (reason === 'changed') ed.setSiteText('name', 'Edited after review');
		if (reason === 'image') ed.imageChanges.begin(ed.sections[0]);
		expect(await confirm()).toMatch(reason === 'image' ? /picture/ : /changed/);
		expect(discard).not.toHaveBeenCalled();
		expect(read).not.toHaveBeenCalled();
	}
);

it.each(['foreign', 'missing', 'blank', 'invalid', 'offline', 'session', 'edit', 'flush'])(
	'keeps the working document on %s during confirmation',
	async (reason) => {
		const { ed, read, fresh, discard, confirm } = fixture();
		if (reason === 'foreign') fresh.did = 'did:example:other';
		if (reason === 'missing') fresh.pages = [];
		if (reason === 'blank') fresh.site.cid = null;
		if (reason === 'invalid')
			fresh.pages[0].value.site = 'at://did:example:other/page.atmo.site/self';
		if (reason === 'offline') read.mockRejectedValueOnce(new Error('Offline'));
		if (reason === 'session')
			read
				.mockResolvedValueOnce(Response.json(fresh))
				.mockResolvedValueOnce(Response.json({ did: null }));
		if (reason === 'flush')
			vi.spyOn(ed.core.drafts, 'flush').mockRejectedValueOnce(new Error('Disk full'));
		const result = confirm();
		if (reason === 'edit') ed.setSiteText('name', 'Edited during the read');
		expect(typeof (await result)).toBe('string');
		expect(discard).not.toHaveBeenCalled();
		expect(ed.doc.site.value.name).toBe(
			reason === 'edit' ? 'Edited during the read' : 'Unpublished garden'
		);
		expect(ed.discarding).toBe(false);
	}
);
