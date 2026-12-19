import { describe, expect, it } from 'vitest';
import { siteOf } from './preview-content.ts';
import { previewSections } from './preview-layouts.ts';
import { projectPages } from './preview-projects.ts';

type Node = {
	id: string;
	label?: string;
	preset?: string;
	content?: { text?: string; uri?: string; image?: { ref: { $link: string } } };
	children?: Node[];
};
const pages = ['carousel', 'mosaic', 'strip'] as const;
const read = (layout: (typeof pages)[number]) => previewSections(layout) as unknown as Node[];
const texts = (node: Node) =>
	[node, ...(node.children ?? [])].flatMap(({ content }) => content?.text ?? []);

describe('Projects, Studio and Journal as starters', () => {
	it.each(pages)(
		'%s: one whole editable name, one introduction and no second editor link',
		(layout) => {
			const page = read(layout);
			const words = page.flatMap(texts);
			const site = siteOf(layout);
			expect(words.filter((text) => text === site.name)).toHaveLength(1);
			expect(words.filter((text) => text.includes(site.description))).toHaveLength(1);
			expect(JSON.stringify(page)).not.toMatch(/edit\/try|github\.com/);
		}
	);
	it.each(pages)('%s: fills both halves of every Split', (layout) => {
		for (const section of read(layout).filter(({ preset }) => preset === 'split')) {
			expect(texts(section)).toHaveLength(2);
			expect(section.children?.filter(({ content }) => content?.image)).toHaveLength(1);
		}
	});
	it('Projects: one image per destination in menu order, no duplicate title fields', () => {
		const index = read('carousel');
		expect(index.at(-1)?.id).toBe('preview-mirror');
		const covers = index.flatMap(
			({ children }) => children?.filter((item) => item.content?.image) ?? []
		);
		expect(covers.map(({ id }) => id)).toEqual(projectPages.map(({ cover }) => cover));
		expect(covers.map(({ content }) => content?.image?.ref.$link)).toEqual([
			'toucan',
			'shoal',
			'beetle'
		]);
		for (const { title } of projectPages) expect(index.flatMap(texts)).not.toContain(title);
	});
	it.each(projectPages)(
		'$title: the print, an editable note and three separate process images',
		({ sections, slug, title }) => {
			const page = sections() as unknown as Node[];
			expect(page.map(({ preset }) => preset)).toEqual(['split', 'carousel']);
			const [print, process] = page;
			expect(texts(print)).toHaveLength(2);
			expect(texts(print)).not.toContain(title);
			expect(print.children?.find(({ content }) => content?.image)?.content?.image?.ref.$link).toBe(
				slug
			);
			const proofs = process.children?.map(({ content }) => content?.image?.ref.$link);
			expect(proofs).toEqual(
				{
					toucan: ['vermilion', 'ultramarine', 'key'],
					shoal: ['shoal-one', 'shoal-turn', 'shoal-offset'],
					beetle: ['beetle-half', 'beetle-pair', 'beetle-seam']
				}[slug]
			);
			expect(process.children?.every(({ label }) => label?.trim())).toBe(true);
		}
	);
	it('Journal: the dated entries are readable inline, including the one with no illustration', () => {
		const [, ...sections] = read('strip');
		const entries = sections.slice(0, 3);
		expect(entries.map(({ preset }) => preset)).toEqual(['split', 'text', 'split']);
		for (const [i, entry] of entries.entries()) {
			const text = texts(entry).join('\n');
			expect(text.replace(/^## /, '')).toMatch(new RegExp(`^${15 - i} December 2026\\n`));
			expect(text.length).toBeGreaterThan(180);
		}
	});
});
