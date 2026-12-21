// Small object illustrations for the Add menu. One drawing language: flat shapes, a main, soft
// and wash tone of the item's own accent, dark ink details and white highlights. Colours are
// CSS variables set by PickerArt.svelte, so a drawing holds up on light and dark panels.

export const HUES = [
	'indigo',
	'blue',
	'sky',
	'cyan',
	'teal',
	'green',
	'lime',
	'yellow',
	'amber',
	'orange',
	'red',
	'pink',
	'fuchsia',
	'violet',
	'sand'
] as const;
export type Hue = (typeof HUES)[number];

type Tone = { m: string; s: string; w: string };
const tone = (hue: Hue): Tone => ({
	m: `var(--pa-${hue})`,
	s: `var(--pa-${hue}-s)`,
	w: `var(--pa-${hue}-w)`
});
/** Details on a coloured shape: the same dark in both modes. */
const ink = 'var(--pa-ink)';
/** A dark object (a record), lifted a little on dark panels. */
const body = 'var(--pa-body)';
const plate = 'var(--pa-plate)';
/** Strokes and letters drawn straight on the panel follow the text colour. */
const text = 'currentColor';
const serif = "Georgia, 'Times New Roman', serif";
const sans = "system-ui, -apple-system, 'Segoe UI', sans-serif";

const rect = (x: number, y: number, w: number, h: number, fill: string, rx = 3, extra = '') =>
	`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${extra}/>`;
const cir = (x: number, y: number, r: number, fill: string, extra = '') =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${extra}/>`;
const path = (d: string, fill: string, stroke = 'none', width = 0, extra = '') =>
	`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"${extra}/>`;
const line = (d: string, stroke: string, width = 2, extra = '') =>
	path(d, 'none', stroke, width, extra);
const rot = (angle: number, inner: string, x = 24, y = 22) =>
	`<g transform="rotate(${angle} ${x} ${y})">${inner}</g>`;
const txt = (x: number, y: number, value: string, size: number, fill: string, face = sans) =>
	`<text x="${x}" y="${y}" font-size="${size}" font-family="${face}" font-weight="700" fill="${fill}">${value}</text>`;
const burst = (x: number, y: number, fill: string, scale = 1) =>
	`<g transform="translate(${x} ${y}) scale(${scale})">${path('M0 -7Q.8 -.8 6 0Q.8 .8 0 7Q-.8 .8 -6 0Q-.8 -.8 0 -7', fill)}</g>`;
/** Faint lines on the panel: a title and two rows of copy. */
const copy = (x: number, y: number, w: number, fill = text) =>
	rect(x, y, w, 4, fill, 2, ' opacity=".85"') +
	rect(x, y + 8, w * 0.86, 2.8, fill, 1.4, ' opacity=".32"') +
	rect(x, y + 14, w * 0.55, 2.8, fill, 1.4, ' opacity=".32"');

// Clip ids only need to be unique per drawing: a repeated drawing repeats identical clips.
let clips = 0;
let scope = '';
/** A little landscape in one accent: sky, sun, two hills. */
function pic(x: number, y: number, w: number, h: number, hue: Hue, flip = false) {
	const { m, s, w: wash } = tone(hue);
	const id = `pa-${scope}-${clips++}`;
	const sx = w / 40;
	const sy = h / 30;
	const hills =
		path(flip ? 'M40 24L27 8L9 30H40Z' : 'M0 24L13 8L31 30H0Z', s) +
		path(flip ? 'M40 29Q23 19 16 16Q8 13 0 21V30H40Z' : 'M0 29Q17 19 24 16Q32 13 40 21V30H0Z', m);
	return (
		`<clipPath id="${id}">${rect(x, y, w, h, '#fff', Math.min(4, w / 6))}</clipPath>` +
		`<g clip-path="url(#${id})">${rect(x, y, w, h, wash, 0)}` +
		cir(x + (flip ? 11 : 29) * sx, y + 9 * sy, Math.min(sx, sy) * 4.7, 'var(--pa-sun)') +
		`<g transform="translate(${x} ${y}) scale(${sx} ${sy})">${hills}</g></g>`
	);
}
function vinyl(x: number, y: number, r: number, label: string) {
	const ring = (radius: number) =>
		`<circle cx="${x}" cy="${y}" r="${radius}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="${r / 22}"/>`;
	return (
		cir(x, y, r, body) +
		ring(r * 0.8) +
		ring(r * 0.62) +
		cir(x, y, r * 0.4, label) +
		cir(x, y, r * 0.1, plate)
	);
}
const arrow = (x: number, y: number, size: number, stroke: string, width: number) =>
	line(`M${x} ${y + size}l${size}-${size}m0 ${size}v-${size}h-${size}`, stroke, width);

