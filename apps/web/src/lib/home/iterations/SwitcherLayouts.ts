import type { SimpleLayout } from '#lib/page-editor/recipes.ts';
import type { PreviewLayout } from './preview-layouts.ts';

/**
 * A hero or a collage is a section, not a page. Journal opens with a hero. Canvas keeps its
 * records and style here but is not in `layouts`, so the homepage does not offer it.
 */
export type LayoutId =
	PreviewLayout | Exclude<SimpleLayout, 'hero' | 'collage'> | 'canvas' | 'blank';

type Tone = 'pop' | 'strong' | 'mid' | 'soft';
/** One block of a miniature, on an 80 × 60 page. */
export type Block = { box: [x: number, y: number, w: number, h: number]; tone: Tone } & {
	round?: number;
	turn?: number;
};

const block = (tone: Tone, ...box: Block['box']): Block => ({ tone, box, round: 1.5 });
const dot = (x: number, y: number, size: number, tone: Tone = 'strong'): Block => ({
	tone,
	box: [x, y, size, size],
	round: size / 2
});
const line = (x: number, y: number, w: number, tone: Tone = 'mid'): Block => ({
	tone,
	box: [x, y, w, 2],
	round: 1
});
const title = (x: number, y: number, w: number): Block => ({
	tone: 'strong',
	box: [x, y, w, 4.5],
	round: 1.5
});
/** The name and introduction most layouts start with. */
const top = [title(28, 7, 24), line(32, 14.5, 16)];

/** In the order of the fan: familiar starts between the pages with a subject of their own. */
export const layouts: { id: LayoutId; name: string; blocks?: Block[] }[] = [
	{
		id: 'grid',
		name: 'Blento',
		blocks: [
			title(6, 7, 15),
			line(6, 15, 14),
			line(6, 20, 10),
			block('mid', 25, 7, 23, 22),
			block('soft', 50, 7, 11, 10),
			block('soft', 63, 7, 11, 10),
			block('pop', 50, 19, 24, 10),
			block('soft', 25, 31, 23, 22),
			block('mid', 50, 31, 11, 22),
			block('soft', 63, 31, 11, 22)
		]
	},
	{ id: 'blank', name: 'Blank', blocks: [] },
	{ id: 'music', name: 'Music' },
	{
		id: 'links',
		name: 'Links',
		blocks: [
			...top,
			...[21.5, 30, 38.5, 47].map((y, i) => ({
				...block(i ? 'soft' : 'pop', 20, y, 40, 6.5),
				round: 3.25
			}))
		]
	},
	{ id: 'magazine', name: 'Magazine' },
	{
		id: 'gallery',
		name: 'Gallery',
		blocks: [
			...top,
			block('mid', 6, 22, 41, 16),
			block('pop', 49, 22, 25, 16),
			block('soft', 6, 40, 24, 14),
			block('mid', 32, 40, 42, 14)
		]
	},
	{
		id: 'carousel',
		name: 'Projects',
		blocks: [
			title(6, 5, 28),
			line(6, 12, 20),
			block('mid', 6, 18, 22, 18),
			block('pop', 30, 18, 22, 18),
			block('soft', 54, 18, 32, 18),
			title(6, 43, 20),
			line(6, 50, 24),
			block('mid', 38, 41, 36, 25)
		]
	},
	{ id: 'essay', name: 'Photo essay' },
	{
		id: 'mosaic',
		name: 'Studio',
		blocks: [
			block('soft', 6, 5, 19, 25),
			title(30, 6, 15),
			title(38, 14, 18),
			line(38, 22, 22),
			{ ...block('pop', 38, 27, 9, 3), round: 1.5 },
			title(6, 50, 14),
			line(6, 56.5, 11),
			block('mid', 30, 36, 44, 30)
		]
	},
	{
		id: 'strip',
		name: 'Journal',
		blocks: [
			{ ...block('soft', 0, 0, 80, 23), round: 0 },
			title(27, 6, 26),
			{ ...block('pop', 34, 14, 12, 4), round: 2 },
			block('mid', 6, 27, 27, 17),
			title(39, 31, 30),
			line(39, 38, 24),
			{ ...block('mid', 0, 48, 80, 12), round: 0 }
		]
	},
	{
		id: 'blog',
		name: 'Blog',
		blocks: [
			title(18, 6, 20),
			line(18, 14, 30),
			{ ...block('pop', 18, 19, 8, 2), round: 1 },
			...[27, 38, 49].flatMap((y) => [title(18, y, 34), line(18, y + 6, 42)])
		]
	},
	{ id: 'feed', name: 'Feed' }
];

/** Projects and Blog own extra pages and cross-page links. Never copy just their front page. */
export const pageLayouts = layouts.filter(({ id }) => id !== 'carousel' && id !== 'blog');

/**
 * Links made while Hero was a layout of its own open Journal, the page that starts with it.
 * Canvas is not offered for now; its links open Blento.
 */
const moved: Record<string, LayoutId> = { hero: 'strip', webspace: 'grid', canvas: 'grid' };

export const readLayout = (value: string | null): LayoutId =>
	layouts.find(({ id }) => id === value)?.id ??
	(value && Object.hasOwn(moved, value) ? moved[value] : 'grid');
