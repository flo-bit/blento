import type { PageNode } from '@atmo-dev/kit/page';

// Keep outline names independent of node.label, which some readers display as a heading.
export interface SectionLook {
	name?: string;
	hidden?: boolean;
	width?: 'narrow' | 'normal' | 'wide' | 'full';
	space?: 'flush' | 'compact' | 'airy';
	surface?: 'plain' | 'accent' | 'wash' | 'gradient' | 'solid';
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
	const { name, hidden, width, space, surface, color, corners } = hints(node);
	const look: SectionLook = {};
	if (typeof name === 'string' && name.trim()) look.name = name.slice(0, 80);
	if (hidden === true) look.hidden = true;
	if (width === 'narrow' || width === 'normal' || width === 'wide' || width === 'full')
		look.width = width;
	if (space === 'flush' || space === 'compact' || space === 'airy') look.space = space;
	if (
		surface === 'plain' ||
		surface === 'accent' ||
		surface === 'wash' ||
		surface === 'gradient' ||
		surface === 'solid'
	)
		look.surface = surface;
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
	const section: Record<string, unknown> = { ...hints(node), ...patch };
	for (const key of Object.keys(section)) if (section[key] === undefined) delete section[key];
	const style = { ...node.style, section: Object.keys(section).length ? section : undefined };
	if (!style.section) delete style.section;
	const result: PageNode = { ...node, style };
	if (!Object.keys(style).length) delete result.style;
	return result;
}
