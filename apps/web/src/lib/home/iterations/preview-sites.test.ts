import { readFileSync } from 'node:fs';
import type { PageNode } from '@atmo-dev/kit/page';
import { FakeRepo, pageUri } from '@atmo-dev/kit/page-editor/core';
import { describe, expect, it } from 'vitest';
import { patchBlock } from '#lib/page/blocks.ts';
import { designs, suggested } from '#lib/page-editor/design/catalog.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { copyLayout, editSections } from './edit-draft.ts';
import { revive } from './revive.ts';
import { siteOf } from './preview-content.ts';
import { projectPages } from './preview-projects.ts';
import { layouts, type LayoutId } from './SwitcherLayouts.ts';

const origin = 'https://atmo.page';
const ids = layouts.map(({ id }) => id);
type Node = { id: string; content?: unknown; children?: Node[]; [field: string]: unknown };
const stored = (layout: LayoutId) => editSections(layout, origin) as unknown as Node[];
const flat = (nodes: Node[]): Node[] =>
	nodes.flatMap((node) => [node, ...flat(node.children ?? [])]);
const strings = (value: unknown): string[] =>
	typeof value === 'string'
		? [value]
		: value && typeof value === 'object'
			? Object.values(value).flatMap(strings)
			: [];
/** Count only the editable fields that supply the page, not URLs, alt text or hidden metadata. */
function checkIntro(
	nodes: Node[],
	profile: { name?: string; description?: string } | undefined,
	{ name, description }: ReturnType<typeof siteOf>
) {
	const text = flat(nodes).map(({ id, content, label }) =>
		id === 'preview-kitty' ? label : ((content as { text?: string })?.text ?? '')
	);
	const lines = [profile?.name, profile?.description, ...text].join('\n').split('\n');
	expect(lines.filter((line) => line.replace(/^#+\s+/, '') === name)).toHaveLength(1);
	expect(lines.join('\n').split(description)).toHaveLength(2);
}
const load = async (url: string) =>
	new Blob([readFileSync(`static${url.slice(origin.length)}`)], { type: 'image/webp' });

describe('homepage starters', () => {
	it('Blank opens a real editable page with only a profile', async () => {
		const { doc } = await copyLayout('blank', suggested(designs[0]), origin, load);
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		expect(ed.blank).toBe(false);
		expect(ed.profile).toBeTruthy();
		expect(ed.content).toHaveLength(0);
		expect(doc.tasks).toHaveLength(0);
	});
	it.each(ids.filter((id) => id !== 'blank'))(
		'%s: starts with its own editable identity, without marketing or editor links',
		(layout) => {
			const site = siteOf(layout);
			expect(site.name).not.toBe('atmo.page');
			expect(JSON.stringify([site, stored(layout)])).not.toMatch(
				/Free personal websites|Try the editor|\/edit\/try/
			);
			const profile = ['grid', 'links', 'gallery'].includes(layout) ? site : undefined;
			checkIntro(stored(layout).slice(0, 2), profile, site);
		}
	);

	it.each(ids)('%s: has no placeholder, made-up address or account', (layout) => {
		expect(strings(stored(layout)).join('\n')).not.toMatch(
			/\.example\b|example\.(com|org|net)|\.(test|invalid)\b|localhost|your[ -]?(name|handle)|href="#"|\b(pulp|issue|salt air|warm keyboard|lorem|placeholder)\b/i
		);
	});

	it('varies the composition, not just the words, colors or photos', () => {
		const shapes = new Map<string, LayoutId>();
		for (const id of ids) {
			const shape = stored(id).map(({ preset, children }) => ({
				preset,
				cells: children?.map(({ placement }) => placement).filter(Boolean)
			}));
			const key = JSON.stringify(shape);
			expect(shapes.get(key), `same composition as ${id}`).toBeUndefined();
			shapes.set(key, id);
		}
	});

	it.each(ids)('%s: a copy keeps its name, words and sections through a draft', async (layout) => {
		const copied = await copyLayout(layout, suggested(designs[0]), origin, load);
		if (layout === 'blank') expect(copied.doc.site.value.name).toBeUndefined();
		else expect(copied.doc.site.value).toMatchObject(siteOf(layout));
		// Written and read back as the browser's storage does.
		const doc = revive(structuredClone(copied.doc), copied.images);
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		const read = (nodes: Node[]) =>
			flat(nodes).map(({ id, preset, style, placement, content, layout }) => ({
				id,
				preset,
				style,
				placement,
				layout,
				// A photo is a local upload in a draft.
				content: (content as { image?: unknown })?.image ? undefined : content
			}));
		const draft = read(ed.content as unknown as Node[]).map((node) =>
			JSON.stringify(node.content ?? '').includes('blob:') ? { ...node, content: undefined } : node
		);
		const expected = stored(layout);
		if (layout === 'carousel') {
			for (const { cover, slug } of projectPages) {
				const target = ed.pages.find(({ value }) => value.path === `/${slug}`)!;
				const split = expected.find(({ children }) =>
					children?.some((child) => child.id === cover)
				)!;
				split.style = patchBlock(split as unknown as PageNode, {
					projectPage: pageUri(doc, target.rkey)
				}).style;
			}
		}
		expect(draft).toEqual(read(expected));
		if (layout === 'blank') expect(ed.doc.site.value.name).toBeUndefined();
		else expect(ed.doc.site.value).toMatchObject(siteOf(layout));
		const nodes = () => ed.content as unknown as Node[];
		const profile = () => (ed.profile ? ed.doc.site.value : undefined);
		const original = siteOf(layout);
		if (layout !== 'blank') checkIntro(nodes(), profile(), original);

		// Use the editor's content commands, without moving or rebuilding a single section.
		const replacement = { name: 'My notebook', description: 'Photographs and field notes.' };
		const structure = () =>
			read(nodes()).map(({ id, preset, style, placement, layout }) => ({
				id,
				preset,
				// Editing a label drops the empty style object on a photo.
				style: style ?? {},
				placement,
				layout
			}));
		const before = structure();
		if (ed.profile) {
			ed.setSiteText('name', replacement.name);
			ed.setSiteText('description', replacement.description);
		} else {
			for (const node of flat(nodes())) {
				if (node.id === 'preview-kitty') {
					ed.setLabel(node as unknown as PageNode, replacement.name);
					continue;
				}
				const text = (node.content as { text?: string })?.text;
				if (!text) continue;
				const next = text
					.replace(original.name, replacement.name)
					.replace(original.description, replacement.description);
				if (next !== text) ed.setText(node as unknown as PageNode, next);
			}
		}
		checkIntro(nodes(), profile(), replacement);
		expect(structure()).toEqual(before);
	});
});
