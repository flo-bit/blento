import type { PageNode } from '@atmo-dev/kit/page';
import { withSectionLook } from '#lib/page/section-look.ts';
import {
	block,
	siteOf,
	grid,
	photo,
	place,
	words,
	written,
	type Section
} from './preview-content.ts';

/** A flowing text section: longer replacement notes grow without moving any cards by hand. */
export const prose = (id: string, text: string): Section =>
	withSectionLook(
		{
			id: `preview-${id}`,
			kind: 'leaf',
			preset: 'text',
			content: { $type: 'page.atmo.content#text', format: 'markdown', text }
		} as PageNode,
		{ width: 'wide', space: 'compact' }
	) as Section;

const diary = siteOf('strip');
export const journal = (): Section[] => [
	grid(
		'masthead',
		[
			place(
				written(
					'name-atmo',
					'text',
					{ text: diary.name },
					{ style: { surface: 'transparent', look: 'display', verticalAlign: 'center' } }
				),
				[0, 0, 8, 2],
				[0, 0, 4, 1]
			),
			place(
				written(
					'notebook',
					'text',
					{ text: diary.description },
					{ style: { surface: 'transparent', look: 'auto', verticalAlign: 'center' } }
				),
				[0, 2, 8, 2],
				[4, 0, 4, 1]
			)
		],
		{ width: 'wide', space: 'compact' }
	),
	block(
		'paint',
		'split',
		[
			words('paint-date', '15 December 2026'),
			words(
				'paint-entry',
				'I tried to mix the yellow of the church this morning. By the time I had it right, the sun had moved and the whole wall was pink.\n\nThe ferry ticket is still in my sketchbook, stuck to a patch of wet blue paint.'
			),
			photo('harbor')
		],
		{ side: 'right', photoWidth: 39, shape: 'landscape', position: 3, order: 'text' },
		{ width: 'wide', corners: 'square' }
	),
	prose(
		'fold',
		'## 14 December 2026\n\nI took the steps up to the old prison before breakfast. From there you can see the backs of all the houses on the harbor. Almost every roof has a little terrace, and almost every terrace has a lemon tree.'
	),
	block(
		'island',
		'split',
		[
			words('island-date', '13 December 2026'),
			words(
				'island-entry',
				'The woman at the bakery drew me a map on the bag my pastry came in. She marked the church with a tiny dome and the way down to the boats with a zigzag.\n\nBy the time I got to the water, the butter had soaked through to the other side.'
			),
			photo('quay')
		],
		{ side: 'left', photoWidth: 36, shape: 'landscape', position: 3, order: 'text' },
		{ width: 'wide', corners: 'square' }
	),
	prose(
		'credits',
		'Photographs of Procida by [Gabrielle Polita](https://unsplash.com/photos/bTvQBm8en3A) and [Laura Desjardins](https://unsplash.com/photos/qAVqFvESw6I).'
	)
];
