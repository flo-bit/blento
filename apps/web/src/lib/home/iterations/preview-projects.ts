/** Three digital cut-paper prints, with the notes beside each piece. */
import { block, siteOf, photo, words, type Section } from './preview-content.ts';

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
