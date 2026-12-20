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
import { replaceSide } from '#lib/page/split.ts';
import View from './View.svelte';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const host: PageViewHost = {
	did,
	blobUrl: (_, blob) => `https://assets.example/${blob.ref.$link}`
};
function draw(
	kind: ViewProps['kind'],
	children: AnyNode[],
	options: ViewProps['options'] = {},
	isMobile = false
) {
	const items = children.map((n) =>
		toLeaf(n, { did, todo: [], platformHex: () => undefined, detectPlatform: () => null })!
	);
	return render(View, {
		props: { id: 's', kind, items, options, isMobile },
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
	it('emits phone placement before hydration but rejects partial, fractional and out-of-range overrides', () => {
		const phoneFrame = { x: 0, y: 1000, zoom: 400 };
		for (const frame of [
			{},
			{ ...phoneFrame, x: -1 },
			{ ...phoneFrame, y: 1001 },
			{ ...phoneFrame, zoom: 401 },
			{ ...phoneFrame, x: 0.1 },
			{ ...phoneFrame, y: '100' }
		]) {
			expect(appearance({ phoneFrame: frame }, true).phoneFrame).toBeUndefined();
		}
		for (const phonePosition of [9, -1, 0.2, '0', null])
			expect(appearance({ phonePosition }, true).phonePosition).toBeUndefined();
		const opts = { position: 8, phonePosition: 0, phoneFrame };
		const html = draw('hero', [line('Morning')], opts);
		expect(html).toContain('data-placement="end"');
		expect(html).toMatch(/--phone-align:\s*left/);
		expect(draw('hero', [line('Morning')], opts, true)).toContain('data-placement="start"');
		expect(draw('split', [line('Morning')], opts, true)).not.toContain('data-phone-position');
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
	it('refuses to replace an ambiguous or unfamiliar side', () => {
		const [replacement] = blank(1);
		const [first, second, extra] = blank(3);
		const marked = { ...first, style: { ...first.style, splitSide: 'copy' } };
		for (const children of [
			[first, second, extra],
			[marked, second],
			[{ ...first, style: { ...first.style, splitSide: 'future' } }],
			[{ ...first, kind: 'container' as const, children: [extra] }]
		]) {
			const split = { id: 'split', kind: 'container' as const, children };
			expect(replaceSide(split, 'copy', replacement)).toBeUndefined();
			expect(replaceSide(split, 'copy')).toBeUndefined();
		}
	});
	it('stores two independent cards through edits, duplication, undo and publication', async () => {
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const repo = new FakeRepo(did);
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start('links');
		ed.setSeveral(true);
		const id = ed.addSection('links', 'split');
		const section = () => ed.find(id)!.node;
		const choose = (split: 'copy' | 'media') => {
			ed.slot = { section: id, split, page: ed.open, original: section() };
		};
		choose('copy');
		const button = ed.fitting.find((e) => e.type.cardType === 'button')!;
		expect(
			ed.addElement(button, { href: 'https://example.org/tickets', text: 'Book' })
		).toHaveProperty('id');
		choose('media');
		const text = ed.fitting.find((e) => e.type.cardType === 'text')!;
		const result = ed.addElement(text, { text: 'Draft' });
		if ('error' in result) throw new Error(result.error);
		const node = ed.find(result.id)!.node;
		expect(ed.editCard(node, { ...ed.settingsOf(node), text: 'Opening night' })).toBeUndefined();
		const before = section();
		choose('media');
		ed.setBlock(section(), { side: 'right' });
		expect(ed.addElement(text, { text: 'Stale' })).toHaveProperty('error');
		ed.slot = null;
		ed.undo();
		expect(section()).toEqual(before);
		const copy = ed.transferSection(section())!;
		expect(ed.find(copy)!.node.children?.map((n) => n.id)).not.toEqual(
			before.children?.map((n) => n.id)
		);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(stored)).toEqual([]);
		for (const key of [id, copy]) {
			const block = (stored.sections as AnyNode[]).find((n) => n.id === key)!;
			expect(block.children).toHaveLength(2);
			const html = draw('split', block.children!);
			expect(html).toContain('Opening night');
			expect(html).toContain('https://example.org/tickets');
			expect(html).toContain('data-split-side="media"');
			expect(html).not.toContain('Change card');
		}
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
		const phoneFrame = { x: 650, y: 100, zoom: 210 };
		ed.setBlock(section(), { phoneFrame });
		expect(upload()).toBe(original);
		expect(urls[1]).not.toBe(urls[0]);
		expect(ed.settingsOf(photo()).alt).toBe('A pixel');
		expect(photo().style).not.toMatchObject({ imageFrame: { zoom: 175 } });
		expect(section().style).not.toMatchObject({ block: { phoneFrame } });
		ed.undo();
		expect(photo().id).toBe(original);
		const children = blank(2);
		children[0].content = { $type: 'page.atmo.content#text', text: 'My photo' };
		ed.replaceBlock({ ...section(), children: [...children, photo()] });
		ed.slot = { section: id, split: 'copy', page: ed.open, original: section() };
		expect(ed.addElement(ed.fitting.find((e) => e.type.cardType === 'clock')!)).toHaveProperty(
			'id'
		);
		expect(ed.pageTasks).toHaveLength(1);
		expect(photo().id).toBe(original);
		ed.slot = { section: id, split: 'media', page: ed.open, original: section() };
		expect(ed.addElement(ed.fitting.find((e) => e.type.cardType === 'text')!)).toHaveProperty('id');
		expect(ed.pageTasks).toHaveLength(0);
		ed.undo();
		ed.undo();
		expect(photo().id).toBe(original);
		ed.setBlock(section(), { side: 'right', photoWidth: 41 });
		expect(ed.pageTasks).toHaveLength(1);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const stored = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(stored)).toEqual([]);
		expect(JSON.stringify(stored)).not.toContain('blob:');
		const block = (stored.sections as AnyNode[]).find((n) => n.id === id)!;
		const opts = { side: 'right', photoWidth: 41, phoneFrame };
		expect(block.style).toMatchObject({ block: opts });
		const html = draw('split', block.children!, opts);
		expect(html).toContain('--phone-x: 65%');
		expect(draw('split', block.children!, opts, true)).toContain('--crop-scale: 2.1');
		expect(html).toMatch(/--first:\s*59fr/);
		expect(html).toMatch(/--last:\s*41fr/);
		expect(html).toContain('My photo');
		expect(html).toContain('alt="A pixel"');
		expect(html).toContain('--crop-scale: 1.75');
		expect(html).toContain('https://assets.example/');

		// Change both sides of this saved Split, then replace one of the files
		// again. The two uploads and their separate descriptions must survive.
		for (const split of ['media', 'copy'] as const) {
			ed.slot = { section: id, split, page: ed.open, original: section() };
			ed.addImageFile(file);
			const node = ed.selectedNode!;
			const task = ed.pageTasks.find((t) => t.node === node.id);
			if (task?.kind !== 'uploadImage') throw new Error('Missing local image');
			urls.push(task.url);
			expect(ed.editCard(node, { ...ed.settingsOf(node), alt: `Photo ${split}` })).toBeUndefined();
		}
		ed.addImageFile(file, ed.selectedNode!);
		for (const task of ed.pageTasks) if (task.kind === 'uploadImage') urls.push(task.url);
		expect(ed.pageTasks).toHaveLength(2);
		expect((await ed.core.save()).error).toBeFalsy();
		const pair = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(pair)).toEqual([]);
		expect(JSON.stringify(pair)).not.toContain('blob:');
		const saved = (pair.sections as AnyNode[]).find((n) => n.id === id)!;
		const images = draw('split', saved.children!);
		expect(images).toContain('alt="Photo media"');
		expect(images).toContain('alt="Photo copy"');
		expect(images).not.toContain('My photo');
	});
});
