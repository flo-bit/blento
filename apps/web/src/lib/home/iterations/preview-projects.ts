/** Three digital cut-paper prints, with the notes beside each piece. */
import { block, siteOf, photo, words, type Section } from './preview-content.ts';

const portfolio = siteOf('carousel');
const sheet = { width: 'wide', corners: 'square', space: 'compact' } as const;

export const projects = (): Section[] => [
	block(
		'intro',
		'split',
		[
			words('print-title', portfolio.name),
			words('print-text', portfolio.description),
			photo('toucan')
		],
		{ side: 'left', photoWidth: 56, shape: 'square', position: 3 },
		sheet
	),
	block(
		'repeat',
		'split',
		[
			words('repeat-title', 'Against the tide'),
			words(
				'repeat-text',
				'I traced one fish, flipped the stencil and traced it again. The yellow ones came from the scraps around the toucan.'
			),
			photo('shoal')
		],
		{ side: 'right', photoWidth: 56, shape: 'square', position: 3 },
		sheet
	),
	block(
		'mirror',
		'split',
		[
			words('mirror-title', 'Half a beetle'),
			words(
				'mirror-text',
				'Three legs, three spots and one antenna. I opened the fold and there was the other half.'
			),
			photo('beetle')
		],
		{ side: 'left', photoWidth: 56, shape: 'square', position: 3 },
		sheet
	)
];
