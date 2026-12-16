/** Orbit: a sleeve, the three recordings, and the notes on the reverse. */
import { block, copy, grid, photo, place, SITE, written, type Section } from './preview-content.ts';
import { prose } from './preview-notes.ts';

const display = (id: string, text: string) =>
	written(
		id,
		'text',
		{ text },
		{ style: { surface: 'transparent', look: 'display', verticalAlign: 'center' } }
	);
const row = (id: string, title: string, href: string) => written(id, 'link', { href, title });
const track = (id: string, title: string) => row(id, title, `${SITE}/home/preview/music/${id}.mp3`);

export const music = (origin = SITE): Section[] => [
	grid(
		'release',
		[
			place(display('name-page', copy.name), [0, 0, 4, 2], [4, 0, 4, 1]),
			place(display('intro', copy.what), [4, 0, 4, 2], [4, 1, 4, 1]),
			place(photo('orbit'), [0, 2, 8, 8], [0, 0, 4, 4]),
			place(display('record', 'Orbit'), [0, 10, 4, 2], [4, 2, 4, 1]),
			place(display('edition', 'Three electronic instrumentals'), [4, 10, 4, 2], [4, 3, 4, 1])
		],
		{ width: 'wide', space: 'compact' }
	),
	block(
		'tracks',
		'links',
		[track('near-side', 'Near Side'), track('transit', 'Transit'), track('afterglow', 'Afterglow')],
		undefined,
		{ width: 'full', space: 'compact' }
	),
	prose(
		'liner',
		'## Liner notes\n\nNear Side swings gently, with electric keys over a round bass line. The beat picks up in Transit as the plucked synths lock together. Count in six for Afterglow. The glassy mallet sounds leave a trail of echoes.'
	),
	prose(
		'sleeve',
		'## Music & artwork\n\nAll three pieces were written for this sleeve and synthesized without samples. The cover was drawn in code, with fifteen fine lines tracing each planet’s path.'
	),
	block('resources', 'links', [row('try', copy.try, `${origin}/edit/try`)], undefined, {
		width: 'wide',
		space: 'compact'
	})
];
