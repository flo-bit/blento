import { resolveObjectURL } from 'node:buffer';
import { blankDocument, FakeRepo, locate, pageUri } from '@atmo-dev/kit/page-editor/core';
import { render } from 'svelte/server';
import { expect, it, vi, onTestFinished } from 'vitest';
import { sectionLook } from '#lib/page/section-look.ts';
import { pictureHidden } from '#lib/page/header.ts';
import { applyLayout } from './apply-layout.ts';
import { copyLayout, issues } from './edit-draft.ts';
import { suggested, wobbly } from '#lib/page-editor/design/catalog.ts';
import { importTrial } from '#lib/page-editor/guest.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { projectTarget } from '#lib/page-editor/cover-links.ts';
import { legacyProjects, projectPages } from './legacy-projects.fixture.ts';

vi.mock('$app/state', () => ({
	page: { data: {}, params: {}, url: new URL('https://example.org/') }
}));
vi.mock('$app/server', async (original) => ({
	...(await original<object>()),
	query: () => Object.assign(() => Promise.reject(new Error('offline')), { __: { type: 'query' } })
}));
const { loadView } = await import('#lib/atmo/view.server.ts');
const { default: Site } = await import('#lib/atmo/view/Site.svelte');
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const pixel = new Blob(
	[
		Buffer.from(
			'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
			'base64'
		)
	],
	{ type: 'image/png' }
);

it.each(['links', 'gallery', 'music', 'carousel'] as const)(
	'saves ordinary %s settings through guest import and published HTML',
	async (layout) => {
		const copy = await copyLayout(
			layout,
			suggested(wobbly),
			'https://atmo.page',
			async () => pixel
		);
		applyLayout(copy.doc, layout);
		if (layout === 'carousel') legacyProjects(copy.doc);
		expect(issues(copy.doc)).toEqual([]);
		const doc = structuredClone(copy.doc);
		const urls: string[] = [];
		for (const task of doc.tasks)
			if (task.kind === 'uploadImage') {
				const node = locate(doc, task.page, task.node)!.node;
				task.url = URL.createObjectURL(copy.images.get(task.url)!);
				urls.push(task.url);
				Object.assign(node.content!, { uri: task.url });
			}
		const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			if (url.protocol === 'blob:') {
				const blob = resolveObjectURL(url.href)!;
				return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
			}
			if (url.hostname === 'plc.directory')
				return Response.json({
					id: did,
					alsoKnownAs: ['at://press.example.org'],
					service: [
						{
							id: '#atproto_pds',
							type: 'AtprotoPersonalDataServer',
							serviceEndpoint: 'https://pds.example.org'
						}
					]
				});
			if (url.pathname.endsWith('getProfile'))
				return Response.json({
					did,
					handle: 'press.example.org',
					avatar: 'https://example.org/avatar.png'
				});
			return Response.json({ error: 'RecordNotFound' }, { status: 404 });
		});
		onTestFinished(() => {
			mock.mockRestore();
			for (const url of urls) URL.revokeObjectURL(url);
		});
		const blank = blankDocument(did, '3lcqwrgw7yy22');
		const repo = new FakeRepo(did);
		const ed = new EditorState(openEditor(repo.host(), blank), async () => blank);
		const draft = importTrial(doc, blank);
		ed.edit((current) => {
			current.site = draft.site;
			current.pages = draft.pages;
			current.tasks = draft.tasks;
		});
		if (layout === 'links' || layout === 'gallery') {
			expect(pictureHidden(ed.profile)).toBe(true);
			ed.showPicture(ed.page, true);
			expect(pictureHidden(ed.profile)).toBe(false);
			expect(ed.profile?.style).toBeUndefined();
			ed.undo();
		}
		if (layout === 'music') {
			const album = ed.find('preview-album')!.node;
			expect(ed.typeOf(album)?.cardType).toBe('plyr-fm-collection');
			expect(ed.doc.tasks).toEqual([]);
			ed.setLook(album, 'auto');
			expect(ed.find(album.id)!.node.style).toMatchObject({ look: 'auto' });
			ed.undo();
			expect(ed.find(album.id)!.node.style).toMatchObject({ look: 'album' });
		}
		if (layout === 'carousel') {
			const target = projectTarget(ed, projectPages[0].cover)!;
			ed.rename(
				ed.pages.find((page) => page.rkey === target.rkey)!,
				'New title'
			);
			expect(projectTarget(ed, projectPages[0].cover)?.title).toBe('New title');
		}
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const pages = ed.pages.map((entry) => ({
			uri: pageUri(ed.doc, entry.rkey),
			value: repo.records.get(`page.atmo.page/${entry.rkey}`)!.value
		}));
		const site = repo.records.get('page.atmo.site/self')!.value;
		expect(JSON.stringify({ site, pages })).not.toMatch(
			/did:example:|layoutStyle|layoutRole|blob:|data-layout-preview/
		);
		const published = async () =>
			loadView({
				did,
				path: '/',
				base: '/p/press.example.org',
				loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
			});
		const props = await published();
		const { body } = await render(Site, { props });
		expect(body).toContain('data-card-theme="Wobbly"');
		if (layout === 'links' || layout === 'gallery') {
			expect(body).not.toContain('profile-avatar');
			expect(body).toContain('profile-name');
		}
		if (layout === 'music') {
			expect(body).toContain('data-plyr="loading"');
			expect(body).toContain('David Hawk');
			expect(body).not.toMatch(/data-play-audio|\.mp3|<iframe|<audio/);
		}
		if (layout === 'carousel') {
			expect(body.match(/class="project-cover"/g)).toHaveLength(3);
			expect(body).toContain('href="/p/press.example.org/toucan"');
			expect(body).toContain('New title');
			const index = pages.findIndex((page) => page.value.path === '/toucan');
			delete site.navigation;
			delete pages[index].value.title;
			expect((await published()).view.covers?.[projectPages[0].cover]?.title).toBe('/toucan');
			pages.splice(index, 1);
			expect((await published()).view.covers).not.toHaveProperty(projectPages[0].cover);
		}
	}
);

it('ignores malformed optional settings', () => {
	expect(pictureHidden({ style: { hidePicture: 'true' } })).toBe(false);
	expect(sectionLook({ style: { section: { playAudio: 'true', audioCover: 'abc' } } })).toEqual({});
	expect(
		sectionLook({ style: { section: { playAudio: true, audioCover: 'unrelated] button' } } })
	).toEqual({ playAudio: true });
});
