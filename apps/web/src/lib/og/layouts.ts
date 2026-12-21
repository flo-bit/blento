/**
 * The share card layouts as Takumi node trees, 1200 × 630. Plain data in, plain nodes out: no
 * HTML, no URLs. An image node's `src` is a key (`imageKey`) the renderer passes bytes for.
 *
 * Written for a thumbnail: big type, few elements, generous contrast. Every layout reads the
 * site's own fonts, colours, corners, borders and texture from `ShareTheme`.
 */
import type { ImageRef, ShareCard, ShareContent, Tile } from './card.ts';
import type { ShareTheme } from './theme.ts';
import { clean, plain } from '#lib/page/share-content.ts';
import { fitGrid, type MiniGrid } from '#lib/page/miniature.ts';
import { fitMedia, type MiniMedia } from '#lib/page/miniature-media.ts';
import { miniParts, type Part } from '#lib/page/cards/miniature-parts.ts';
import {
	fitRows,
	isRows,
	rowCards,
	type FittedCell,
	type MiniRows
} from '#lib/page/miniature-rows.ts';
import { splitNode } from './split.ts';
export { clean, plain } from '#lib/page/share-content.ts';

export const WIDTH = 1200;
export const HEIGHT = 630;

type Style = Record<string, unknown>;
export type OgNode =
	| { type: 'container'; style?: Style; children?: OgNode[] }
	| { type: 'text'; text: string; style?: Style }
	| { type: 'image'; src: string; style?: Style };

export const imageKey = (ref: ImageRef) => `${ref.avatar ? 'avatar' : 'blob'}:${ref.cid}`;
/** Icons drawn from code (`simple-icons`), not stored data, in one colour. */
export const iconKey = (platform: string, fill: string) =>
	`icon:${platform}:${fill.replace('#', '')}`;

const box = (
	style: Style,
	children: (OgNode | false | '' | 0 | undefined | null)[] = []
): OgNode => ({
	type: 'container',
	style: { display: 'flex', ...style },
	children: children.filter((c): c is OgNode => !!c)
});
const image = (ref: ImageRef, style: Style): OgNode => ({
	type: 'image',
	src: imageKey(ref),
	style: { objectFit: 'cover', ...style }
});

const family = (id: string) => `${id}, noto-sans`;

function text(
	value: string,
	t: ShareTheme,
	{
		size,
		lines = 1,
		heading = false,
		color = t.ink,
		weight,
		style = {}
	}: {
		size: number;
		lines?: number;
		heading?: boolean;
		color?: string;
		weight?: number;
		style?: Style;
	}
): OgNode {
	return {
		type: 'text',
		text: clean(value),
		style: {
			fontFamily: family(heading ? t.heading : t.body),
			fontSize: size,
			fontWeight: weight ?? (heading ? t.headingWeight : 400),
			lineHeight: heading ? 1.08 : 1.32,
			letterSpacing: heading && size >= 60 ? -size * 0.025 : 0,
			color,
			lineClamp: lines,
			textOverflow: 'ellipsis',
			...(heading && t.casing && { textTransform: t.casing }),
			...(heading && t.italic && { fontStyle: 'italic' }),
			...style
		}
	};
}

/** A size that fits `value` in about `lines` lines of `width`. */
function fit(value: string, width: number, lines: number, max: number, min: number) {
	const words = clean(value).split(' ');
	const chars = Math.max(words.join(' ').length, 1);
	const longest = Math.max(...words.map((w) => w.length), 1);
	// Average glyph width of the card fonts: about 0.58em; leave room for word wrapping, and
	// keep the longest word on one line.
	const size = Math.min(
		(width * lines * 0.78) / (chars * 0.58),
		width / (longest * 0.62),
		lines === 1 ? width / (chars * 0.6) : Infinity
	);
	return Math.round(Math.max(min, Math.min(max, size)));
}

