import { readFileSync } from 'node:fs';
import type { PageNode } from '@atmo-dev/kit/page';
import { FakeRepo, pageUri } from '@atmo-dev/kit/page-editor/core';
import { describe, expect, it } from 'vitest';
import { EDITOR_SCOPE } from '#lib/atmo/theme.ts';
import { patchBlock } from '#lib/page/blocks.ts';
import { designs, suggested } from '#lib/page-editor/design/catalog.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { pointAtEditor } from './copy-theme.ts';
import { copyLayout, editSections } from './edit-draft.ts';
import { revive } from './edit-store.ts';
import { copy, siteOf } from './preview-content.ts';
import { previewLayouts } from './preview-layouts.ts';
import { projectPages } from './preview-projects.ts';
import { layouts, type LayoutId } from './SwitcherLayouts.ts';

const origin = 'https://atmo.page';
const ids = layouts.map(({ id }) => id);
const scoped = previewLayouts.filter((id) => id !== 'blog');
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
	profile?: { name?: string; description?: string },
	{ name, what }: Pick<typeof copy, 'name' | 'what'> = copy
) {
	const text = flat(nodes).map(({ id, content, label }) =>
		id === 'preview-kitty' ? label : ((content as { text?: string })?.text ?? '')
	);
	const lines = [profile?.name, profile?.description, ...text].join('\n').split('\n');
	expect(lines.filter((line) => line.replace(/^#+\s+/, '') === name)).toHaveLength(1);
	expect(lines.join('\n').split(what)).toHaveLength(2);
}
const load = async (url: string) =>
	new Blob([readFileSync(`static${url.slice(origin.length)}`)], { type: 'image/webp' });

describe('thirteen layouts for the same homepage', () => {
	it.each(ids)('%s: starts with the editable homepage identity', (layout) => {
		const site = siteOf(layout);
		expect(site.name).toBe('atmo.page');
		expect(site.description).toContain(copy.what);
		const profile = ['grid', 'links', 'gallery'].includes(layout) ? site : undefined;
		checkIntro(stored(layout).slice(0, 2), profile);
	});

	it.each(ids)('%s: has no sample identity, placeholder, made-up address or account', (layout) => {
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
		expect(copied.doc.site.value).toMatchObject(siteOf(layout));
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
		expect(ed.doc.site.value).toMatchObject(siteOf(layout));
		const nodes = () => ed.content as unknown as Node[];
		const profile = () => (ed.profile ? ed.doc.site.value : undefined);
		checkIntro(nodes(), profile());

		// Use the editor's content commands, without moving or rebuilding a single section.
		const replacement = { name: 'My notebook', what: 'Photographs and field notes.' };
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
			ed.setSiteText('description', replacement.what);
		} else {
			for (const node of flat(nodes())) {
				if (node.id === 'preview-kitty') {
					ed.setLabel(node as unknown as PageNode, replacement.name);
					continue;
				}
				const text = (node.content as { text?: string })?.text;
				if (!text) continue;
				const next = text
					.replace(/^(#+\s+)?atmo\.page$/m, `$1${replacement.name}`)
					.replace(copy.what, replacement.what);
				if (next !== text) ed.setText(node as unknown as PageNode, next);
			}
		}
		checkIntro(nodes(), profile(), replacement);
		expect(structure()).toEqual(before);
	});

	it.each(scoped)('%s: the page and its copy both load its rules', (layout) => {
		// The source: the test environment empties imported stylesheets.
		const source = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
		expect(source('./Preview.svelte')).toContain(`import './preview-${layout}.css'`);
		const theme = source('./copy-theme.ts');
		const [, name] = theme.match(`import (\\w+) from './preview-${layout}\\.css\\?raw'`)!;
		const rules = theme.slice(theme.indexOf('const rules = pointAtEditor('));
		expect(rules.slice(0, rules.indexOf(');'))).toMatch(new RegExp(`\\b${name}\\b`));
	});

	it.each(scoped)('%s: its rules stay on its own page, here and in a copy', (layout) => {
		const css = readFileSync(new URL(`./preview-${layout}.css`, import.meta.url), 'utf8');
		const scope = `[data-layout-preview='${layout}']`;
		for (const [rules, root] of [
			[css, "[data-atmo-site='home-preview']"],
			[pointAtEditor(css), EDITOR_SCOPE]
		]) {
			const outer = selectors(rules);
			expect(outer.length).toBeGreaterThan(0);
			for (const selector of outer) {
				expect(selector).toContain(root);
				expect(selector).toContain(scope);
			}
		}
	});
});

/** Every selector that is not nested in another rule. Media and container queries are opened. */
function selectors(css: string): string[] {
	const found: string[] = [];
	let depth = 0;
	let start = 0;
	let inside = Infinity;
	const text = css.replace(/\/\*.*?\*\//gs, '');
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '{') {
			const head = text.slice(start, i).trim();
			if (depth < inside && !head.startsWith('@')) {
				found.push(...head.split(/,(?![^(]*\))/).map((part) => part.trim()));
				inside = depth + 1;
			}
			depth++;
			start = i + 1;
		} else if (text[i] === '}') {
			depth--;
			if (depth < inside) inside = Infinity;
			start = i + 1;
		} else if (text[i] === ';') start = i + 1;
	}
	return found;
}
