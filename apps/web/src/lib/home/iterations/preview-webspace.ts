/**
 * A pixel cat in a window and a set of bookmarks for building a personal homepage.
 *
 * The picture's label is its window's title. Buttons are Kit's own 88 × 31 ones: words, colors,
 * stamp and address are edited on the page.
 */
import {
	block,
	copy,
	GITHUB,
	grid,
	photo,
	place,
	SITE,
	words,
	written,
	type Section
} from './preview-content.ts';

/** Nine by nine, like the stamps in Kit's button designer. */
const stamps = {
	window: [
		'#########',
		'#...#...#',
		'#...#...#',
		'#...#...#',
		'#########',
		'#...#...#',
		'#...#...#',
		'#...#...#',
		'#########'
	],
	feather: [
		'......###',
		'....#####',
		'...####.#',
		'..####.##',
		'.####.##.',
		'.###.###.',
		'.##.###..',
		'.#.......',
		'#........'
	],
	swatches: [
		'####.####',
		'####.#..#',
		'####.#..#',
		'####.####',
		'.........',
		'####.####',
		'#..#.####',
		'#..#.####',
		'####.####'
	],
	sun: [
		'....#....',
		'.#.....#.',
		'...###...',
		'..#####..',
		'#.#####.#',
		'..#####..',
		'...###...',
		'.#.....#.',
		'....#....'
	],
	night: [
		'...##..#.',
		'.##......',
		'##....#..',
		'##...###.',
		'##....#..',
		'###......',
		'.###...##',
		'..######.',
		'...###...'
	],
	brush: [
		'.......##',
		'......###',
		'.....###.',
		'....###..',
		'..#.##...',
		'.###.....',
		'####.....',
		'###......',
		'#........'
	]
} satisfies Record<string, string[]>;

const art = (stamp: keyof typeof stamps) =>
	stamps[stamp].join('').replaceAll('#', '1').replaceAll('.', '0');

/** The picture's own colors, so cat and wall look drawn by the same hand. */
const ink = '#1b1838';
const cream = '#fff1d0';
const lilac = '#b7a4ff';
const violet = '#8f78ec';
const yellow = '#ffd23f';
const coral = '#ff6b57';
const mint = '#7df0b0';

const design = (
	stamp: keyof typeof stamps,
	colors: [ink: string, paper: string, second: string],
	pattern: 'Solid' | 'Stripes' | 'Checks' | 'Dusk' | 'Dots' | 'Rays',
	font: 'Pixel' | 'Mono' | 'Bold' | 'Serif' | 'Italic',
	border: 'Bevel' | 'Frame' | 'Stitch' | 'None',
	size = 12
) => ({
	art: art(stamp),
	ink: colors[0],
	paper: colors[1],
	second: colors[2],
	pattern,
	font,
	border,
	size
});

type Door = [
	id: string,
	label: string,
	href: string,
	note: string,
	look: ReturnType<typeof design>
];
const bookmarks = (origin: string): Door[] => [
	[
		'try',
		copy.try,
		`${origin}/edit/try`,
		'Make a page before signing in',
		design('window', [ink, '#d6ccff', lilac], 'Dusk', 'Pixel', 'Bevel', 10)
	],
	[
		'source',
		'GitHub',
		GITHUB,
		'Read the source code',
		design('night', [yellow, ink, '#5b46b8'], 'Dusk', 'Italic', 'Frame')
	],
	[
		'bluesky',
		'Bluesky',
		'https://bsky.app/',
		'Use the same account to publish your page',
		design('feather', [ink, mint, '#a8f7cb'], 'Stripes', 'Serif', 'Stitch')
	],
	[
		'apps',
		'Atmosphere apps',
		'https://apps.atmo.tools/',
		'Find more apps for your account',
		design('sun', [ink, yellow, cream], 'Rays', 'Bold', 'Frame', 10)
	],
	[
		'palettes',
		'lospec',
		'https://lospec.com/palette-list',
		'Small palettes for pixel art',
		design('swatches', [ink, coral, '#ff8573'], 'Checks', 'Pixel', 'Bevel')
	],
	[
		'paint',
		'photopea',
		'https://www.photopea.com/',
		'A whole photo editor in a tab',
		design('brush', [ink, violet, lilac], 'Rays', 'Bold', 'Bevel', 12)
	]
];

export const webspace = (origin = SITE): Section[] => {
	const doors = bookmarks(origin);
	return [
		grid('desk', [place({ ...photo('kitty'), label: copy.name }, [0, 0, 8, 6], [0, 0, 8, 6])], {
			width: 'wide',
			space: 'compact'
		}),
		block(
			'hello',
			'quote',
			[
				words('hello-text', copy.what),
				words(
					'hello-more',
					'Draw a stamp for each of your favorite sites. You get nine pixels across and nine down.'
				)
			],
			{ align: 'left', mark: false },
			{ space: 'compact' }
		),
		block(
			'wall',
			'buttons',
			doors.map(([id, title, href, description]) =>
				written(`door-${id}`, 'link', { href, title, description })
			),
			{ designs: doors.map(([, , , , look]) => look) },
			{ space: 'compact' }
		)
	];
};