function surface(t: ShareTheme): Style {
	const texture: Record<string, Style> = {
		grid: {
			backgroundImage: `linear-gradient(${t.faint} 1px, transparent 1px), linear-gradient(90deg, ${t.faint} 1px, transparent 1px)`,
			backgroundSize: '32px 32px'
		},
		dots: {
			backgroundImage: `radial-gradient(circle, ${t.faint} 1.6px, transparent 1.8px)`,
			backgroundSize: '22px 22px'
		},
		lines: {
			backgroundImage: `repeating-linear-gradient(transparent 0px, transparent 5px, ${t.faint} 5px, ${t.faint} 6px)`
		},
		glow: {
			backgroundImage: `radial-gradient(ellipse at 78% 0%, ${t.accent}66, transparent 55%), radial-gradient(ellipse at 0% 100%, ${t.secondary}40, transparent 50%)`
		}
	};
	return {
		width: WIDTH,
		height: HEIGHT,
		backgroundColor: t.paper,
		...(t.texture && texture[t.texture])
	};
}

/** A tile's frame: the site's card corners, border and shadow. */
function frame(t: ShareTheme, radius = t.radius): Style {
	return {
		borderRadius: radius,
		overflow: 'hidden',
		...(t.border && { border: `${t.border + 1}px solid ${t.ink}` }),
		...(t.shadow === 'block' && { boxShadow: `8px 8px 0 ${t.ink}` }),
		...(t.shadow === 'lift' && { boxShadow: `0 18px 40px rgba(0,0,0,${t.dark ? 0.5 : 0.18})` })
	};
}

function avatar(content: ShareContent, t: ShareTheme, size: number, ring = true): OgNode {
	const round = t.avatarRound ? size / 2 : Math.min(t.radius, size / 5);
	if (content.avatar)
		return box(
			{
				width: size,
				height: size,
				flexShrink: 0,
				borderRadius: round,
				overflow: 'hidden',
				...(ring && { border: `${Math.max(3, size / 40)}px solid ${t.paper}` })
			},
			[image(content.avatar, { width: '100%', height: '100%' })]
		);
	const initial = Array.from(clean(content.name || content.address || '?'))[0]?.toUpperCase();
	return box(
		{
			width: size,
			height: size,
			flexShrink: 0,
			borderRadius: round,
			backgroundColor: t.accent,
			alignItems: 'center',
			justifyContent: 'center'
		},
		[
			text(initial ?? '?', t, {
				size: size * 0.46,
				heading: true,
				color: t.onAccent,
				style: { lineHeight: 1 }
			})
		]
	);
}

const address = (content: ShareContent, t: ShareTheme, size = 26, color = t.muted) =>
	content.address ? text(content.address, t, { size, color, weight: 500 }) : null;

// --- Profile --------------------------------------------------------------------------------

function profile(content: ShareContent, t: ShareTheme): OgNode {
	const name = content.title ?? content.name;
	const bio = plain(content.title ? (content.description ?? content.name) : content.description);
	const width = 640;
	const banner = content.banner;
	return box({ ...surface(t), position: 'relative' }, [
		banner &&
			box({ position: 'absolute', left: 0, top: 0, width: WIDTH, height: 230 }, [
				image(banner, { width: WIDTH, height: 230 })
			]),
		box(
			{
				position: 'absolute',
				left: 80,
				top: banner ? 150 : 0,
				width: 1040,
				height: banner ? 480 : HEIGHT,
				alignItems: 'center',
				gap: 64
			},
			[
				avatar(content, t, banner ? 300 : 340, !!banner),
				box({ flexDirection: 'column', width, gap: 18, paddingTop: banner ? 60 : 0 }, [
					text(name, t, { size: fit(name, width, 2, 96, 56), lines: 2, heading: true }),
					bio && text(bio, t, { size: 30, lines: banner ? 2 : 3, color: t.muted }),
					address(content, t, 26, t.accent === t.paper ? t.muted : t.accent)
				])
			]
		)
	]);
}