type Drawing = () => string;
const draw =
	(hue: Hue, make: (t: Tone) => string): Drawing =>
	() =>
		make(tone(hue));

/** Content tiles, by chooser key. 48 by 44. */
const tiles: Record<string, Drawing> = {
	link: draw('indigo', ({ m, s }) =>
		rot(
			-40,
			line('M21 15H13a7 7 0 0 0 0 14h8', m, 5) +
				line('M27 15h8a7 7 0 0 1 0 14h-8', s, 5) +
				line('M16 22h16', text, 3.8)
		)
	),
	text: draw(
		'orange',
		({ m }) => txt(2, 34, 'Aa', 28, text, serif) + line('M41 8v28m-3.5-28h7m-7 28h7', m, 2.6)
	),
	image: draw(
		'blue',
		({ m, s }) =>
			rot(7, rect(6, 6, 37, 32, m, 5)) +
			rot(
				-5,
				rect(5, 5, 38, 32, plate, 5, ` stroke="${s}" stroke-width="1"`) + pic(8, 8, 32, 26, 'blue')
			)
	),
	button: draw(
		'violet',
		({ m }) =>
			rect(3, 9, 39, 21, m, 10.5) +
			line('M12 19.5h14', plate, 3) +
			path('M27 20L30 39L34 34L38 40L42 37L38 31L45 30Z', ink, plate, 1.65)
	),
	section: draw(
		'teal',
		({ m, s }) =>
			txt(3, 35, 'H', 33, text, serif) +
			rect(31, 12, 14, 5, m, 2.5) +
			rect(31, 21, 11, 3.6, s, 1.8) +
			rect(31, 28, 13, 3.6, s, 1.8)
	),
	social: draw(
		'pink',
		({ m, s }) =>
			cir(36, 17, 8.5, s) +
			line('M33.5 19.5l5-5m-4 0h4v4', ink, 1.9) +
			cir(13, 19, 10, m) +
			path(
				'M13 24.5C5.5 19.5 8 14 11 14.6Q12.4 15 13 16.4Q13.6 15 15 14.6C18 14 20.5 19.5 13 24.5Z',
				plate
			) +
			cir(26, 28, 9.5, body, ` stroke="${plate}" stroke-width="1.6"`) +
			line('M22 28h8m-4-4v8', plate, 2.2)
	),
	gallery: draw(
		'amber',
		({ s }) =>
			rot(-12, rect(5, 6, 30, 29, s, 4) + pic(7, 8, 26, 25, 'amber', true)) +
			rot(
				9,
				rect(13, 10, 30, 29, plate, 4, ` stroke="${s}" stroke-width="1"`) +
					pic(15.5, 12.5, 25, 24, 'amber')
			)
	),
	video: draw(
		'fuchsia',
		({ m, s }) =>
			rect(4, 5, 40, 27, m, 8) +
			path('M20.5 12.5L31 18.5 20.5 24.5Z', plate, plate, 1.6) +
			line('M7 39h34', s, 3) +
			line('M7 39h14', m, 3) +
			cir(21, 39, 3.6, m, ` stroke="${plate}" stroke-width="1.4"`)
	),
	music: draw(
		'pink',
		({ m }) =>
			vinyl(24, 22, 19, m) +
			line(
				'M11.5 12.5a16 16 0 0 1 8-6.2M36.5 31.5a16 16 0 0 1-8 6.2',
				'#fff',
				1.6,
				' opacity=".28"'
			)
	),
	'app-bluesky': draw(
		'sky',
		({ m, s }) =>
			path('M17 25Q17 14 31 14T45 25Q45 32 40 34L41 40L33 36Q17 36 17 25', s) +
			path('M4 17Q4 5 19 5T34 17Q34 29 18 29L9 34L10 27Q4 24 4 17', m) +
			[12, 19, 26].map((x) => cir(x, 17, 1.9, plate)).join('')
	),
	'app-articles': draw(
		'sand',
		({ m, s, w }) =>
			rot(6, rect(10, 6, 30, 32, s, 3)) +
			rot(
				-5,
				rect(6, 5, 31, 33, w, 3, ` stroke="${s}" stroke-width=".8"`) +
					rect(10, 9, 23, 4.4, ink, 1) +
					rect(10, 16.5, 11, 11, m, 1.5) +
					cir(17.6, 19.8, 1.7, w) +
					line('M24.5 17.5h8.5m-8.5 4.6h8.5m-8.5 4.6h6M10 32h20', ink, 1.5, ' opacity=".8"')
			)
	),
	'app-events': draw('red', ({ m, s, w }) =>
		rot(
			-5,
			rect(7, 8, 34, 32, s, 6) +
				rect(7, 6, 34, 31, w, 6) +
				path('M7 17v-6q0-5 5-5h24q5 0 5 5v6Z', m) +
				line('M16 3.5v6M32 3.5v6', ink, 3) +
				`<text x="24" y="32.5" font-size="15" font-family="${sans}" font-weight="800" fill="${ink}" text-anchor="middle">21</text>`
		)
	),
	friends: draw(
		'green',
		({ m, s }) =>
			cir(32, 14, 7, s) +
			path('M21 35Q21 23 32 23T44 35Z', s) +
			cir(16, 13, 8, m, ` stroke="${plate}" stroke-width="0"`) +
			path('M3 37Q3 23 16 23T29 37Z', m)
	),
	guestbook: draw(
		'teal',
		({ m, w }) =>
			rect(4, 6, 35, 33, m, 5) +
			rect(8, 6, 28, 29, w, 2.5) +
			line('M12.5 13.5h15m-15 5.5h10m-10 5.5h7', m, 2) +
			rot(
				34,
				rect(30, 7, 6.4, 23, 'var(--pa-yellow)', 2) +
					rect(30, 7, 6.4, 5, 'var(--pa-pink)', 2) +
					path('M30 30l3.2 6.5 3.2-6.5Z', ink),
				33,
				22
			)
	),
	status: draw(
		'yellow',
		({ m }) =>
			cir(22, 23, 17, m) +
			cir(16, 20, 2.1, ink) +
			cir(28, 20, 2.1, ink) +
			path('M14.5 26Q22 36.5 29.5 26Z', ink) +
			cir(39, 8, 5, 'var(--pa-green)')
	),
	vcard: draw(
		'indigo',
		({ m, s, w }) =>
			rect(4, 10, 40, 28, s, 5) +
			rect(7, 13, 34, 22, w, 3) +
			cir(16, 21, 4, m) +
			path('M9.5 32q0-6.5 6.5-6.5t6.5 6.5Z', m) +
			line('M27 20h10m-10 5h7m-7 5h9', ink, 1.9, ' opacity=".85"') +
			rect(20, 5, 8, 9, m, 3)
	),
	mapLocation: draw(
		'green',
		({ m, s, w }) =>
			path('M4 15L16 10L32 15L44 10V35L32 40L16 35L4 40Z', s) +
			path('M16 10L32 15V40L16 35Z', w) +
			line('M4.5 34L16 25L32 30L43.5 21', m, 2.4, ' opacity=".55"') +
			path('M25 30Q15 18 15 13a10 10 0 1 1 20 0Q35 18 25 30Z', 'var(--pa-red)') +
			cir(25, 13, 3.8, plate)
	),
	clock: draw(
		'orange',
		({ m, w }) =>
			cir(24, 22, 18.5, m) +
			cir(24, 22, 14.8, w) +
			line('M24 11.5v10.5l7.5 4.5', ink, 2.8) +
			cir(24, 22, 2.3, m)
	),
	countdown: draw(
		'indigo',
		({ m, s }) =>
			rect(3.5, 8, 19.5, 28, m, 4.5) +
			rect(25, 8, 19.5, 28, m, 4.5) +
			`<text x="13.25" y="29.5" font-size="21" font-family="${sans}" font-weight="800" fill="${plate}" text-anchor="middle">0</text>` +
			`<text x="34.75" y="29.5" font-size="21" font-family="${sans}" font-weight="800" fill="${plate}" text-anchor="middle">5</text>` +
			line('M3.5 22h19.5m2 0h19.5', s, 1.1, ' stroke-linecap="butt" opacity=".7"')
	),
	webtile: draw(
		'cyan',
		({ m, s }) =>
			rect(4, 6, 40, 32, m, 5.5) +
			rect(7, 14, 34, 21, plate, 2.5) +
			cir(9.5, 10, 1.6, plate) +
			cir(14.5, 10, 1.6, s) +
			cir(19.5, 10, 1.6, s) +
			line('M18 20.5l-5 4 5 4m12-8 5 4-5 4m-4.5-9.5-3 11', m, 2)
	),
	draw: draw(
		'fuchsia',
		({ m }) =>
			line('M6 31q1-12 7-2t10 0q1 10 13 5', m, 3) +
			rot(
				40,
				rect(25, 2, 8, 28, 'var(--pa-yellow)', 2) +
					rect(25, 2, 8, 6, m, 2) +
					rect(25, 8, 8, 2.5, plate, 0) +
					path('M25 30l4 7.5 4-7.5Z', 'var(--pa-sand-s)') +
					path('M27.7 35l1.3 2.5 1.3-2.5Z', ink),
				29,
				18
			)
	),
	sticker: draw(
		'lime',
		({ m, s }) =>
			path('M23 39A17 17 0 1 1 40 22Q39 37 23 39Z', m) +
			cir(17, 18, 2.1, ink) +
			cir(27, 16, 2.1, ink) +
			line('M14.5 25.5q6 5.5 13.5-.5', ink, 2.2) +
			path('M23 39Q23.5 23 40 22Q38 36 23 39Z', s)
	),
	gif: draw(
		'red',
		({ m, s }) =>
			rot(6, rect(6, 8, 37, 28, s, 6)) +
			rot(
				-6,
				rect(4, 8, 38, 27, m, 6) +
					`<text x="23" y="27.5" font-size="16" font-family="${sans}" font-weight="800" fill="${plate}" text-anchor="middle" letter-spacing=".5">GIF</text>`
			)
	),
	'fluid-text': draw(
		'violet',
		({ m, s }) => rot(-10, txt(5, 30, 'Aa', 27, m, serif)) + line('M6 39q7-6 15-3t17-4.5', s, 3)
	),
	atmochiPet: draw(
		'amber',
		({ m, s }) =>
			path('M5 28Q4 9 23 9T43 28Q42 37 35 37L12 37Q5 37 5 28Z', m) +
			cir(11.5, 28, 3, s) +
			cir(35.5, 28, 3, s) +
			cir(17, 23, 2.3, ink) +
			cir(30, 23, 2.3, ink) +
			line('M21 27.5q2.5 3 5 0', ink, 1.8) +
			burst(39, 8, 'var(--pa-pink)', 0.9)
	),
	rpgActor: draw(
		'blue',
		({ m, s }) =>
			path('M8 9L24 4 40 9V22Q40 33 24 41Q8 33 8 22Z', m) +
			path('M24 4L40 9V22Q40 33 24 41Z', s) +
			burst(24, 21.5, plate, 1.15)
	),
	sembleCollection: draw(
		'cyan',
		({ m, s }) =>
			rot(-9, rect(5, 6, 26, 30, s, 4)) +
			rot(8, rect(16, 8, 26, 29, m, 4) + path('M23 8h7v14l-3.5-3-3.5 3Z', plate))
	),
	margin: draw(
		'yellow',
		({ m, s }) =>
			rot(-3, rect(3, 19, 37, 13, s, 3)) +
			txt(6, 31, 'Aa', 24, ink, serif) +
			rot(
				38,
				rect(34, 3, 8, 17, m, 2) + path('M34 20h8l-1.5 5h-5Z', ink) + rect(36, 25, 4, 3, m, 0.5),
				38,
				16
			)
	),
	recentPopfeedReviews: draw(
		'orange',
		({ m, s }) =>
			path(
				'M24 3.5L30.2 15.2 43.3 17.2 33.8 26.4 36 39.5 24 33.3 12 39.5 14.2 26.4 4.7 17.2 17.8 15.2Z',
				m,
				m,
				2
			) + path('M24 3.5L30.2 15.2 43.3 17.2 33.8 26.4 36 39.5 24 33.3Z', s, s, 2, ' opacity=".55"')
	),
	npmxLikes: draw(
		'sand',
		({ m, s, w }) =>
			path('M6 13L24 5 42 13V32L24 40 6 32Z', s) +
			path('M24 21L42 13V32L24 40Z', m) +
			path('M6 13L24 21 42 13 24 5Z', w) +
			path(
				'M33 21.5C24 14.5 27.5 8.5 31 9.3Q32.5 9.7 33 11.2Q33.5 9.7 35 9.3C38.5 8.5 42 14.5 33 21.5Z',
				'var(--pa-red)',
				plate,
				1.4
			)
	),
	atprotocollections: draw(
		'sky',
		({ m, s }) =>
			cir(24, 22, 14.5, m) +
			path('M12 15.5a14.5 14.5 0 0 1 9-7.6', 'none', plate, 2, ' opacity=".5"') +
			rot(
				-23,
				`<path d="M10.6 17.7C4 19 2 20.6 2 22c0 3.3 9.8 6 22 6s22-2.7 22-6c0-1.4-2-3-8.6-4.3" fill="none" stroke="${s}" stroke-width="3" stroke-linecap="round"/>`
			) +
			burst(40, 7, 'var(--pa-yellow)', 0.85)
	)
};
tiles['layout-gallery'] = tiles.gallery;

