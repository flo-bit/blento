import { isBlock } from '../page/blocks.ts';
import { blockEditor } from '../page-blocks/editor.ts';
import { sections, type SectionKind } from '../page/sections.ts';

// A single item, a live list and a paragraph are created from their content, not empty wrappers.
// Arrangements place any content. Sections have a purpose and roles of their own.
const choices: [SectionKind, string, string, 'Arrangements' | 'Sections'][] = [
	['grid', 'Grid', 'cards bento tiles mosaic', 'Arrangements'],
	['links', 'List', 'links cards column stack rows', 'Arrangements'],
	[
		'gallery',
		'Gallery',
		'images photos portfolio tiles masonry justified carousel slider horizontal scroll cards filmstrip slideshow',
		'Arrangements'
	],
	['split', 'Split', 'columns two side by side feature about photo', 'Arrangements'],
	['hero', 'Hero', 'banner headline introduction cover landing call to action', 'Sections'],
	['quote', 'Quote', 'testimonial pull writing', 'Sections'],
	['accordion', 'Accordion', 'questions faq details answers', 'Sections'],
	['projects', 'Projects', 'portfolio work apps showcase directory case studies', 'Sections'],
	['marquee', 'Marquee', 'ticker scrolling logos', 'Sections'],
	['divider', 'Divider', 'line horizontal space separator stars wave', 'Sections']
];
export const layoutGroups = ['Arrangements', 'Sections'] as const;
export const layouts = choices.flatMap(([id, name, keywords, group]) => {
	if (id === 'projects' && !isBlock(id)) return [];
	const choice = sections[id].create[0];
	if (!choice || !('preset' in choice) || (isBlock(id) && !blockEditor(id))) return [];
	return [{ id, name, group, keywords: `layout ${keywords}`, preset: choice.preset }];
});