// --- Bento ----------------------------------------------------------------------------------

type Slot = [col: number, row: number, w: number, h: number];
const BENTO: Record<number, Slot[]> = {
	3: [
		[0, 0, 2, 2],
		[2, 0, 1, 2],
		[0, 2, 3, 1]
	],
	4: [
		[0, 0, 2, 2],
		[2, 0, 1, 2],
		[0, 2, 2, 1],
		[2, 2, 1, 1]
	],
	5: [
		[0, 0, 2, 2],
		[2, 0, 1, 1],
		[2, 1, 1, 1],
		[0, 2, 2, 1],
		[2, 2, 1, 1]
	],
	6: [
		[0, 0, 2, 2],
		[2, 0, 1, 1],
		[2, 1, 1, 1],
		[0, 2, 1, 1],
		[1, 2, 1, 1],
		[2, 2, 1, 1]
	]
};

/** Which tile goes where: photos to the big cell, words to wide cells, icons to small ones. */
export function arrange(tiles: Tile[]): { tile: Tile; slot: Slot }[] {
	let count = Math.min(6, Math.max(3, tiles.length));
	// Six leaves no wide cell; words need one.
	if (count === 6 && tiles.slice(0, 6).some((t) => t.kind === 'text' || t.kind === 'accent'))
		count = 5;
	const slots = BENTO[count];
	const pool = tiles.slice(0, count);
	const placed: { tile: Tile; slot: Slot }[] = [];
	const score = (tile: Tile, [, , w, h]: Slot) => {
		const area = w * h;
		const wide = w > h;
		switch (tile.kind) {
			case 'photo':
				return area >= 4 ? 10 : h > w ? 6 : 4;
			case 'link':
				return tile.image ? (area >= 4 ? 8 : 5) : wide ? 7 : area >= 4 ? 4 : 3;
			case 'text':
				return wide ? 8 : area >= 4 ? 5 : h > w ? 4 : 2;
			case 'accent':
				return wide ? 6 : 4;
			case 'social':
				return area === 1 ? 9 : 1;
		}
	};
	const free = [...slots];
	// Biggest cells first, each to the tile that suits it best; ties keep page order.
	for (const slot of [...free].sort((a, b) => b[2] * b[3] - a[2] * a[3])) {
		if (!pool.length) break;
		let best = 0;
		for (let i = 1; i < pool.length; i++)
			if (score(pool[i], slot) > score(pool[best], slot)) best = i;
		placed.push({ tile: pool.splice(best, 1)[0], slot });
	}
	return placed;
}

