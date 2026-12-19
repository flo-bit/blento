/** Three digital cut-paper prints. The menu names the work; the sheets show how it was made. */
import { block, siteOf, photo, words, type Photo, type Section } from './preview-content.ts';

const portfolio = siteOf('carousel');
const sheet = { width: 'wide', corners: 'square' } as const;

export const projects = (): Section[] => [
	block(
		'intro',
		'split',
		[
			words('print-title', portfolio.name),
			words('print-text', portfolio.description),
			photo('toucan')
		],
		{ side: 'left', photoWidth: 55, shape: 'square', position: 3, order: 'text' },
		sheet
	),
	block(
		'repeat',
		'split',
		[
			words('repeat-title', 'A shoal from one fish'),
			words(
				'repeat-text',
				'Alternating rows swim in opposite directions. A few yellow fish stand out against the deep blue water.'
			),
			photo('shoal')
		],
		{ side: 'right', photoWidth: 52, shape: 'square', position: 3 },
		{ ...sheet, space: 'airy' }
	),
	block(
		'mirror',
		'split',
		[
			words('mirror-title', 'Half a beetle'),
			words(
				'mirror-text',
				'Three legs, three spots and one antenna. The other half comes from a fold down the middle.'
			),
			photo('beetle')
		],
		{ side: 'left', photoWidth: 48, shape: 'square', position: 3 },
		sheet
	)
];

function study(
	print: Photo,
	heading: string,
	note: string,
	rail: string,
	proofs: [Photo, string][]
): Section[] {
	return [
		block(
			`${print}-study`,
			'split',
			[
				words(`${print}-heading`, heading),
				words(`${print}-note`, note),
				{ ...photo(print), id: `preview-${print}-print` }
			],
			{ side: 'right', photoWidth: 51, shape: 'square', position: 3 },
			sheet
		),
		block(
			rail,
			'carousel',
			proofs.map(([image, label]) => ({ ...photo(image), label })),
			{ size: 'Medium', gap: 'Medium' },
			{ ...sheet, space: 'compact' }
		)
	];
}

export const projectPages = [
	{
		slug: 'toucan',
		title: 'Toucan',
		cover: 'preview-toucan',
		sections: () =>
			study(
				'toucan',
				'The last black line',
				'Take the black out of the picture and the beak splits in two. A single tapered stroke fills the gap in the red and gives the bird its expression.\n\nThe tiny glint in the eye is the same bare paper as the throat.',
				'proofs',
				[
					['vermilion', 'Vermilion'],
					['ultramarine', 'Ultramarine'],
					['key', 'Key black']
				]
			)
	},
	{
		slug: 'shoal',
		title: 'Against the tide',
		cover: 'preview-shoal',
		sections: () =>
			study(
				'shoal',
				'Off the edge',
				'Flip the stencil and the stripes along the fish’s back lean the other way. Shift one row sideways and a nose disappears off one edge of the print.\n\nThe eye fills in the rest of the shoal.',
				'current',
				[
					['shoal-one', 'The stencil'],
					['shoal-turn', 'Reverse'],
					['shoal-offset', 'Offset']
				]
			)
	},
	{
		slug: 'beetle',
		title: 'Fold line',
		cover: 'preview-beetle',
		sections: () =>
			study(
				'beetle',
				'Room for wings',
				'Edge to edge, the two halves of the shell look sealed shut. Pull them apart just a little and a stripe of the yellow disc shows through.\n\nNow there’s a place for the wings to open.',
				'wings',
				[
					['beetle-half', 'Left half'],
					['beetle-pair', 'Closed shell'],
					['beetle-seam', 'Open seam']
				]
			)
	}
] as const;
