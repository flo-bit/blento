import { expect, it } from 'vitest';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { validateRecord } from '@atmo-dev/kit/page';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { newGuest } from './guest.ts';
import { elementOf } from './registry.ts';
import { videoSource } from '../page/video-link.ts';

const editor = (doc = newGuest()) =>
	new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
const id = 'abcd1234XYZ';
it.each([
	'youtu.be/',
	'www.youtube.com/watch?list=x&v=',
	'm.youtube.com/shorts/',
	'youtube.com/live/',
	'www.youtube-nocookie.com/embed/',
	'music.youtube.com/watch?v='
])('canonicalizes a public video on %s', (prefix) => {
	const href = `https://${prefix}${id}#share`;
	expect(editor().detect(href)?.settings.href).toBe(`https://www.youtube.com/watch?v=${id}`);
});
it.each([
	'notyoutube.com/watch?v=abcd1234XYZ',
	'youtube.com/redirect?next=https://youtu.be/abcd1234XYZ',
	'youtu.be/abcd1234XYZ123',
	'youtube.com/@someone',
	'youtube.com/playlist?list=a',
	'vimeo.com/12345/hash',
	'player.vimeo.com/video/123?h=secret',
	'https://x:y@vimeo.com/1',
	'bsky.app/profile/a.example',
	'https://example.com/movie.mp4'
])('does not promote %s', (href) => {
	expect(videoSource(href)).toBeUndefined();
	expect(
		editor().detect(href.startsWith('https:') ? href : `https://${href}`)?.element.type.cardType
	).not.toBe('youtubeVideo');
});
it('switches providers in place, rejecting stale edits and restoring the original on Undo', () => {
	const ed = editor();
	ed.start('blank');
	ed.addSection('grid');
	const result = ed.addFromUrl(`https://youtu.be/${id}?si=secret`);
	if (!result || 'error' in result) throw Error('missing card');
	const original = ed.find(result.id)!.node;
	expect(original.placement).toBeDefined();
	const vimeo = videoSource('https://player.vimeo.com/video/123456?autoplay=1')!;
	expect(ed.replaceVideo(original, elementOf(vimeo.cardType)!, vimeo.settings)).toBeUndefined();
	const link = ed.find(result.id)!.node;
	expect(link.placement).toEqual(original.placement);
	expect(ed.settingsOf(link).href).toBe('https://vimeo.com/123456');
	expect(ed.replaceVideo(original, elementOf(vimeo.cardType)!, vimeo.settings)).toBeTruthy();
	const post = videoSource('bsky.app/profile/a.example/post/abc?share=secret')!;
	expect(ed.replaceVideo(link, elementOf(post.cardType)!, post.settings)).toBeUndefined();
	expect(validateRecord(ed.page.value)).toEqual([]);
	expect(JSON.stringify(ed.page.value)).not.toMatch(/secret|autoplay/);
	const fresh = editor(structuredClone(ed.doc));
	expect(fresh.settingsOf(fresh.find(result.id)!.node).uri).toBe(post.settings.uri);
	ed.undo();
	expect(ed.find(result.id)!.node).toEqual(link);
	ed.undo();
	expect(ed.find(result.id)!.node).toEqual(original);
	const blob = {
		$type: 'blob',
		ref: { $link: 'bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' },
		mimeType: 'video/mp4',
		size: 1234
	};
	expect(
		ed.replaceVideo(ed.find(result.id)!.node, elementOf('video')!, {
			video: blob,
			aspectRatio: { width: 16, height: 9 }
		})
	).toBeUndefined();
	const uploaded = ed.find(result.id)!.node;
	expect(ed.settingsOf(uploaded).video).toEqual(blob);
	expect(
		ed.replaceVideo(uploaded, elementOf('youtubeVideo')!, {
			href: `https://www.youtube.com/watch?v=${id}`
		})
	).toBeUndefined();
	ed.undo();
	expect(ed.find(result.id)!.node).toEqual(uploaded);
});
