import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { newGuest, trialWriter } from '#lib/page-editor/guest.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { elementOf } from '#lib/page-editor/registry.ts';

export async function seed(did: string) {
	const doc = newGuest();
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	ed.start('bento');
	ed.addElement(elementOf('pinnedPost')!, { did });
	ed.addElement(elementOf('listenbrainzNowPlaying')!, { username: 'first' });
	ed.addElement(elementOf('countdown')!, {
		targetDate: new Date(Date.now() + 45000).toISOString()
	});
	if (!(await trialWriter().write(ed.doc))) throw new Error('Guest draft not saved');
}
