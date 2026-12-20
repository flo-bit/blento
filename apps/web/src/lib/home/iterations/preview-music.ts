/** Orbit is a listening journal, not the featured musician’s own site. */
import { withSectionLook } from '#lib/page/section-look.ts';
import { grid, place, siteOf, written, type Section } from './preview-content.ts';
import { prose } from './preview-notes.ts';

const journal = siteOf('music');
const heading = (id: string, text: string, look: string) =>
	written(
		id,
		'text',
		{ text, textAlign: look === 'display' ? 'left' : 'right' },
		{ style: { surface: 'transparent', look, verticalAlign: 'center' } }
	);

export const music = (): Section[] => [
	grid(
		'release',
		[
			place(heading('name-page', journal.name, 'display'), [0, 0, 3, 2], [0, 0, 2, 1]),
			place(heading('intro', journal.description, 'auto'), [3, 0, 3, 2], [2, 0, 6, 1]),
			place(
				written(
					'album',
					'plyr-fm-collection',
					{ href: 'https://plyr.fm/embed/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s' },
					{ style: { look: 'album' } }
				),
				[0, 2, 8, 13],
				[0, 1, 8, 4]
			)
		],
		{ width: 'normal', space: 'compact' }
	),
	withSectionLook(
		prose(
			'liner',
			'## Liner notes\n\nOn *demos*, [David Hawk](https://plyr.fm/u/eurocity.band) collects three sketches: a tape demo, a rain demo and a first day with a harmonica.'
		),
		{ width: 'normal' }
	)
];
