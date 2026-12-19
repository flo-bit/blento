import { block, siteOf, grid, photo, place, written, type Section } from './preview-content.ts';

const line = (id: string, text: string) =>
	written(
		id,
		'text',
		{ text },
		{ style: { surface: 'transparent', look: 'display', verticalAlign: 'center' } }
	);

const cover = siteOf('magazine');
const stories = [
	[
		'The long way up',
		'There are 86 steps to the reading room. Halfway up, the staircase turns and a strip of sky opens between two buildings. There’s a bench there, just wide enough for one person.'
	],
	[
		'A shortcut through the market',
		'Before eight, the flower stalls are still setting up. By nine the buckets stretch halfway across the pavement and the shortcut takes twice as long.'
	],
	[
		'The soundtrack',
		'Every morning at seven a piano student on the fourth floor starts practicing scales. On the way home we heard the same few notes, this time in the middle of a waltz.'
	]
];

export const magazine = (): Section[] => [
	grid(
		'cover',
		[
			place(line('name-page', cover.name), [0, 0, 8, 2], [0, 0, 5, 2]),
			place(line('deck', cover.description), [0, 2, 8, 2], [0, 2, 5, 1]),
			place({ ...photo('architecture'), id: 'preview-cover-photo' }, [0, 4, 8, 5], [5, 0, 3, 3])
		],
		// The transparent masthead uses page ink, so tint the page rather than filling it with accent.
		{ width: 'full', space: 'flush', surface: 'wash' }
	),
	// Ordinary heading and text rows grow with their copy. No markup to preserve while typing.
	block(
		'contents',
		'links',
		stories.flatMap(([title, text], i) => [
			written(`story-${i}-title`, 'section', { text: title }),
			written(`story-${i}-text`, 'text', { text }, { style: { surface: 'transparent' } })
		]),
		undefined,
		{ width: 'wide', space: 'compact' }
	)
];