function tileNode(tile: Tile, t: ShareTheme, w: number, h: number): OgNode {
	const base = { width: w, height: h, ...frame(t), position: 'relative' as const };
	const small = Math.min(w, h) < 200;
	switch (tile.kind) {
		case 'photo':
			return box(base, [image(tile.image, { width: w, height: h })]);
		case 'social':
			return box(
				{
					...base,
					backgroundColor: tile.color ?? t.accent,
					alignItems: 'center',
					justifyContent: 'center'
				},
				[
					{
						type: 'image',
						src: iconKey(tile.platform, '#ffffff'),
						style: { width: w * 0.42, height: h * 0.42 }
					}
				]
			);
		case 'accent':
			return box({ ...base, backgroundColor: t.accent, padding: 24, alignItems: 'flex-end' }, [
				text(tile.text, t, {
					size: fit(tile.text, w - 48, 3, 40, 22),
					lines: 3,
					heading: true,
					color: t.onAccent
				})
			]);
		case 'text': {
			const value = plain(tile.text);
			const inner = w - 56;
			if (tile.heading) {
				const size = fit(value, inner, 3, 52, 24);
				return box({ ...base, backgroundColor: t.panel, padding: 28, alignItems: 'flex-end' }, [
					text(value, t, { size, lines: 3, heading: true })
				]);
			}
			const head = tile.title ? fit(tile.title, inner, 2, small ? 28 : 40, 20) : 0;
			const room = h - 56 - (head ? head * 1.1 * 2 + 8 : 0);
			const size = Math.min(small ? 20 : 26, Math.max(17, fit(value, inner, 4, 26, 17)));
			const lines = Math.max(0, Math.floor(room / (size * 1.32)));
			return box(
				{
					...base,
					backgroundColor: t.panel,
					padding: 28,
					flexDirection: 'column',
					justifyContent: 'flex-end',
					gap: 8
				},
				[
					tile.title && text(tile.title, t, { size: head, lines: 2, heading: true }),
					lines > 0 && value && text(value, t, { size, lines, color: tile.title ? t.muted : t.ink })
				]
			);
		}
		case 'link': {
			const pic = tile.image;
			if (pic && h >= 200)
				return box({ ...base, flexDirection: 'column', backgroundColor: t.panel }, [
					image(pic, { width: w, height: h - 96 }),
					box({ flexDirection: 'column', padding: '14px 22px', gap: 2, height: 96 }, [
						text(tile.title, t, { size: 26, heading: true, weight: 600 }),
						text(tile.host, t, { size: 20, color: t.muted })
					])
				]);
			return box(
				{
					...base,
					backgroundColor: t.panel,
					padding: 24,
					flexDirection: 'column',
					justifyContent: 'space-between'
				},
				[
					tile.platform
						? {
								type: 'image',
								src: iconKey(tile.platform, t.ink),
								style: { width: 40, height: 40 }
							}
						: box({
								width: 40,
								height: 40,
								borderRadius: 12,
								backgroundColor: t.accent
							}),
					box({ flexDirection: 'column', gap: 2 }, [
						text(tile.title, t, {
							size: fit(tile.title, w - 48, small ? 3 : 2, small ? 24 : 34, 18),
							lines: small ? 3 : 2,
							heading: true,
							weight: 600
						}),
						text(tile.host, t, { size: 20, color: t.muted })
					])
				]
			);
		}
	}
}

function mark(part: Part, t: ShareTheme): OgNode {
	const { x, y, w, h } = part;
	const style = { position: 'absolute', left: x, top: y, width: w, height: h };
	switch (part.kind) {
		case 'rect':
			return box({
				...style,
				backgroundColor: part.fill,
				borderRadius: part.radius,
				opacity: part.opacity
			});
		case 'line':
			return {
				type: 'text',
				text: part.text,
				style: {
					...style,
					fontSize: part.size,
					color: part.color,
					fontWeight: part.bold ? (part.body ? 700 : t.headingWeight) : 400,
					lineClamp: 1,
					textOverflow: 'ellipsis',
					lineHeight: 1.2,
					textAlign: part.align,
					opacity: part.opacity,
					fontFamily: family(part.body ? t.body : t.heading)
				}
			};
		case 'icon':
			return { type: 'image', src: iconKey(part.platform, part.color), style };
		case 'art':
			return {
				type: 'image',
				src: `mini:${part.art}:${part.cid}:${Number(part.light)}`,
				style: {
					...style,
					objectFit: part.art === 'map' || part.art === 'wash' ? 'cover' : 'contain'
				}
			};
		case 'image': {
			const { x: px, y: py, zoom } = part.frame ?? { x: 500, y: 500, zoom: 100 };
			const width = (w * zoom) / 100,
				height = (h * zoom) / 100;
			return image(
				{ cid: part.cid },
				{
					...style,
					width,
					height,
					left: x + ((w - width) * px) / 1000,
					top: y + ((h - height) * py) / 1000,
					...(part.contain && { objectFit: 'contain' }),
					objectPosition: `${px / 10}% ${py / 10}%`
				}
			);
		}
	}
}

