import type { PageNode } from '@atmo-dev/kit/page';

// A portable horizontal flow of ordinary links. Other renderers can follow the
// links even if they don't know our preset for treating them as one grid card.
export const SOCIAL_PRESET = 'social-icons';
export type SocialLink = { id?: string; href: string; platform: string; image?: unknown };
export type SocialGroup = {
	links: SocialLink[];
	align: 'start' | 'center' | 'end';
	verticalAlign: 'top' | 'center' | 'bottom';
};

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
