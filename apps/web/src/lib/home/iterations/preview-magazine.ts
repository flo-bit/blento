import { block, copy, grid, photo, place, written, type Section } from './preview-content.ts';

const line = (id: string, text: string) =>
	written(
		id,
		'text',
		{ text },
		{ style: { surface: 'transparent', look: 'display', verticalAlign: 'center' } }
	);

const stories = [
	[
		'A first portfolio',
		'Pick three photographs from the same afternoon. Put the widest shot first, then two details side by side. Add a line about where you were and a link to the rest of the series.'
	],
	[
		'On a phone',
		'Two photographs side by side can tell a different story when one comes first. Switch to the phone view in the editor and stack them. You can keep the pair together on desktop.'
	],
	[
		'The soundtrack',
		'What was playing in your headphones on that walk? Add the album to the page. For a soundtrack that changes with you, a teal.fm card shows your most recent plays.'
	]
];

export const magazine = (): Section[] => [
	grid(
		'cover',
		[
			place(line('name-page', copy.name), [0, 0, 8, 2], [0, 0, 5, 2]),
			place(line('deck', copy.what), [0, 2, 8, 2], [0, 2, 5, 1]),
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
