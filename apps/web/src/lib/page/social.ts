import type { PageNode } from '@atmo-dev/kit/page';

// A portable horizontal flow of ordinary links. Other renderers can follow the
// links even if they don't know our preset for treating them as one grid card.
export const SOCIAL_PRESET = 'social-icons';
export type SocialLink = {
	id?: string;
	href: string;
	platform: string;
	image?: unknown;
	title?: string;
	color?: string;
	/** The stored visibility hint, kept for share images. The page does not read it. */
	hidden?: true;
};

// A group and a single tile share the legacy card type, but not a Look vocabulary.
export function lookKey(node: PageNode, cardType: string | undefined) {
	return isSocialGroup(node) ? SOCIAL_PRESET : cardType;
}
export type SocialGroup = {
	links: SocialLink[];
	look?: string;
	align: 'start' | 'center' | 'end';
	verticalAlign: 'top' | 'center' | 'bottom';
};

export function iconHex(color: unknown) {
	const { r, g, b } = (color ?? {}) as Record<string, number>;
	const channels = [r, g, b];
	return channels.every((c) => Number.isInteger(c) && c >= 0 && c <= 255)
		? channels.map((c) => c.toString(16).padStart(2, '0')).join('')
		: undefined;
}
function icon(node: PageNode) {
	return (
		node.content?.$type === 'page.atmo.content#link' &&
		typeof node.content.uri === 'string' &&
		node.presentation?.$type === 'page.atmo.presentation#icon'
	);
}
export function isSocialGroup(node: PageNode): boolean {
	return (
		node.kind === 'container' &&
		node.preset === SOCIAL_PRESET &&
		!node.generatedChildren &&
		Array.isArray(node.children) &&
		node.children.length > 0 &&
		node.children.every(icon)
	);
}
export function readSocial(
	node: PageNode,
	pending?: (id: string) => string | undefined
): SocialGroup {
	const { align, verticalAlign } = node.style ?? {};
	return {
		links: (isSocialGroup(node) ? node.children! : [node]).map((link) => ({
			id: link.id,
			...((link.style as { section?: { hidden?: unknown } } | undefined)?.section?.hidden ===
				true && {
				hidden: true as const
			}),
			...(link.content?.$type === 'page.atmo.content#link' &&
				link.content.title && { title: link.content.title }),
			...(link.presentation?.$type === 'page.atmo.presentation#icon' &&
				link.presentation.color && { color: iconHex(link.presentation.color) }),
			href: String((link.content as { uri?: string })?.uri ?? ''),
			platform: String((link.presentation as { platform?: string })?.platform ?? ''),
			image:
				(link.content?.$type === 'page.atmo.content#link' ? link.content.icon?.image : undefined) ??
				pending?.(link.id)
		})),
		align: align === 'start' ? 'start' : align === 'end' ? 'end' : 'center',
		verticalAlign:
			verticalAlign === 'top' ? 'top' : verticalAlign === 'bottom' ? 'bottom' : 'center'
	};
}
