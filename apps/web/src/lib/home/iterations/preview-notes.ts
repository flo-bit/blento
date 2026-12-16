import type { PageNode } from '@atmo-dev/kit/page';
import { withSectionLook } from '#lib/page/section-look.ts';
import {
	block,
	copy,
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

/** Working notes, newest first. Based on the homepage and editor changes in #449, #440 and #438. */
export const journal = (): Section[] => [
	grid(
		'masthead',
		[
			place(
				written(
					'name-atmo',
					'text',
					{ text: copy.name },
					{ style: { surface: 'transparent', look: 'display', verticalAlign: 'center' } }
				),
				[0, 0, 8, 2],
				[0, 0, 4, 1]
			),
			place(
				written(
					'notebook',
					'text',
					{ text: copy.what },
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
				'Tried painting this homepage the yellow of the church on Procida. On the whole page it was too much. On a few letters, with the blue of the harbor beside it, I liked it.\n\nI’m glad I can try colors on the page now. I can never tell from the little squares.'
			),
			photo('harbor')
		],
		{ side: 'right', photoWidth: 39, shape: 'landscape', position: 3, order: 'text' },
		{ width: 'wide', corners: 'square' }
	),
	prose(
		'fold',
		'## 14 December 2026\n\nOn the big screen I put a photograph beside a paragraph. On my phone the photograph came first, and I had to scroll to find out why I was looking at it. I moved the words up. Now the top of the dome just peeks out below the last line.'
	),
	block(
		'island',
		'split',
		[
			words('island-date', '13 December 2026'),
			words(
				'island-entry',
				'Made a little travel diary for the homepage. Two pictures of the same harbor, one from up by the dome and one almost level with the boats. I wrote about a woman at a bakery drawing a map on a paper bag.\n\nI made up the trip, but I did spend the afternoon building the diary in the guest editor. Never had to sign in.'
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
