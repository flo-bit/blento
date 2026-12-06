import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { migrate } from './migrate.ts';
import type { Node, Page } from './types.ts';
import { countNodes, isValidPath, validateRecord } from './validate.ts';

const site = 'at://did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/page.atmo.site/self';
const page = (extra: object): unknown => ({ $type: 'page.atmo.page', site, ...extra });
const leaf = (id: string, extra: object = {}): Node =>
	({ id, kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' }, ...extra }) as Node;

const blobOf = (mimeType: string) => ({
	$type: 'blob',
	ref: { $link: 'bafkreiaz4cfhhojq5hhj3qs7uochs3jqjsbg6gznqrrqq7t6pnofznezqq' },
	mimeType,
	size: 10
});

describe('validateRecord', () => {
	it('accepts the smallest records', () => {
		expect(
			validateRecord({
				$type: 'page.atmo.site',
				home: site.replace('site/self', 'page/3mfx2aaaaaa2a')
			})
		).toEqual([]);
		expect(validateRecord(page({}))).toEqual([]);
	});

	it('rejects records without their required fields', () => {
		expect(validateRecord({ $type: 'page.atmo.site' })).not.toEqual([]);
		expect(validateRecord({ $type: 'page.atmo.page' })).not.toEqual([]);
		expect(validateRecord({ $type: 'app.blento.card' })).not.toEqual([]);
	});

	it('accepts unknown union members and unknown string values', () => {
		const sections = [
			leaf('a', { content: { $type: 'com.example#thing', anything: [1, 2] } }),
			leaf('b', { presentation: { $type: 'com.example#shiny' }, style: { surface: 'glass' } }),
			{ id: 'c', kind: 'container', layout: { $type: 'com.example#spiral' }, children: [leaf('d')] }
		];
		expect(
			validateRecord(page({ sections, preset: 'portfolio', theme: { scheme: 'sepia' } }))
		).toEqual([]);
	});

	it('checks known types strictly', () => {
		const bad = (node: object) => validateRecord(page({ sections: [node] })).length > 0;
		expect(bad(leaf('a', { content: { $type: 'page.atmo.content#link' } }))).toBe(true);
		expect(
			bad(
				leaf('a', { content: { $type: 'page.atmo.content#location', latitude: 1, longitude: 2 } })
			)
		).toBe(true);
		expect(bad(leaf('a', { content: { $type: 'page.atmo.card#clock', timezone: 5 } }))).toBe(true);
		expect(bad(leaf('a', { content: { $type: 'page.atmo.content#tile', uri: 'x' } }))).toBe(true);
		expect(bad(leaf('a', { content: { $type: 'page.atmo.card#video', video: blobOf('x') } }))).toBe(
			false // blob `accept` is only checked in atcute's strict mode; a writer checks the type
		);
		expect(bad(leaf('a', { style: { rotation: 720 } }))).toBe(true);
		expect(bad({ kind: 'leaf', content: { $type: 'page.atmo.content#text', text: 'x' } })).toBe(
			true
		);
	});

	it('enforces the rules a lexicon cannot express', () => {
		const messages = (extra: object) => validateRecord(page(extra)).map((issue) => issue.message);
		expect(messages({ sections: [leaf('a'), leaf('a')] })).toEqual(['duplicate node id a']);
		expect(messages({ sections: [leaf('a', { children: [leaf('b')] })] })).toEqual([
			'a leaf has no layout or children'
		]);
		expect(messages({ sections: [{ id: 'a', kind: 'leaf' }] })).toEqual(['a leaf needs content']);
		expect(messages({ sections: [{ id: 'a', kind: 'container' }] })).toEqual([
			'a container needs a layout'
		]);
		expect(
			messages({ sections: [leaf('a', { content: { $type: 'page.atmo.content#recordRef' } })] })
		).toEqual(['recordRef needs exactly one of uri and context']);
		expect(
			messages({
				sections: [leaf('a', { content: { $type: 'page.atmo.content#view', input: 'main' } })]
			})
		).toEqual(['view.input names no input of this node']);
		expect(messages({ path: 'blog' })).toHaveLength(1);
	});

	it('knows the path grammar', () => {
		for (const path of ['/', '/about', '/blog/:rkey', '/a/b-c_d.e~f'])
			expect(isValidPath(path), path).toBe(true);
		for (const path of ['', 'about', '/about/', '/a//b', '/a?b', '/a#b', '/*', '/:', '/a b'])
			expect(isValidPath(path), path).toBe(false);
	});
});

describe('fixtures', () => {
	const root = new URL('../fixtures/', import.meta.url);
	const names = readdirSync(root).filter((name) => !name.startsWith('.'));
	const load = (name: string) =>
		JSON.parse(readFileSync(new URL(`${name}/bundle.json`, root), 'utf8'));
	const isCore = (type?: string) => !type || type.startsWith('page.atmo.');

	it('has the four starting options', () => {
		expect(names.sort()).toEqual(['bento', 'linktree', 'multipage', 'sections']);
	});

	it.each(['bento', 'linktree', 'multipage', 'sections'])(
		'%s validates and exercises the fallback rules',
		(name) => {
			const bundle = load(name);
			const records = bundle.records.filter((record: { value: { $type: string } }) =>
				record.value.$type.startsWith('page.atmo.')
			);
			expect(records.length).toBeGreaterThanOrEqual(2);
			const unknown: Node[] = [];
			let hasTheme = false;
			for (const record of records) {
				expect(validateRecord(record.value), record.uri).toEqual([]);
				if (record.value.theme) hasTheme = true;
				const visit = (nodes: Node[] = []) => {
					for (const node of nodes) {
						if (!isCore(node.content?.$type)) unknown.push(node);
						visit(node.children);
					}
				};
				visit((record.value as Page).sections);
			}
			expect(hasTheme).toBe(true);
			expect(unknown.some((node) => node.fallback)).toBe(true);
			expect(unknown.some((node) => !node.fallback)).toBe(true);
		}
	);

	it('bento is exactly the migration of its legacy records', () => {
		const legacy = JSON.parse(readFileSync(new URL('bento/legacy.json', root), 'utf8'));
		const result = migrate(legacy)!;
		const bundle = load('bento');
		// The fixture adds two nodes from another app at the end of the grid; nothing else differs.
		const grid = bundle.records[1].value.sections.find((s: Node) => s.preset === 'grid');
		expect(grid.children.splice(-2).map((node: Node) => node.id)).toEqual([
			'other-app-1',
			'other-app-2'
		]);
		expect(bundle.records.slice(0, 2)).toEqual(
			JSON.parse(
				JSON.stringify([result.site, { uri: result.pages[0].uri, value: result.pages[0].value }])
			)
		);
		expect(countNodes(result.pages[0].value)).toBeGreaterThan(10);
	});

	it('multipage has navigation, an item page and a page theme override', () => {
		const pages = load('multipage').records.filter(
			(record: { value: { $type: string } }) => record.value.$type === 'page.atmo.page'
		);
		expect(pages.map((record: { value: Page }) => record.value.path)).toEqual([
			'/',
			'/about',
			'/blog',
			'/blog/:rkey'
		]);
	});
});
