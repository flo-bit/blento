import { beforeEach, expect, it, vi } from 'vitest';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { watchFirstEdit } from './first-edit.ts';
import { count } from '../product.ts';

vi.mock('../product.ts', () => ({ count: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

function fixture() {
	const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const repo = new FakeRepo(owner);
	const initial = blankDocument(owner, '3lcqwrgw7yy22');
	const host = repo.host({ drafts: memoryDraftStore() });
	const open = () => new EditorState(openEditor(host, initial), async () => initial);
	return { repo, open };
}

it('ignores starter adoption, selection and draft hydration and counts one edit per opening', async () => {
	const { open } = fixture();
	const ed = open();
	let importing = true;
	const stop = watchFirstEdit(ed, () => importing);
	ed.start('bento');
	importing = false;
	ed.select(null);
	expect(count).not.toHaveBeenCalled();
	ed.setSiteText('name', 'First');
	ed.setSiteText('name', 'Second');
	stop();
	await ed.core.drafts.flush();
	const next = open();
	await next.restoreDrafts();
	watchFirstEdit(next, () => false);
	next.select(null);
	expect(vi.mocked(count).mock.calls).toEqual([['first_edit']]);
	next.setSiteText('name', 'Third');
	next.undo();
	expect(vi.mocked(count).mock.calls).toEqual([['first_edit'], ['first_edit']]);
});

it('counts confirmed writes, not failures, concurrent clicks, saves with no changes or hydration', async () => {
	const { repo, open } = fixture();
	const ed = open();
	ed.start('bento');
	repo.fail = (call) => call.startsWith('putRecord ');
	await ed.save();
	expect(count).not.toHaveBeenCalled();
	repo.fail = () => false;
	await Promise.all([ed.save(), ed.save()]);
	await ed.save();
	expect(vi.mocked(count).mock.calls).toEqual([['first_publish']]);
	ed.setSiteText('name', 'Update');
	await ed.save();
	expect(vi.mocked(count).mock.calls).toEqual([['first_publish'], ['update']]);
});
