/** Orbit: a sleeve, the three recordings, and the notes on the reverse. */
import {
	block,
	siteOf,
	grid,
	photo,
	place,
	SITE,
	written,
	type Section
} from './preview-content.ts';
import { prose } from './preview-notes.ts';

const display = (id: string, text: string, verticalAlign = 'center') =>
	written(
		id,
		'text',
		{ text },
		{ style: { surface: 'transparent', look: 'display', verticalAlign } }
	);
const track = (id: string, title: string, duration: string) =>
	written(id, 'link', {
		href: `${SITE}/home/preview/music/${id}.mp3`,
		title: `${title} · ${duration}`
	});

const sleeve = siteOf('music');
export const music = (): Section[] => [
	grid(
		'release',
		[
			place(photo('orbit'), [0, 0, 5, 5], [0, 0, 4, 4]),
			place(display('record', 'Orbit', 'bottom'), [5, 0, 3, 3], [4, 0, 4, 2]),
			place(display('name-page', sleeve.name), [5, 3, 3, 2], [4, 2, 4, 1]),
			place(display('intro', sleeve.description), [0, 5, 8, 2], [4, 3, 4, 1])
		],
		{ width: 'wide', space: 'compact' }
	),
	block(
		'tracks',
		'links',
		[
			track('near-side', 'Near Side', '0:38'),
			track('transit', 'Transit', '0:38'),
			track('afterglow', 'Afterglow', '0:31')
		],
		undefined,
		{ width: 'wide', space: 'compact' }
	),
	prose(
		'liner',
		'## Liner notes\n\nI started with the swaying keys on *Near Side*. On *Transit*, listen for the two bars where the drums drop out and the plucked synths keep time. *Afterglow* is in 6/8. With headphones on, you can follow the echoes from ear to ear.'
	),
	prose(
		'sleeve',
		'## Music & artwork\n\nThree miniatures for synthesizer, made without samples. The sleeve was drawn in code, with fifteen fine lines tracing each planet’s path.'
	)
];