function miniature(
	content: ShareContent,
	grid: MiniGrid | MiniMedia | MiniRows,
	t: ShareTheme,
	natural: (cid: string) => number | undefined = () => undefined
): OgNode {
	const name = content.title ?? content.name;
	const bio = plain(content.title ? content.name : content.description);
	const identity = !!(name || bio || content.avatar);
	const media = 'cards' in grid;
	const rail =
		media &&
		(grid.layout === 'carousel' ||
			grid.layout === 'Filmstrip' ||
			(grid.layout === 'Grid' && grid.columns >= grid.cards.length && grid.cards.length >= 3));
	const bleed = media && grid.layout === 'Justified' && !grid.rounded;
	const layout = media
		? fitMedia(
				grid,
				rail ? 1120 : identity ? (bleed ? 766 : 724) : WIDTH - 72,
				rail ? 432 : bleed ? HEIGHT : 564,
				t.grid.radius,
				natural
			)
		: isRows(grid)
			? fitRows(grid, identity ? 540 : 680, 548, t.grid.radius, t, natural)
			: fitGrid(
					grid,
					identity ? 758 : WIDTH - 72,
					564,
					grid.phone ? t.grid.margin : t.grid.wide,
					t.grid.radius
				);
	const width = Math.min(524, WIDTH - layout.width - 128);
	const left = (WIDTH - width - layout.width - 48) / 2;
	const offset = identity
		? bleed
			? WIDTH - layout.width
			: left + width + 48
		: (WIDTH - layout.width) / 2;
	// Clip only the media viewport. Bento positions (and shadows outside its
	// cells) stay relative to the card itself.
	const viewport = (cells: OgNode[]) =>
		media
			? [
					box(
						{
							position: 'absolute',
							left: rail ? (WIDTH - layout.width) / 2 : offset,
							top: (HEIGHT - layout.height + (rail && identity ? 116 : 0)) / 2,
							width: layout.width,
							height: layout.height,
							overflow: 'hidden'
						},
						cells
					)
				]
			: cells;
	return box({ ...surface(t), position: 'relative' }, [
		rail &&
			identity &&
			box(
				{
					position: 'absolute',
					left: 48,
					top: 0,
					height: 155,
					width: 1104,
					alignItems: 'center',
					gap: 32
				},
				[
					content.avatar && avatar(content, t, 98, false),
					name &&
						text(name, t, {
							size: fit(name, 490, 1, 74, 40),
							heading: true,
							style: { maxWidth: 520 }
						}),
					bio && text(bio, t, { size: 27, lines: 2, style: { flexShrink: 1, maxWidth: 560 } })
				]
			),
		identity &&
			!rail &&
			box(
				{
					position: 'absolute',
					left,
					top: 0,
					width,
					height: HEIGHT,
					flexDirection: 'column',
					justifyContent: 'center',
					gap: 18
				},
				[
					content.avatar && avatar(content, { ...t, radius: 0 }, 162, false),
					name &&
						text(name, t, {
							size: fit(name, width, 2, media ? 80 : 68, 42),
							lines: 2,
							heading: true
						}),
					name &&
						t.grid.rule &&
						box({
							width: '100%',
							height: 5,
							borderBottom: `5px ${t.grid.rule} ${t.grid.rule === 'dashed' ? t.secondary : t.ink}`
						}),
					bio && text(bio, t, { size: 29, lines: 4 }),
					!bio && address(content, t, 26)
				]
			),
		...viewport(
			layout.cells.map((cell: FittedCell) => {
				const { x, y, w, h, radius, card } = cell;
				const parts = cell.parts ?? miniParts(card, w, h, t, layout.scale, radius, t.border);
				return box(
					{
						position: 'absolute',
						left: media ? x : offset + x,
						top: media ? y : (HEIGHT - layout.height) / 2 + y,
						width: w,
						height: h,
						overflow: 'hidden',
						borderRadius: radius,
						...(card.surface !== 'transparent' &&
							t.shadow && {
								boxShadow:
									t.shadow === 'block'
										? `${t.finish.shadowX}px 5px 0 ${t.finish.stroke}`
										: '0 6px 12px rgba(0,0,0,0.15)'
							})
					},
					[
						...parts.map((part) => mark(part, t)),
						card.surface !== 'transparent' &&
							t.border &&
							box({
								position: 'absolute',
								left: 0,
								top: 0,
								width: w,
								height: h,
								borderRadius: radius,
								opacity: t.finish.opacity,
								border: `${t.border}px solid ${t.finish.stroke}`
							})
					]
				);
			})
		)
	]);
}

