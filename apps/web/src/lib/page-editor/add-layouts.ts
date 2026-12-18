import { isBlock } from '../page/blocks.ts';
import { blockEditor } from '../page-blocks/editor.ts';
import { sections, type SectionKind } from '../page/sections.ts';

// A single item, a live list and a paragraph are created from their content, not empty wrappers.
const choices: [SectionKind, string, string][] = [
	['grid', 'Grid', 'cards bento tiles mosaic'],
	['links', 'List', 'links cards column stack rows'],
	['split', 'Split', 'columns two side by side feature about photo'],
	['hero', 'Hero', 'banner headline introduction cover landing call to action'],
	['gallery', 'Gallery', 'images photos portfolio slideshow masonry'],
	['carousel', 'Carousel', 'slider horizontal scroll cards'],
	['divider', 'Divider', 'line horizontal space separator stars wave'],
	['quote', 'Quote', 'testimonial pull writing'],
	['accordion', 'Accordion', 'questions faq details answers'],
	['projects', 'Projects', 'portfolio work apps showcase directory case studies'],
	['timeline', 'Timeline', 'history resume cv dated entries'],
	['marquee', 'Marquee', 'ticker scrolling logos'],
	['canvas', 'Canvas', 'freeform whiteboard board drawing sketch infinite moodboard'],
	['collage', 'Collage', 'poster drawing scrapbook'],
	['zine', 'Zine', 'magazine album book pages'],
	['neighbors', 'Neighbors', 'blogroll neighbours friends people credits sites'],
	['buttons', 'Badges', '88x31 buttons'],
	['guestbook', 'Guestbook wall', 'messages comments visitors replies'],
	['webring', 'Webring', 'ring friends sites'],
	['now', 'Now', 'personal updates status listening']
];
export const layouts = choices.flatMap(([id, name, keywords]) => {
	if (id === 'projects' && !isBlock(id)) return [];
	const choice = sections[id].create[0];
	if (!choice || !('preset' in choice) || (isBlock(id) && !blockEditor(id))) return [];
	return [{ id, name, keywords: `layout ${keywords}`, preset: choice.preset }];
});