/** Layout tiles, by section kind. 114 by 62. */
const layouts: Record<string, Drawing> = {
	grid: draw(
		'blue',
		({ m, s, w }) =>
			pic(3, 3, 51, 56, 'blue') +
			rect(58, 3, 53, 22, m, 5) +
			rect(65, 11, 22, 4, plate, 2) +
			arrow(96, 9.5, 8, plate, 2.3) +
			rect(58, 29, 25, 30, s, 5) +
			path(
				'M70.5 51C61.5 45 64.5 38.5 68 39.3Q69.8 39.8 70.5 41.5Q71.2 39.8 73 39.3C76.5 38.5 79.5 45 70.5 51Z',
				plate
			) +
			rect(87, 29, 24, 30, w, 5) +
			vinyl(99, 44, 9, m)
	),
	links: draw('green', ({ m, s, w }) =>
		[0, 1, 2]
			.map((j) => {
				const y = 3 + j * 20;
				return (
					rect(5, y, 104, 16, j === 1 ? s : w, 5) +
					cir(15, y + 8, 4.2, m) +
					rect(24, y + 6, 32 + j * 8, 4, ink, 2, ' opacity=".85"') +
					arrow(95, y + 5.5, 5, ink, 1.5)
				);
			})
			.join('')
	),
	split: draw(
		'orange',
		({ m }) =>
			pic(3, 4, 50, 54, 'orange') +
			copy(61, 13, 46) +
			rect(61, 38, 27, 10, m, 5) +
			rect(66.5, 41.7, 16, 2.6, plate, 1.3)
	),
	gallery: draw(
		'amber',
		() =>
			pic(3, 3, 34, 31, 'amber') +
			pic(3, 37, 34, 22, 'amber', true) +
			pic(40, 3, 34, 56, 'amber', true) +
			pic(77, 3, 34, 21, 'amber') +
			pic(77, 27, 34, 32, 'amber')
	),
	hero: draw(
		'violet',
		({ m }) =>
			pic(3, 3, 108, 56, 'violet') +
			rect(12, 13, 46, 7, ink, 2.5) +
			rect(12, 24, 32, 3.4, ink, 1.7, ' opacity=".7"') +
			rect(12, 35, 28, 11, plate, 5.5) +
			rect(17.5, 39.2, 17, 2.6, m, 1.3)
	),
	quote: draw(
		'pink',
		({ m, s }) =>
			`<text x="5" y="50" font-size="62" font-family="${serif}" font-weight="700" fill="${m}">“</text>` +
			rect(41, 13, 62, 4.5, text, 2.25, ' opacity=".85"') +
			rect(41, 22, 54, 4.5, text, 2.25, ' opacity=".85"') +
			rect(41, 31, 38, 4.5, text, 2.25, ' opacity=".85"') +
			cir(45.5, 46.5, 4.5, s) +
			rect(54, 45, 26, 3, text, 1.5, ' opacity=".32"')
	),
	accordion: draw(
		'teal',
		({ m, s, w }) =>
			rect(4, 3, 106, 34, w, 5) +
			copy(12, 11, 54, ink) +
			line('M94 17l4-4 4 4', m, 2) +
			rect(4, 40, 106, 19, s, 5) +
			rect(12, 47.5, 38, 4, ink, 2, ' opacity=".85"') +
			line('M94 48l4 4 4-4', ink, 2)
	),
	projects: draw('indigo', () =>
		[0, 1, 2]
			.map(
				(j) =>
					pic(3 + 37 * j, 5, 34, 32, 'indigo', j === 1) +
					rect(3 + 37 * j, 42, 25, 4, text, 2, ' opacity=".85"') +
					rect(3 + 37 * j, 50, 18, 2.8, text, 1.4, ' opacity=".32"')
			)
			.join('')
	),
	marquee: draw(
		'fuchsia',
		({ m, s, w }) =>
			`<g class="pa-slide">` +
			rect(-15, 12, 36, 32, s, 7) +
			rect(26, 12, 39, 32, m, 7) +
			burst(45.5, 28, plate, 1.25) +
			rect(70, 12, 39, 32, w, 7) +
			cir(89.5, 28, 8, m) +
			rect(114, 12, 30, 32, s, 7) +
			`</g>` +
			line('M44 53h26m-4-3.5 4 3.5-4 3.5', text, 1.6, ' opacity=".6"')
	),
	divider: draw(
		'red',
		({ m, s }) =>
			line('M6 31h36M72 31h36', text, 1.6, ' opacity=".45"') +
			burst(57, 31, m, 1.5) +
			burst(70.5, 20, s, 0.6)
	),
	carousel: draw(
		'sky',
		({ m }) =>
			`<g class="pa-slide">` +
			[0, 1, 2].map((j) => pic(8 + 44 * j, 6, 40, 38, 'sky', j === 1)).join('') +
			`</g>` +
			[0, 1, 2]
				.map((j) => cir(49 + j * 8, 54, 2.4, j ? text : m, j ? ' opacity=".3"' : ''))
				.join('')
	),
	timeline: draw(
		'lime',
		({ m, s }) =>
			line('M14 8v46', s, 2.4) +
			[0, 1, 2]
				.map(
					(j) =>
						cir(14, 11 + j * 20, 5, m) +
						rect(28, 6.5 + j * 20, 30 + j * 7, 4, text, 2, ' opacity=".85"') +
						rect(28, 13.5 + j * 20, 62 - j * 9, 2.8, text, 1.4, ' opacity=".32"')
				)
				.join('')
	),
	canvas: draw(
		'yellow',
		({ m, s }) =>
			rot(-7, rect(10, 8, 34, 28, m, 4), 27, 22) +
			rot(6, pic(60, 5, 34, 27, 'sky'), 77, 18) +
			rot(4, rect(50, 37, 30, 20, s, 4), 65, 47) +
			line('M10 52q10-9 20-2t18-5M92 38q7 6 11 17', text, 2.2, ' opacity=".7"')
	),
	collage: draw(
		'red',
		({ m }) =>
			rot(-10, rect(12, 8, 44, 44, plate, 3) + pic(15, 11, 38, 32, 'amber'), 34, 30) +
			rot(
				10,
				rect(56, 12, 42, 38, m, 6) + line('M67 32q10 12 20 0M71.5 24v3m11-3v3', plate, 2.6),
				77,
				31
			) +
			burst(98, 10, 'var(--pa-yellow)', 1.2)
	),
	zine: draw(
		'violet',
		({ m, s }) =>
			rect(42, 7, 36, 50, s, 3) +
			rect(37, 4, 36, 50, m, 3) +
			rect(43, 11, 24, 4, plate, 2) +
			rect(43, 18.5, 15, 3, plate, 1.5, ' opacity=".7"') +
			burst(55, 38, plate, 1.5) +
			line('M22 23l-6 6.5 6 6.5M92 23l6 6.5-6 6.5', text, 2.2, ' opacity=".7"')
	),
	neighbors: draw('teal', ({ m, s }) =>
		[0, 1, 2]
			.map((j) => {
				const y = 11 + j * 20;
				return (
					cir(14, y, 7.5, j === 1 ? s : m) +
					line(`M11 ${y + 1}q3 3.5 6 0m-4.5-3.2v.8m3-.8v.8`, ink, 1.4) +
					rect(28, y - 5, 30 + (j % 2) * 10, 4, text, 2, ' opacity=".85"') +
					rect(28, y + 2, 50 - j * 5, 2.8, text, 1.4, ' opacity=".32"') +
					arrow(98, y - 3, 5.5, text, 1.5)
				);
			})
			.join('')
	),
	buttons: draw('indigo', ({ m }) =>
		['★ WEB', 'HTML', '88×31', 'I ♥ CSS']
			.map((label, j) => {
				const x = 5 + (j % 2) * 54;
				const y = 9 + Math.floor(j / 2) * 24;
				const fill = [m, 'var(--pa-pink)', 'var(--pa-green)', 'var(--pa-orange)'][j];
				return (
					rect(x, y, 50, 20, fill, 1.5) +
					line(`M${x + 1} ${y + 19}V${y + 1}h48`, '#fff', 1, ' opacity=".55"') +
					line(`M${x + 1} ${y + 19}h48V${y + 1}`, '#000', 1, ' opacity=".3"') +
					`<text x="${x + 25}" y="${y + 13.5}" font-size="9.5" font-family="ui-monospace, Menlo, monospace" font-weight="700" fill="#fff" text-anchor="middle">${label}</text>`
				);
			})
			.join('')
	),
	guestbook: draw(
		'green',
		({ m, s }) =>
			path('M14 4h52q7 0 7 7v12q0 7-7 7H28L16 39v-9h-2q-7 0-7-7V11q0-7 7-7Z', m) +
			line('M17 13h40m-40 8h26', plate, 2.8) +
			path('M52 28h47q7 0 7 7v11q0 7-7 7v8l-11-8H52q-7 0-7-7V35q0-7 7-7Z', s) +
			[0, 1, 2].map((j) => cir(66 + j * 9.5, 40.5, 2.5, ink)).join('')
	),
	webring: draw(
		'cyan',
		({ m, w }) =>
			cir(57, 31, 21, w) +
			`<g fill="none" stroke="${m}" stroke-width="2.4"><circle cx="57" cy="31" r="21"/><ellipse cx="57" cy="31" rx="9" ry="21"/><path d="M36 31h42M40 19q17 6 34 0M40 43q17-6 34 0"/></g>` +
			line('M24 31H5m7-7.5-7 7.5 7 7.5M90 31h19m-7-7.5 7 7.5-7 7.5', text, 2.2, ' opacity=".7"')
	),
	now: draw(
		'orange',
		({ m, w }) =>
			cir(27, 31, 20, m) + cir(27, 31, 15.5, w) + line('M27 21v10.5l7 4', ink, 3) + copy(57, 20, 48)
	),
	profile: draw(
		'sky',
		({ m, w }) =>
			cir(27, 31, 19, m) +
			cir(27, 26, 6.5, w) +
			path('M15 42.5a12 10.5 0 0 1 24 0a19 19 0 0 1-24 0Z', w) +
			copy(55, 20, 50)
	),
	header: draw(
		'cyan',
		({ m, w }) =>
			rect(4, 6, 106, 20, w, 10) +
			cir(15, 16, 5, m) +
			rect(34, 14.2, 13, 3.6, ink, 1.8, ' opacity=".8"') +
			rect(52, 14.2, 13, 3.6, ink, 1.8, ' opacity=".8"') +
			rect(81, 10.5, 24, 11, m, 5.5) +
			copy(9, 36, 62)
	)
};

function render(key: string, drawing: Drawing) {
	scope = key;
	clips = 0;
	return drawing();
}
const cache = new Map<string, string>();
/** The drawing's SVG contents for a tile, or nothing where the existing mark should stay. */
export function pickerArt(key: string, layout = false): string | undefined {
	const id = layout ? key.replace(/^layout-/, '') : key;
	const drawing = Object.hasOwn(layout ? layouts : tiles, id)
		? (layout ? layouts : tiles)[id]
		: undefined;
	if (!drawing) return;
	const name = `${layout ? 'l' : 't'}-${id}`;
	if (!cache.has(name)) cache.set(name, render(name, drawing));
	return cache.get(name);
}
export const pickerArtKeys = { tiles: Object.keys(tiles), layouts: Object.keys(layouts) };
