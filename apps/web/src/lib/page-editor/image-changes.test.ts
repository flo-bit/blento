import { expect, it } from 'vitest';
import { blankDocument, FakeRepo, pageUri } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';

function setup() {
	const doc = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('links', 'pink', ['https://example.org', 'https://example.com']);
	const link = (i = 0) => ed.content[0].children![i];
	const edit = (patch: Record<string, unknown>) => {
		expect(ed.editCard(link(), { ...ed.settingsOf(link()), ...patch })).toBeUndefined();
	};
	return { ed, link, edit };
}

it('scopes changes to one image, preserving edits to other fields and cards', () => {
	const { ed, link, edit } = setup();
	const older = ed.imageChanges.begin(link());
	const icon = ed.imageChanges.begin(link(), 'favicon');
	const other = ed.imageChanges.begin(link(1));
	const latest = ed.imageChanges.begin(link());
	older.cancel();
	edit({ title: 'Updated title', description: 'Updated description' });
	expect(older.current()).toBeFalsy();
	expect(latest.current()).toBe(link());
	edit({ image: 'data:image/png;base64,AAAA' });
	expect(latest.current()).toBeFalsy();
	expect(icon.current()).toBe(link());
	expect(other.current()).toBe(link(1));
	ed.imageChanges.clear();
	expect(icon.current()).toBeFalsy();
	expect(other.current()).toBeFalsy();
});

it('undoes each completed image independently of title edits and the other image', () => {
	const { ed, link, edit } = setup();
	const icon = ed.imageChanges.begin(link(), 'favicon');
	const photo = ed.imageChanges.begin(link());
	const image = 'data:image/png;base64,AAAA';
	const favicon = 'data:image/png;base64,BBBB';
	edit({ title: 'Recent title', description: 'Unrelated edit' });
	const data = () => ed.settingsOf(link());
	icon.commitLink(favicon);
	photo.commitLink(image);
	expect(data()).toMatchObject({
		title: 'Recent title',
		description: 'Unrelated edit',
		image,
		favicon
	});
	ed.undo();
	expect(data().image).toBeUndefined();
	expect(data().favicon).toBe(favicon);
	ed.undo();
	expect(data().favicon).toBeUndefined();
	expect(data()).toMatchObject({ title: 'Recent title', description: 'Unrelated edit' });
});

it('replaces only the winning upload and publishes it with the original metadata', async () => {
	const { ed, link, edit } = setup();
	const pixel =
		'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
	const href = ed.settingsOf(link()).href;
	edit({ title: 'Studio', image: 'data:image/png;base64,AAAA', favicon: pixel });
	const slow = ed.imageChanges.begin(link());
	const fast = ed.imageChanges.begin(link());
	slow.commitLink('data:image/png;base64,BBBB');
	fast.commitLink(pixel);
	edit({ description: 'Latest description' });
	expect(ed.pageTasks.filter((t) => t.node === link().id)).toHaveLength(2);
	expect(ed.settingsOf(link())).toMatchObject({ href, image: pixel, favicon: pixel });
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	expect(link().content).toMatchObject({
		uri: href,
		title: 'Studio',
		description: 'Latest description',
		image: { image: { $type: 'blob' } },
		icon: { image: { $type: 'blob' } }
	});
	expect(ed.pageTasks).toHaveLength(0);
});

it('keeps an internal link replacement through a title edit but not page navigation', () => {
	const { ed, link, edit } = setup();
	const home = ed.open;
	const other = ed.addPage('Work')!;
	ed.openPage(home);
	edit({ href: pageUri(ed.doc, other) });
	const change = ed.imageChanges.begin(link());
	edit({ title: 'Recent title' });
	expect(change.current()).toBe(link());
	ed.openPage(other);
	expect(change.current()).toBeUndefined();
});

it('retires changes on retarget, undo/redo, Preview and deletion', () => {
	const { ed, link, edit } = setup();
	const { href } = ed.settingsOf(link());
	const url = ed.imageChanges.begin(link());
	edit({ href: 'https://example.net' });
	edit({ href });
	expect(url.current()).toBeFalsy();
	const history = ed.imageChanges.begin(link());
	edit({ title: 'New title' });
	ed.undo();
	ed.redo();
	expect(history.current()).toBeFalsy();
	const preview = ed.imageChanges.begin(link());
	ed.preview = true;
	expect(preview.current()).toBeFalsy();
	ed.preview = false;
	const removed = ed.imageChanges.begin(link());
	ed.remove(link().id);
	expect(removed.current()).toBeFalsy();
});