function bento(content: ShareContent, t: ShareTheme): OgNode {
	if (content.grid) return miniature(content, content.grid, t);
	const unit = 170,
		gap = 18;
	const grid = 3 * unit + 2 * gap;
	const left = WIDTH - 56 - grid,
		top = (HEIGHT - grid) / 2;
	const name = content.title ?? content.name;
	const bio = plain(content.title ? content.name : content.description);
	const textWidth = left - 72 - 48;
	return box({ ...surface(t), position: 'relative' }, [
		box(
			{
				position: 'absolute',
				left: 72,
				top: 0,
				width: textWidth,
				height: HEIGHT,
				flexDirection: 'column',
				justifyContent: 'center',
				gap: 20
			},
			[
				avatar(content, t, 132, false),
				text(name, t, { size: fit(name, textWidth, 2, 76, 44), lines: 2, heading: true }),
				bio && text(bio, t, { size: 26, lines: 3, color: t.muted }),
				address(content, t, 22)
			]
		),
		...arrange(content.tiles).map(({ tile, slot: [c, r, w, h] }) =>
			box({ position: 'absolute', left: left + c * (unit + gap), top: top + r * (unit + gap) }, [
				tileNode(tile, t, w * unit + (w - 1) * gap, h * unit + (h - 1) * gap)
			])
		)
	]);
}

// --- Gallery --------------------------------------------------------------------------------

function gallery(content: ShareContent, t: ShareTheme): OgNode {
	const photos = content.photos.slice(0, 5);
	const cells: [number, number, number, number][] =
		photos.length >= 5
			? [
					[0, 0, 600, 630],
					[610, 0, 290, 310],
					[910, 0, 290, 310],
					[610, 320, 290, 310],
					[910, 320, 290, 310]
				]
			: photos.length === 4
				? [
						[0, 0, 640, 630],
						[650, 0, 550, 310],
						[650, 320, 270, 310],
						[930, 320, 270, 310]
					]
				: photos.length === 3
					? [
							[0, 0, 720, 630],
							[730, 0, 470, 310],
							[730, 320, 470, 310]
						]
					: [
							[0, 0, 595, 630],
							[605, 0, 595, 630]
						];
	const name = content.title ?? content.name;
	const plate = 560;
	return box({ ...surface(t), backgroundColor: t.paper, position: 'relative' }, [
		...photos.map((photo, i) => {
			const [x, y, w, h] = cells[i];
			return box({ position: 'absolute', left: x, top: y, width: w, height: h }, [
				image(photo, { width: w, height: h })
			]);
		}),
		box(
			{
				position: 'absolute',
				left: 40,
				bottom: 40,
				maxWidth: plate,
				backgroundColor: t.paper,
				padding: '22px 28px',
				gap: 20,
				alignItems: 'center',
				...frame(t, Math.min(t.radius, 28)),
				overflow: 'visible'
			},
			[
				content.avatar && !content.title && avatar(content, t, 76, false),
				box({ flexDirection: 'column', gap: 4, flexShrink: 1 }, [
					text(name, t, {
						size: fit(name, plate - 160, 1, 52, 34),
						lines: 2,
						heading: true
					}),
					content.title
						? text(content.name, t, { size: 22, color: t.muted, weight: 500 })
						: address(content, t, 22)
				])
			]
		)
	]);
}

// --- Cover ----------------------------------------------------------------------------------

