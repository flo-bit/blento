import { blankSection, profileNode, type FirstKind } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import type { PresetId } from '@atmo-dev/kit/page-theme';
import { type BlockKind, type BlockOptions, patchBlock } from '../page/blocks.ts';
import { withSectionLook, type SectionLook } from '../page/section-look.ts';

// Starters are just a one-time arrangement. Nothing is locked after creation.
export const simpleLayouts = ['grid', 'links', 'gallery', 'carousel', 'hero', 'collage'] as const;
export type SimpleLayout = (typeof simpleLayouts)[number];
export const isSimpleLayout = (kind: string): kind is SimpleLayout =>
	simpleLayouts.some((id) => id === kind);
/**
 * No longer offered for a new section or as a conversion target. Sections saved with one of
 * these still open, edit, duplicate and restore as before, as do templates that contain them.
 */
const retired = [
	'canvas',
	'collage',
	'zine',
	'neighbors',
	'buttons',
	'guestbook',
	'webring',
	'now',
	'timeline'
];
export const isRetired = (kind: string) => retired.includes(kind);

type Part = { kind: BlockKind; look?: SectionLook; options?: BlockOptions };
interface Recipe {
	label: string;
	hint: string;
	profile: boolean;
	preset: PresetId;
	parts: Part[];
}
export const recipes = {
	photographer: {
		label: 'Photography',
		preset: 'minimal-1',
		hint: 'A wide, flowing photo gallery.',
		profile: true,
		parts: [
			{ kind: 'gallery', options: { layout: 'Masonry', rounded: false }, look: { width: 'wide' } }
		]
	},
	portfolio: {
		label: 'Portfolio',
		preset: 'classic-1',
		hint: 'An introduction, work and timeline.',
		profile: false,
		parts: [
			{ kind: 'split', options: { side: 'right' } },
			{ kind: 'gallery', options: { layout: 'Justified' }, look: { width: 'wide' } },
			{ kind: 'timeline', look: { width: 'narrow' } }
		]
	},
	landing: {
		label: 'Product',
		preset: 'classic-1',
		hint: 'A headline, feature and FAQ.',
		profile: false,
		parts: [
			{ kind: 'hero', look: { width: 'full', space: 'flush' }, options: { height: 'tall' } },
			{ kind: 'split', options: { shape: 'landscape' }, look: { space: 'airy' } },
			{ kind: 'accordion', look: { width: 'narrow' } }
		]
	},
	scrapbook: {
		label: 'Scrapbook',
		preset: 'playful-1',
		hint: 'Arrange photos, text and stickers.',
		profile: false,
		parts: [{ kind: 'collage', look: { width: 'wide' }, options: { ratio: 'square' } }]
	},
	personal: {
		label: 'Personal',
		preset: 'playful-1',
		hint: 'Updates and favorite sites.',
		profile: true,
		parts: [
			{ kind: 'now', look: { width: 'narrow' } },
			{ kind: 'neighbors', look: { width: 'narrow' } }
		]
	},
	magazine: {
		label: 'Magazine',
		preset: 'minimal-1',
		hint: 'A cover, a zine and a pull quote.',
		profile: false,
		parts: [
			{ kind: 'hero', options: { tone: 'clear', height: 'compact', position: 3 } },
			{ kind: 'zine', look: { width: 'wide' } },
			{ kind: 'quote', options: { font: 'serif' } }
		]
	}
} satisfies Record<string, Recipe>;
export type RecipeId = keyof typeof recipes;
export type Starter = 'blank' | FirstKind | RecipeId;
export function isRecipe(kind: Starter): kind is RecipeId {
	return Object.hasOwn(recipes, kind);
}
export function recipeSections(id: RecipeId): PageNode[] {
	const recipe: Recipe = recipes[id];
	const sections: PageNode[] = recipe.profile ? [profileNode('top') as PageNode] : [];
	for (const { kind, look, options } of recipe.parts) {
		const node = { ...blankSection('links', kind), preset: kind };
		delete node.style;
		sections.push(withSectionLook(options ? patchBlock(node, options) : node, look ?? {}));
	}
	return sections;
}
