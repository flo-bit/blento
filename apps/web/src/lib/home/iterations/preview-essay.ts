/**
 * One landscape fills the first screen, then four numbered plates run edge to edge.
 * Sources and photographer credits: docs/homepage-essay-credits.md.
 */
import type { ImageFrame } from '#lib/page/image-frame.ts';
import {
	block,
	button,
	copy,
	photo,
	SITE,
	words,
	type Photo,
	type Section
} from './preview-content.ts';

/**
 * Each crop puts the horizon 45% down its plate, so one line runs through the whole strip. Zoomed
 * from the top edge (y 0) or the bottom one (y 1000), that holds for any plate taller than wide.
 */
const plates: [key: Photo, caption: string, frame: Omit<ImageFrame, 'ratio'>][] = [
	['headland', '01  Headland', { x: 520, y: 0, zoom: 108 }],
	['shallows', '02  Shallows', { x: 430, y: 1000, zoom: 107 }],
	['dunes', '03  Dunes', { x: 500, y: 0, zoom: 118 }],
	['sunset', '04  Last light', { x: 930, y: 1000, zoom: 114 }]
];

export const essay = (origin = SITE): Section[] => [
	block(
		'opening',
		'hero',
		[words('essay-title', copy.name), words('essay-text', copy.what), photo('coast')],
		{
			position: 6,
			overlay: 80,
			height: 'viewport',
			phoneFrame: { x: 600, y: 500, zoom: 100 }
		},
		{ width: 'full', space: 'flush' }
	),
	block(
		'plates',
		'gallery',
		plates.map(([key, label, frame]) => ({
			...photo(key, { ratio: 'original', ...frame }),
			label
		})),
		{ columns: 4, shape: 'Portrait', gap: 'None', rounded: false },
		{ width: 'full', space: 'flush' }
	),
	block(
		'field-note',
		'split',
		[
			words('note-title', 'One horizon, four shores'),
			words(
				'note-text',
				'Crop a row of photographs so the water meets the sky at the same height. Open any frame to see the whole picture.'
			),
			button('try', origin),
			photo('detail')
		],
		{ side: 'right', shape: 'square', position: 6 },
		{ width: 'wide', space: 'compact' }
	)
];