function cover(content: ShareContent, t: ShareTheme): OgNode {
	const picture = content.article?.cover ?? content.hero ?? content.banner ?? content.photos[0]!;
	const title = content.title ?? content.name;
	const kicker = content.title ? content.name : content.address;
	const width = 1040;
	return box({ ...surface(t), position: 'relative' }, [
		image(picture, { position: 'absolute', left: 0, top: 0, width: WIDTH, height: HEIGHT }),
		box({
			position: 'absolute',
			left: 0,
			top: 0,
			width: WIDTH,
			height: HEIGHT,
			backgroundImage:
				'linear-gradient(180deg, rgba(0,0,0,0) 25%, rgba(0,0,0,0.35) 55%, rgba(0,0,0,0.82) 100%)'
		}),
		box(
			{
				position: 'absolute',
				left: 72,
				bottom: 64,
				width,
				flexDirection: 'column',
				gap: 14
			},
			[
				kicker &&
					box({ alignItems: 'center', gap: 16 }, [
						content.avatar && avatar(content, t, 56, false),
						text(kicker, t, { size: 28, color: '#ffffff', weight: 600 })
					]),
				text(title, t, {
					size: fit(title, width, 2, 92, 52),
					lines: 2,
					heading: true,
					color: '#ffffff'
				}),
				content.article?.date &&
					text(content.article.date, t, { size: 24, color: 'rgba(255,255,255,0.8)' })
			]
		)
	]);
}

// --- Editorial ------------------------------------------------------------------------------

function editorial(content: ShareContent, t: ShareTheme): OgNode {
	const title = content.title ?? content.name;
	const kicker = content.title ? content.name : (content.address ?? '');
	const description = plain(content.description);
	const width = 1040;
	return box({ ...surface(t), position: 'relative' }, [
		box(
			{
				position: 'absolute',
				left: 80,
				top: 72,
				width,
				height: HEIGHT - 144,
				flexDirection: 'column',
				justifyContent: 'space-between'
			},
			[
				box({ flexDirection: 'column', gap: 26 }, [
					box({ alignItems: 'center', gap: 14 }, [
						box({ width: 44, height: 6, borderRadius: 3, backgroundColor: t.accent }),
						kicker &&
							text(kicker, t, {
								size: 24,
								color: t.muted,
								weight: 600,
								style: { textTransform: 'uppercase', letterSpacing: 2.5 }
							})
					]),
					text(title, t, {
						// Room for three lines above the description and the byline.
						size: Math.min(fit(title, width, 3, 104, 52), description ? 84 : 104),
						lines: 3,
						heading: true
					}),
					description &&
						text(description, t, { size: 30, lines: 2, color: t.muted, style: { maxWidth: 920 } })
				]),
				box({ alignItems: 'center', gap: 18, borderTop: `2px solid ${t.faint}`, paddingTop: 26 }, [
					avatar(content, t, 54, false),
					text(content.title ? content.name : (content.address ?? content.name), t, {
						size: 26,
						weight: 600
					}),
					content.article?.date &&
						text(`· ${content.article.date}`, t, { size: 26, color: t.muted })
				])
			]
		)
	]);
}

// --- Links ----------------------------------------------------------------------------------

