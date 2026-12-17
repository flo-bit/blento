import type { PageNode } from '@atmo-dev/kit/page';
import { readType, type TypeChoices } from './typography.ts';

export const MIN_GAP = -16;
export const MAX_GAP = 160;
export const textures = ['dots', 'grid', 'paper'] as const;
export const surfaces = ['plain', 'accent', 'wash', 'gradient', 'glow', 'dusk', 'solid'] as const;
function validGap(value: unknown): value is number {
	return (
		typeof value === 'number' && Number.isInteger(value) && value >= MIN_GAP && value <= MAX_GAP
	);
}
export function snapGap(pixels: number, overlap: boolean) {
	const step = overlap ? 4 : 8;
	return Math.max(overlap ? MIN_GAP : 0, Math.min(MAX_GAP, Math.round(pixels / step) * step));
}

// Keep outline names independent of node.label, which some readers display as a heading.
export interface SectionLook extends Omit<TypeChoices, 'buttonStyle'> {
	name?: string;
	hidden?: boolean;
	/** Enhance direct audio links. A missing or deleted image leaves the rows playable. */
	playAudio?: true;
	audioCover?: string;
	width?: 'narrow' | 'normal' | 'wide' | 'full';
	space?: 'flush' | 'compact' | 'airy';
	surface?: (typeof surfaces)[number];
	texture?: (typeof textures)[number];
	/** Explicit distance to the previous section in px. Negative only by opt-in. */
	gapBefore?: number;
	color?: string;
	corners?: 'square' | 'round';
}
function hints(node: { style?: unknown }): Record<string, unknown> {
	const value = (node.style as { section?: unknown } | undefined)?.section;
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}
export function sectionLook(node: { style?: unknown }): SectionLook {
	const fields = hints(node);
	const { name, hidden, width, space, surface, color, corners, texture, gapBefore } = fields;
	const look: SectionLook = {};
	if (typeof name === 'string' && name.trim()) look.name = name.slice(0, 80);
	if (hidden === true) look.hidden = true;
	if (fields.playAudio === true) {
		look.playAudio = true;
		if (typeof fields.audioCover === 'string' && /^[\w-]{1,128}$/.test(fields.audioCover))
			look.audioCover = fields.audioCover;
	}
	if (width === 'narrow' || width === 'normal' || width === 'wide' || width === 'full')
		look.width = width;
	if (space === 'flush' || space === 'compact' || space === 'airy') look.space = space;
	const fill = surfaces.find((item) => item === surface);
	if (fill) look.surface = fill;
	const pattern = textures.find((item) => item === texture);
	if (pattern) look.texture = pattern;
	if (validGap(gapBefore)) look.gapBefore = gapBefore;
	const { headingTracking, bodyLeading, textMeasure } = readType(fields);
	if (headingTracking) look.headingTracking = headingTracking;
	if (bodyLeading) look.bodyLeading = bodyLeading;
	if (textMeasure) look.textMeasure = textMeasure;
	if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) look.color = color;
	if (corners === 'square' || corners === 'round') look.corners = corners;
	return look;
}
export function publicLook(look: SectionLook): SectionLook | undefined {
	const frame = { ...look };
	delete frame.hidden;
	delete frame.name;
	return Object.keys(frame).length ? frame : undefined;
}
export function withSectionLook(node: PageNode, patch: SectionLook): PageNode {
	if (patch.gapBefore !== undefined && !validGap(patch.gapBefore)) return node;
	const section: Record<string, unknown> = { ...hints(node), ...patch };
	for (const key of Object.keys(section)) if (section[key] === undefined) delete section[key];
	const style = { ...node.style, section: Object.keys(section).length ? section : undefined };
	if (!style.section) delete style.section;
	const result: PageNode = { ...node, style };
	if (!Object.keys(style).length) delete result.style;
	return result;
}
