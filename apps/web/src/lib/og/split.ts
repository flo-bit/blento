/** The opening Split sections as a link preview, in the page's own wide
 * arrangement. Only the tree: `layouts.ts` supplies its drawing helpers. */
import { miniParts, type Part } from '#lib/page/cards/miniature-parts.ts';
import {
	copyColors,
	fitSplit,
	isMasthead,
	panelFill,
	splitTones,
	type MiniSplit,
	type SplitBox
} from '#lib/page/miniature-split.ts';
import type { ShareContent } from './card.ts';
import type { OgNode } from './layouts.ts';
import type { ShareTheme } from './theme.ts';

type Style = Record<string, unknown>;
export interface SplitTools {
	width: number;
	height: number;
	box: (style: Style, children?: (OgNode | false | '' | 0 | undefined | null)[]) => OgNode;
	mark: (part: Part, t: ShareTheme) => OgNode;
	avatar: (content: ShareContent, t: ShareTheme, size: number, ring?: boolean) => OgNode;
	surface: (t: ShareTheme) => Style;
	family: (id: string) => string;
}

/** Thumbnail type: the page's proportions, with words a feed can still show. */
const PRINT = { title: 1.12, text: 1.42 };

export function splitNode(
	content: ShareContent,
	split: MiniSplit,
	t: ShareTheme,
	natural: (cid: string) => number | undefined,
	{ width: WIDTH, height: HEIGHT, box, mark, avatar, surface, family }: SplitTools
): OgNode {
	const name = content.title ?? content.name;
	const bio = content.title ? content.name : content.description;
	const masthead = isMasthead(split, name, bio, !!content.avatar);
	const head = masthead ? 0 : 132;
	const margin = 40;
	const layout = fitSplit(split, WIDTH - 2 * margin, HEIGHT - head - 2 * margin, {
		print: PRINT,
		cardRadius: t.grid.radius,
		natural
	});
	const tones = splitTones(t.accent, t.ink, t.onAccent, t.panel);
	const left = (WIDTH - layout.width) / 2;
	const top = head + (HEIGHT - head - layout.height) / 2 - (head ? margin / 4 : 0);
	const words = (value: string, size: number, lines: number, style: Style): OgNode => ({
		type: 'text',
		text: value,
		style: { fontSize: size, lineClamp: lines, textOverflow: 'ellipsis', ...style }
	});
	const draw = (item: SplitBox): OgNode => {
		const at = { position: 'absolute', left: left + item.x, top: top + item.y };
		if (item.kind === 'panel')
			return box({
				...at,
				width: item.w,
				height: item.h,
				borderRadius: item.radius,
				backgroundColor: panelFill(item.fill, tones),
				opacity: item.opacity
			});
		if (item.kind === 'media') {
			const { w, h, radius, card, framed } = item;
			return box(
				{
					...at,
					width: w,
					height: h,
					overflow: 'hidden',
					borderRadius: radius,
					...(framed &&
						t.shadow && {
							boxShadow:
								t.shadow === 'block'
									? `${t.finish.shadowX}px 5px 0 ${t.finish.stroke}`
									: '0 6px 12px rgba(0,0,0,0.15)'
						})
				},
				[
					...miniParts(card, w, h, t, layout.scale, radius, framed ? t.border : 0).map((part) =>
						mark(part, t)
					),
					framed &&
						!!t.border &&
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
		}
		const { copy, title, text, pills, button, gap } = item;
		const { text: ink, button: fill, onButton: on } = copyColors(item.ink, tones);
		const flex = { left: 'flex-start', center: 'center', right: 'flex-end' }[copy.align];
		return box(
			{
				...at,
				top: top + item.band.y,
				width: item.w,
				height: item.band.h,
				flexDirection: 'column',
				gap,
				alignItems: flex,
				justifyContent: { start: 'flex-start', center: 'center', end: 'flex-end' }[copy.place]
			},
			[
				copy.title &&
					words(copy.title, title.size, Math.max(1, title.lines), {
						maxWidth: title.width,
						color: ink,
						fontFamily: family(t.heading),
						fontWeight: 700,
						lineHeight: 1.09,
						letterSpacing: -title.size * 0.043,
						textAlign: copy.align
					}),
				copy.text &&
					words(copy.text, text.size, text.lines, {
						maxWidth: text.width,
						color: ink,
						opacity: 0.88,
						fontFamily: family(t.body),
						lineHeight: 1.5,
						textAlign: copy.align
					}),
				pills.length > 0 &&
					box(
						{ width: item.w, gap: button * 0.65, marginTop: button * 0.4, justifyContent: flex },
						pills.map(({ label, w }, i) =>
							box(
								{
									width: w,
									height: button * 2.94,
									alignItems: 'center',
									justifyContent: 'center',
									overflow: 'hidden',
									borderRadius: 999,
									...(i
										? { border: `${Math.max(1.5, button / 10)}px solid ${ink}` }
										: { backgroundColor: fill })
								},
								[
									words(label, button, 1, {
										maxWidth: w - button * 1.6,
										color: i ? ink : on,
										fontFamily: family(t.body),
										fontWeight: 600,
										lineHeight: 1.3
									})
								]
							)
						)
					)
			]
		);
	};
	return box({ ...surface(t), position: 'relative' }, [
		!!head &&
			box(
				{
					position: 'absolute',
					left: 48,
					top: 0,
					height: 148,
					width: WIDTH - 96,
					alignItems: 'center',
					gap: 28
				},
				[
					content.avatar && avatar(content, t, 92, false),
					!!name &&
						words(name, Math.max(40, Math.min(68, 880 / Math.max(8, name.length))), 1, {
							color: t.ink,
							fontFamily: family(t.heading),
							fontWeight: t.headingWeight,
							lineHeight: 1.08,
							maxWidth: 520,
							...(t.casing && { textTransform: t.casing }),
							...(t.italic && { fontStyle: 'italic' })
						}),
					(bio || content.address) &&
						words(bio || content.address!, 26, 2, {
							color: t.muted,
							fontFamily: family(t.body),
							lineHeight: 1.32,
							flexShrink: 1,
							maxWidth: 560
						})
				]
			),
		box(
			{
				position: 'absolute',
				left: 0,
				top: 0,
				width: WIDTH,
				height: HEIGHT,
				overflow: 'hidden'
			},
			layout.boxes.map(draw)
		)
	]);
}
