import { expect, it } from 'vitest';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { loadStored } from './reload.ts';
import { editCanonical } from './ui/domain-client.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const key = '3lcqwrgw7yy22';
function fixture() {
	const repo = new FakeRepo(owner);
	const initial = blankDocument(owner, key);
	const host = repo.host({ drafts: memoryDraftStore() });
	const open = (doc = initial) =>
		new EditorState(openEditor(host, doc), () => loadStored(host, doc));
	return { repo, host, initial, open };
}

it('publishes without a domain or chosen images and celebrates only the first full write', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	expect(ed.publishLabel).toBe('Publish');
	expect(repo.log).toEqual([]);
	const first = ed.save();
	expect(ed.publishLabel).toBe('Publishing…');
	expect(await ed.save()).toBeUndefined();
	expect(await first).toEqual({ details: '' });
	expect(ed.note).toBeNull();
	expect(ed.publishLabel).toBe('Published');
	expect(repo.get('page.atmo.site', 'self')).not.toHaveProperty('canonicalUrl');
	ed.setSiteText('name', 'Updated');
	expect(ed.publishLabel).toBe('Publish changes');
	expect(await ed.save()).toBeUndefined();
	expect(ed.note?.text).toBe('Changes published');
	expect(ed.publishLabel).toBe('Published');
});

it('keeps the first publish retryable after a refused write, without celebrating or a second toast', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	repo.fail = (call) => call.startsWith('putRecord ');
	expect(await ed.save()).toBeUndefined();
	expect(ed.snap.lastSave?.error).toBeDefined();
	expect(ed.note).toBeNull();
	expect(ed.publishLabel).toBe('Publish');
	repo.fail = () => false;
	expect(await ed.save()).toEqual({ details: '' });
});

it('keeps domain changes in the signed-in draft until publication, including removal', async () => {
	const { repo, open, host, initial } = fixture();
	const ed = open();
	ed.start('bento');
	const free = 'https://garden.atmo.page';
	const custom = 'https://www.garden.example';
	expect(editCanonical(ed, free)).toBe(true);
	await ed.save();
	const stored = () => repo.get('page.atmo.site', 'self');
	expect(stored()).toMatchObject({ canonicalUrl: free });
	expect(editCanonical(ed, custom)).toBe(true);
	ed.undo();
	expect(ed.doc.site.value.canonicalUrl).toBe(free);
	ed.redo();
	await ed.core.drafts.flush();
	const next = open(await loadStored(host, initial));
	await next.restoreDrafts();
	expect(next.doc.site.value.canonicalUrl).toBe(custom);
	expect(stored()).toMatchObject({ canonicalUrl: free });
	await next.save();
	expect(stored()).toMatchObject({ canonicalUrl: custom });
	expect(editCanonical(next, null)).toBe(true);
	expect(stored()).toMatchObject({ canonicalUrl: custom });
	await next.save();
	expect(stored()).not.toHaveProperty('canonicalUrl');
});

it('does not adopt the winning publisher’s page CID after an overlapping first migration', async () => {
	const { repo, host, initial, open } = fixture();
	initial.origin = 'legacy';
	host.legacy = { migrate: async () => initial };
	const winner = open();
	winner.start('bento');
	winner.addFromUrl('https://winner.test');
	const read = host.repo.getRecord;
	let raced = false;
	host.repo.getRecord = async (...args) => {
		const result = await read(...args);
		if (!raced && args[1] === 'page.atmo.site') {
			raced = true;
			await winner.save();
		}
		return result;
	};
	const stale = open();
	stale.start('bento');
	stale.addFromUrl('https://stale.test');
	expect(await stale.save()).toBeUndefined();
	expect(raced).toBe(true);
	expect(stale.publish).toBe('conflict');
	expect(repo.get('page.atmo.page', key)).toEqual(winner.page.value);
	expect(repo.log.filter((line) => line.startsWith('putRecord page.atmo.page/'))).toHaveLength(1);
});

it('reports when the page was published before a site conflict', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	await ed.save();
	expect(ed.doc.site.cid).toBeTruthy();
	repo.seed('page.atmo.site', 'self', { ...ed.doc.site.value, name: 'Other tab' });
	ed.addFromUrl('https://new.test');
	ed.setSiteText('name', 'This tab');
	await ed.save();
	expect(ed.publish).toBe('conflict');
	expect(repo.get('page.atmo.site', 'self')).toMatchObject({ name: 'Other tab' });
	expect(repo.get('page.atmo.page', key)).toEqual(ed.page.value);
	expect(ed.partialPublish).toBe(true);
	await ed.overwrite();
	expect(ed.publish).toBe('idle');
	expect(ed.partialPublish).toBe(false);
});

it('warns on a partial first save and can retry its own successful page write', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	repo.fail = (call) => call === 'putRecord page.atmo.site/self';
	expect(await ed.save()).toBeUndefined();
	expect(ed.partialPublish).toBe(true);
	expect(ed.page.cid).toBeTruthy();
	repo.fail = () => false;
	ed.addFromUrl('https://retry.test');
	await ed.save();
	expect(ed.doc.site.cid).toBeTruthy();
	expect(ed.partialPublish).toBe(false);
	expect(repo.get('page.atmo.page', key)).toEqual(ed.page.value);
});

it('discarding an old conflict does not delete a newer signed-in draft', async () => {
	const { open } = fixture();
	const ed = open();
	ed.start('bento');
	ed.addFromUrl('https://first.test');
	ed.stale = await ed.core.drafts.list();
	expect(ed.stale.length).toBeGreaterThan(0);
	ed.addFromUrl('https://second.test');
	await ed.core.drafts.flush();
	await ed.discardStale();
	const next = open();
	await next.restoreDrafts();
	expect(next.page.value).toEqual(ed.page.value);
});
