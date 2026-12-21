import { expect, it } from 'vitest';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { loadStored } from './reload.ts';
import { SiteIcons } from './site-icons.ts';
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

it('shares only confirmed metadata across first publish, local edits, replay and updates', async () => {
	const { repo, open, host, initial } = fixture();
	const ed = open();
	ed.start('bento');
	ed.setSiteText('name', 'First garden');
	ed.setSiteText('description', 'Published description');
	ed.setScheme('dark');
	const image = repo.seedBlob(new Uint8Array([1]), 'image/png');
	const imageCid = image.ref.$link;
	ed.setSharingImage('openGraphImage', image);
	expect(ed.publishedDetails).toBeUndefined();
	expect(await ed.save()).toEqual({ details: '' });
	const first = structuredClone(ed.publishedDetails);
	expect(first).toMatchObject({
		title: 'First garden',
		imageCid,
		story: { description: 'Published description', theme: { scheme: 'dark' } }
	});
	ed.setSiteText('name', 'Next garden');
	ed.setSiteText('description', 'Not yet public');
	ed.setScheme('light');
	ed.setSharingImage('openGraphImage');
	expect(ed.publishedDetails).toEqual(first);
	await ed.core.drafts.flush();
	const next = open(await loadStored(host, initial));
	await next.restoreDrafts();
	expect(next.doc.site.value.name).toBe('Next garden');
	expect(next.publishedDetails).toEqual(first);
	repo.fail = (call) => call.startsWith('putRecord ');
	await next.save();
	expect(next.publishedDetails).toEqual(first);
	repo.fail = () => false;
	await next.save();
	expect(next.publishedDetails).toMatchObject({
		title: 'Next garden',
		imageCid: undefined,
		story: { description: 'Not yet public', theme: { scheme: 'light' } }
	});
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
	expect(ed.partialMessage).toContain('new site isn’t live yet');
	expect(ed.note).toBeNull();
	expect(ed.page.cid).toBeTruthy();
	repo.fail = () => false;
	ed.addFromUrl('https://retry.test');
	await ed.save();
	expect(ed.doc.site.cid).toBeTruthy();
	expect(ed.partialPublish).toBe(false);
	expect(repo.get('page.atmo.page', key)).toEqual(ed.page.value);
});

it('resumes after a failed site picture upload and refresh without rewriting the saved page', async () => {
	const { repo, host, open } = fixture();
	const icons = new SiteIcons();
	icons.attach(host.repo);
	const ed = open();
	ed.start('bento');
	ed.setSiteText('name', 'Photo garden');
	const picture = await icons.add(
		new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])])
	);
	ed.setSitePicture(picture);
	await ed.core.drafts.flush();
	repo.fail = (call) => call.startsWith('uploadBlob ');
	await ed.save();
	expect(ed.partialPublish).toBe(true);
	expect(repo.get('page.atmo.site', 'self')).toBeUndefined();
	const saved = repo.get('page.atmo.page', key);
	expect(saved).toBeDefined();
	await ed.core.drafts.flush();

	const next = open(blankDocument(owner, '3lcqwrgw7yy23'));
	await next.restoreDrafts();
	repo.fail = () => false;
	expect(await next.save()).toEqual({ details: '' });
	expect(repo.get('page.atmo.site', 'self')).toMatchObject({
		name: 'Photo garden',
		icon: { image: picture }
	});
	expect(repo.blobs.has(picture.ref.$link)).toBe(true);
	expect(repo.get('page.atmo.page', key)).toEqual(saved);
	expect(repo.log.filter((line) => line.startsWith('putRecord page.atmo.page/'))).toHaveLength(1);
});

it('keeps the conflict after refresh if the partially published page has changed', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	await ed.core.drafts.flush();
	repo.fail = (call) => call === 'putRecord page.atmo.site/self';
	await ed.save();
	await ed.core.drafts.flush();
	const next = open();
	await next.restoreDrafts();
	next.addFromUrl('https://different.example');
	repo.fail = () => false;
	await next.save();
	expect(next.publish).toBe('conflict');
	expect(repo.get('page.atmo.site', 'self')).toBeUndefined();
	expect(repo.log.filter((line) => line.startsWith('putRecord page.atmo.page/'))).toHaveLength(1);
});

it('retries a failed deletion after site/self as an update without claiming first success', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('multipage');
	repo.fail = (call) => call === 'putRecord page.atmo.site/self';
	expect(await ed.save()).toBeUndefined();
	const other = ed.pages.find((page) => page !== ed.home)!;
	expect(other.cid).toBeTruthy();
	ed.removePage(other);
	repo.fail = (call) => call.startsWith('deleteRecord ');
	expect(await ed.save()).toBeUndefined();
	expect(ed.doc.site.cid).toBeTruthy();
	expect(ed.partialPublish).toBe(true);
	expect(ed.partialMessage).toContain('already public');
	expect(ed.publishedDetails).toBeUndefined();
	expect(ed.publishLabel).toBe('Publish changes');
	expect(ed.note?.action?.label).toBe('Try again');
	repo.fail = () => false;
	ed.runNoteAction();
	await expect.poll(() => ed.publishLabel).toBe('Published');
	expect(ed.partialPublish).toBe(false);
	expect(ed.note?.text).toBe('Changes published');
	expect(repo.get('page.atmo.page', other.rkey)).toBeUndefined();
	expect(repo.log.filter((line) => line === 'putRecord page.atmo.site/self')).toHaveLength(2);
});

it('distinguishes a first site that went live with newer local edits still pending', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	ed.setSiteText('name', 'First version');
	const saving = ed.save();
	ed.setSiteText('name', 'Still local');
	expect(await saving).toBeUndefined();
	expect(repo.get('page.atmo.site', 'self')).toMatchObject({ name: 'First version' });
	expect(ed.doc.site.value.name).toBe('Still local');
	expect(ed.publishedDetails).toBeUndefined();
	expect(ed.note?.text).toBe('Your site is live. You still have unpublished changes.');
	expect(ed.publishLabel).toBe('Publish changes');
});

it('the explicit blank Blento base never authorizes a different viewer or replaces a new site', async () => {
	const { repo, host, initial, open } = fixture();
	repo.seed('app.blento.card', 'original', { text: 'Original' });
	host.legacy = { migrate: async () => initial };
	host.viewer = { did: 'did:example:other' };
	const foreign = open();
	foreign.start('bento');
	expect(await foreign.save()).toBeUndefined();
	expect(foreign.snap.lastSave?.error).toMatchObject({ kind: 'blocked', reason: 'owner' });
	host.viewer = { did: owner };
	const ed = open();
	ed.start('bento');
	repo.seed('page.atmo.site', 'self', { name: 'Other tab' });
	expect(await ed.save()).toBeUndefined();
	expect(ed.publish).toBe('conflict');
	expect(repo.get('page.atmo.site', 'self')).toEqual({ name: 'Other tab' });
	expect(repo.get('app.blento.card', 'original')).toEqual({ text: 'Original' });
	expect(repo.log.filter((line) => line.startsWith('putRecord '))).toEqual([]);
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
