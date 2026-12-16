import { isPresetId, paletteName, findFont, RADII, SURFACES } from '@atmo-dev/kit/page-theme';
import type { PageNode } from '@atmo-dev/kit/page';
import { isSticker } from './stickers.ts';
import { isSectionPhoto } from './section-photo.ts';
import { readType } from './typography.ts';
import { readHeader } from './header.ts';
import { blockOptions, isBlock } from './blocks.ts';
import { publicLook, sectionLook } from './section-look.ts';

// A layout link is a recipe, not an export with a blacklist. Rebuild every object
// on *both* sides. No original keys, ids, free-form strings or content subtrees.
type Data = Record<string, unknown>;
const obj = (v: unknown): Data =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {};
function choice<T extends string>(value: unknown, ...choices: T[]) {
	return choices.find((item) => item === value);
}
function int(value: unknown, min: number, max: number, fallback: number): number;
function int(value: unknown, min: number, max: number): number | undefined;
function int(value: unknown, min: number, max: number, fallback?: number) {
	return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
		? value
		: fallback;
}
const maxLength = 8000;
function box(input: unknown) {
	const c = obj(input);
	const width = int(c.width, 1, 8, 4);
	return {
		x: int(c.x, 0, 8 - width, 0),
		y: int(c.y, 0, 256, 0),
		width,
		height: int(c.height, 1, 16, 2)
	};
}
function slot(input: unknown) {
	const v = obj(input);
	return {
		heading: v.heading === true || undefined,
		color: paletteName(v.color) ?? choice(v.color, 'accent', 'base', 'transparent'),
		align: choice(v.align, 'start', 'center', 'end', 'left', 'right'),
		size: choice(
			v.size,
			'xs',
			'sm',
			'md',
			'lg',
			'xl',
			'2xl',
			'3xl',
			'4xl',
			'5xl',
			'6xl',
			'7xl',
			'8xl',
			'9xl'
		),
		...(v.small && v.wide ? { small: box(v.small), wide: box(v.wide) } : {})
	};
}
function options(input: unknown) {
	const v = obj(input);
	return Object.fromEntries(
		Object.entries({
			layout: choice(
				v.layout,
				'Grid',
				'Masonry',
				'Justified',
				'Filmstrip',
				'Slideshow',
				'blog',
				'avatars',
				'scraps',
				'badges',
				'notes',
				'postcards',
				'classic',
				'list',
				'journal'
			),
			speed: choice(v.speed, 'Slow', 'Steady', 'Fast'),
			ink: choice(v.ink, 'dark', 'light'),
			overlay: v.overlay === undefined ? undefined : int(v.overlay, 0, 100, 55),
			dots: typeof v.dots === 'boolean' ? v.dots : choice(v.dots, 'number', 'dot'),
			...Object.fromEntries(
				[
					'arrows',
					'right',
					'captions',
					'zoom',
					'tilt',
					'outline',
					'accent',
					'mark',
					'expanded',
					'random'
				]
					.filter((key) => typeof v[key] === 'boolean')
					.map((key) => [key, v[key]])
			),
			columns: v.columns === undefined ? undefined : int(v.columns, 1, 6, 3),
			gapPx: int(v.gapPx, 0, 40),
			stripHeight: int(v.stripHeight, 100, 440),
			frameHeight: int(v.frameHeight, 65, 150),
			photoWidth: int(v.photoWidth, 28, 68),
			gap: choice(v.gap, 'None', 'Small', 'Medium', 'Large'),
			size: choice(v.size, 'Small', 'Medium', 'Large', 'small', 'medium', 'large'),
			rounded: typeof v.rounded === 'boolean' ? v.rounded : undefined,
			shape: choice(v.shape, 'Square', 'Portrait', 'Landscape', 'square', 'portrait', 'landscape'),
			tone: choice(v.tone, 'clear', 'accent', 'gradient'),
			position: v.position === undefined ? undefined : int(v.position, 0, 8, 4),
			phonePosition: int(v.phonePosition, 0, 8),
			height: choice(v.height, 'regular', 'compact', 'tall', 'viewport'),
			heightPx: int(v.heightPx, 120, 1600),
			frame: choice(v.frame, 'clear', 'bleed'),
			side: choice(v.side, 'left', 'right'),
			order: choice(v.order, 'text', 'photo'),
			proportion: choice(v.proportion, 'half', 'small', 'large'),
			ratio: choice(v.ratio, 'landscape', 'portrait', 'square', 'wide'),
			paper:
				typeof v.paper === 'string' && /^(clear|#[\da-f]{6})$/i.test(v.paper) ? v.paper : undefined,
			font: choice(v.font, 'serif', 'default'),
			align: choice(v.align, 'start', 'end', 'center', 'left', 'right'),
			pattern: choice(v.pattern, 'dots', 'wave', 'stars', 'space', 'line')
		}).filter(([, value]) => value !== undefined)
	);
}
function part(input: unknown) {
	const value = obj(input);
	const kind = isBlock(value.kind) ? value.kind : choice(value.kind, 'text', 'links', 'grid');
	if (!kind) return [];
	const look = sectionLook({ style: { section: value.frame } });
	// Gifts contain empty rows, never playback behavior or a donor's cover ID.
	delete look.playAudio;
	delete look.audioCover;
	const frame = publicLook(look);
	const cards =
		Array.isArray(value.cards) && (kind === 'grid' || kind === 'links' || kind === 'carousel')
			? value.cards.slice(0, 40).map(slot)
			: undefined;
	return [{ kind, frame, options: options(value.options), cards }];
}
function design(input: unknown) {
	const value = obj(input);
	const font = (v: unknown) => {
		const face = findFont(obj(v).family);
		return face && { family: face.family, generic: face.generic };
	};
	return Object.fromEntries(
		Object.entries({
			...readType(value),
			bodyFont: font(value.bodyFont),
			headingFont: font(value.headingFont),
			cardRadius: choice(value.cardRadius, ...RADII),
			buttonRadius: choice(value.buttonRadius, ...RADII),
			surface: choice(value.surface, ...SURFACES)
		}).filter(([, v]) => v !== undefined)
	);
}
function clean(input: unknown) {
	const v = obj(input);
	if (v.version !== 1 || !Array.isArray(v.parts) || v.parts.length > 24) return;
	const parts = v.parts.flatMap(part);
	if (!parts.length || parts.length !== v.parts.length) return;
	return {
		version: 1,
		profile: choice(v.profile, 'top', 'side'),
		header: readHeader(v),
		preset: isPresetId(v.preset) ? v.preset : undefined,
		design: design(v.design),
		accent: paletteName(v.accent),
		base: paletteName(v.base),
		scheme: choice(v.scheme, 'light', 'dark', 'auto'),
		parts
	};
}
export function layoutCode(sections: readonly PageNode[], theme: unknown) {
	const style = obj(theme);
	const profile = sections.find((node) => node.content?.$type === 'page.atmo.content#profile');
	const parts = sections.flatMap((node) => {
		const look = sectionLook(node);
		if (look.hidden || node === profile || isSticker(node) || isSectionPhoto(node)) return [];
		const kind =
			node.layout?.$type === 'page.atmo.layout#grid'
				? 'grid'
				: isBlock(node.preset)
					? node.preset
					: node.generatedChildren || node.kind === 'leaf'
						? 'text'
						: 'links';
		const children = Array.isArray(node.children) ? node.children : [];
		return [
			{
				kind,
				frame: look,
				options: blockOptions(node),
				cards: children.map((child) => {
					const style = obj(child.style),
						placement = obj(child.placement);
					return {
						heading: child.presentation?.$type === 'page.atmo.presentation#heading',
						color: obj(style.color).name ?? style.surface,
						align: style.align,
						size: style.textSize,
						small: placement.default,
						wide: placement.wide ?? placement.default
					};
				})
			}
		];
	});
	if (
		parts.some(
			(p) =>
				p.cards.length > 40 && (p.kind === 'links' || p.kind === 'grid' || p.kind === 'carousel')
		)
	)
		return;
	const recipe = clean({
		version: 1,
		profile: profile ? (obj(profile.presentation).position === 'side' ? 'side' : 'top') : undefined,
		preset: style.preset,
		header: style.header,
		design: style,
		accent: obj(style.accent).name,
		base: obj(style.base).name,
		scheme: style.scheme,
		parts
	});
	if (!recipe) return;
	// The schema above is ASCII only. URL fragments aren't sent in HTTP requests.
	const code = btoa(JSON.stringify(recipe))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');
	return code.length <= maxLength ? code : undefined;
}
export function readLayout(code: string) {
	if (!code || code.length > maxLength || !/^[a-zA-Z0-9_-]+$/.test(code)) return;
	try {
		return clean(JSON.parse(atob(code.replaceAll('-', '+').replaceAll('_', '/'))));
	} catch {
		return;
	}
}
