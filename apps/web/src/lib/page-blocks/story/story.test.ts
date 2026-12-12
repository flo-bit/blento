import { resolveObjectURL } from 'node:buffer';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { PAGE_HOST, type PageViewHost } from '#lib/page/context.ts';
import { toLeaf, type AnyNode } from '#lib/page/bridge/item.ts';
import type { ViewProps } from '../types.ts';
import { appearance, blank, groups, buttonNode, photoNode } from './story.ts';
import { attachPhoto } from './photo.ts';
import View from './View.svelte';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const host: PageViewHost = {
	did,
	blobUrl: (_, blob) => `https://assets.example/${blob.ref.$link}`
};
function draw(kind: ViewProps['kind'], children: AnyNode[], options: ViewProps['options'] = {}) {
	const items = children.map((n) =>
		toLeaf(n, { did, todo: [], platformHex: () => undefined, detectPlatform: () => null })!
	);
	return render(View, {
		props: { id: 's', kind, items, options, isMobile: false },
		context: new Map([[PAGE_HOST, host]])
	}).body;
}
const line = (text: string, id = crypto.randomUUID()) => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#text', text }
});
const action = (uri: string) => ({
	id: 'ticket',
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri, title: 'Book' },
	presentation: { $type: 'page.atmo.presentation#button' }
});

describe('story flow', () => {
	it('accepts integral split widths without replacing legacy presets on malformed values', () => {
		for (const photoWidth of [28, 41, 68])
			expect(appearance({ photoWidth }, false).photoWidth).toBe(photoWidth);
		for (const photoWidth of [27, 69, 32.1, '40%'])
			expect(appearance({ photoWidth, proportion: 'large' }, false)).toEqual(
				appearance({ proportion: 'large' }, false)
			);
	});
	it('ignores malformed options, escapes text and omits invalid destinations', () => {
		const bad = {
			overlay: Infinity,
			position: 1.5,
			side: [],
			height: 'url(example)',
			tone: ['accent']
		};
		expect(appearance(bad, true)).toEqual(appearance({}, true));
		const html = draw(
			'hero',
			[line('<img onerror=alert()>'), line(''), action('javascript:alert(0)')],
			bad
		);
		expect(html).toContain('&lt;img');
		expect(html).not.toMatch(/<img|javascript:|<a |url\(example\)|textarea/);
	});
	it('keeps links with their entry, even when titles repeat', () => {
		const first = [line('2018'), line('Work'), line(''), action('https://example.org')];
		const last = [line('2019'), line('Work'), line('More')];
		const rows = groups([...first, ...last] as Parameters<typeof buttonNode>[0][], 3, buttonNode);
		expect(rows).toEqual([first, last]);
		const html = draw('timeline', [...last, ...first]);
		expect(html.indexOf('2019')).toBeLessThan(html.indexOf('2018'));
		expect(html).toContain('href="https://example.org/"');
	});
	it('only emits real content and native expandable answers', () => {
		for (const kind of ['hero', 'split', 'accordion', 'timeline'] as const)
			expect(draw(kind, [line(''), line('')])).not.toContain('data-story');
		const html = draw('accordion', [line('Where?'), line('Here')], { expanded: true });
		expect(html).toContain('<details open');
		expect(html).toContain('<summary');
		expect(html).not.toContain('button');
	});
	it('saves a portable framed photo after replacement, undo and text edits', async ({
		onTestFinished
	}) => {
		const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
			const blob = resolveObjectURL(String(input));
			if (!blob) throw Error('Local images only');
			return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
		});
		const urls: string[] = [];
		onTestFinished(() => {
			fetch.mockRestore();
			urls.forEach((url) => URL.revokeObjectURL(url));
		});
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const repo = new FakeRepo(did);
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start('links');
		ed.setSeveral(true);
		const id = ed.addSection('links', 'split');
		const section = () => ed.find(id)!.node;
		const target = { page: ed.open, id, kind: 'split' };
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
		attachPhoto(ed, { ...target, page: 'another' }, file);
		expect(ed.pageTasks).toHaveLength(0);
		const upload = () => {
			attachPhoto(ed, target, file);
			expect(ed.pageTasks).toHaveLength(1);
			const task = ed.pageTasks[0];
			if (task.kind !== 'uploadImage') throw Error('Missing local image');
			urls.push(task.url);
			return task.node;
		};
		const original = upload();
		const photo = () => section().children!.find(photoNode)!;
		ed.setImageFrame(photo(), { x: 100, y: 300, zoom: 175, ratio: 'original' });
		expect(ed.editCard(photo(), { ...ed.settingsOf(photo()), alt: 'A pixel' })).toBeUndefined();
		expect(upload()).not.toBe(original);
		ed.undo();
		expect(photo().id).toBe(original);
		const children = blank(2);
		children[0].content = { $type: 'page.atmo.content#text', text: 'My photo' };
		ed.replaceBlock({ ...section(), children: [...children, photo()] });
		ed.setBlock(section(), { side: 'right', photoWidth: 41 });
		expect(ed.pageTasks).toHaveLength(1);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(stored)).toEqual([]);
		expect(JSON.stringify(stored)).not.toContain('blob:');
		const block = (stored.sections as AnyNode[]).find((n) => n.id === id)!;
		expect(block.style).toMatchObject({ block: { side: 'right', photoWidth: 41 } });
		const html = draw('split', block.children!, { side: 'right', photoWidth: 41 });
		expect(html).toMatch(/--first:\s*59fr/);
		expect(html).toMatch(/--last:\s*41fr/);
		expect(html).toContain('My photo');
		expect(html).toContain('alt="A pixel"');
		expect(html).toContain('--crop-scale: 1.75');
		expect(html).toContain('https://assets.example/');
	});
});
