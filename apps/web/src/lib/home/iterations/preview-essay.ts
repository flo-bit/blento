/**
 * One landscape fills the first screen, then four numbered plates run edge to edge.
 * Sources and photographer credits: docs/homepage-essay-credits.md.
 */
import type { ImageFrame } from '#lib/page/image-frame.ts';
import { block, siteOf, photo, words, type Photo, type Section } from './preview-content.ts';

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

const title = siteOf('essay');
export const essay = (): Section[] => [
	block(
		'opening',
		'hero',
		[words('essay-title', title.name), words('essay-text', title.description), photo('coast')],
		{
			// Set the title in the pale sky and leave the beach at its natural contrast.
			position: 0,
			ink: 'dark',
			overlay: 0,
			height: 'viewport',
			phoneFrame: { x: 540, y: 500, zoom: 100 }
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
			words('note-title', 'One long shore'),
			words(
				'note-text',
				'I lined up the prints on the kitchen table until the sea ran straight across them. For a moment I could walk from the headland to the dunes.'
			),
			photo('detail')
		],
		{ side: 'right', photoWidth: 55, shape: 'landscape', position: 3, order: 'text' },
		{ width: 'wide', corners: 'square', space: 'airy' }
	)
];