function links(content: ShareContent, t: ShareTheme): OgNode {
	const list = content.links.slice(0, 5);
	const name = content.title ?? content.name;
	const column = 470;
	const row = Math.min(86, (HEIGHT - 120 - (list.length - 1) * 16) / list.length);
	const pill = t.radius >= 44 ? row / 2 : Math.min(t.radius, row / 2);
	return box({ ...surface(t), position: 'relative' }, [
		box(
			{
				position: 'absolute',
				left: 80,
				top: 0,
				width: 520,
				height: HEIGHT,
				flexDirection: 'column',
				justifyContent: 'center',
				gap: 22
			},
			[
				avatar(content, t, 150, false),
				text(name, t, { size: fit(name, 520, 2, 80, 46), lines: 2, heading: true }),
				content.description &&
					text(plain(content.description), t, { size: 26, lines: 2, color: t.muted }),
				address(content, t, 22)
			]
		),
		box(
			{
				position: 'absolute',
				right: 72,
				top: 0,
				width: column,
				height: HEIGHT,
				flexDirection: 'column',
				justifyContent: 'center',
				gap: 16
			},
			list.map((link, i) =>
				box(
					{
						height: row,
						width: column,
						alignItems: 'center',
						gap: 18,
						padding: '0 26px',
						backgroundColor: i === 0 ? t.accent : t.panel,
						...frame(t, pill)
					},
					[
						link.platform
							? {
									type: 'image',
									src: iconKey(link.platform, i === 0 ? t.onAccent : t.ink),
									style: { width: 34, height: 34, flexShrink: 0 }
								}
							: null,
						text(link.title, t, {
							size: 28,
							weight: 600,
							color: i === 0 ? t.onAccent : t.ink,
							style: { flexShrink: 1 }
						})
					].filter(Boolean) as OgNode[]
				)
			)
		)
	]);
}

export function layoutNode(card: ShareCard, natural?: (cid: string) => number | undefined): OgNode {
	const { content, theme } = card;
	switch (card.layout) {
		case 'profile':
			return profile(content, theme);
		case 'bento':
			return bento(content, theme);
		case 'gallery':
			return content.media
				? miniature(content, content.media, theme, natural)
				: gallery(content, theme);
		case 'cover':
			return cover(content, theme);
		case 'split':
			return splitNode(content, content.split!, theme, natural ?? (() => undefined), {
				width: WIDTH,
				height: HEIGHT,
				box,
				mark,
				avatar,
				surface,
				family
			});
		case 'editorial':
			return content.rows?.kind === 'text'
				? miniature(content, content.rows, theme, natural)
				: editorial(content, theme);
		case 'links':
			return content.rows && content.rows.kind !== 'text'
				? miniature(content, content.rows, theme, natural)
				: links(content, theme);
	}
}

/** Every image a card draws: what the renderer has to load. */
export function cardImages(card: ShareCard): ImageRef[] {
	const refs = new Map<string, ImageRef>();
	const walk = (node: OgNode) => {
		if (node.type === 'image' && /^(avatar|blob):/.test(node.src)) {
			const [kind, cid] = node.src.split(':');
			refs.set(node.src, { cid, ...(kind === 'avatar' && { avatar: true }) });
		}
		if (node.type === 'container') node.children?.forEach(walk);
	};
	// Row breaks depend on the pictures themselves. Load the bounded window,
	// not whichever cells happen to fit before we know the aspect ratios.
	if (card.layout === 'gallery' && card.content.media) {
		const { avatar, media } = card.content;
		if (avatar) refs.set(imageKey(avatar), avatar);
		for (const item of media.cards)
			if ('image' in item && item.image) refs.set(imageKey(item.image), item.image);
	} else if (card.layout === 'links' && card.content.rows?.kind === 'links') {
		// A photo row's height is the picture's own. Load the bounded set (three at most)
		// up front, so the final layout never draws a picture that was not asked for.
		const { avatar, rows } = card.content;
		if (avatar) refs.set(imageKey(avatar), avatar);
		for (const item of rowCards(rows))
			if ('image' in item && item.image) refs.set(imageKey(item.image), item.image);
	} else walk(layoutNode(card));
	return [...refs.values()];
}

/** Only app-supplied illustrations and platform icons, never remote assets. */
export function cardGraphics(root: OgNode) {
	const found = new Set<string>();
	const walk = (node: OgNode) => {
		if (node.type === 'image' && /^(icon|mini):/.test(node.src)) found.add(node.src);
		if (node.type === 'container') node.children?.forEach(walk);
	};
	walk(root);
	return [...found];
}
