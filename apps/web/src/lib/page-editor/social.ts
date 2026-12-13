import { toUri, type PageNode } from '@atmo-dev/kit/page';
import { detectPlatform, platformsData } from '../page/platforms.ts';
import { isSocialGroup, SOCIAL_PRESET, type SocialGroup } from '../page/social.ts';

export const platformFor = (href: string) => detectPlatform(href) ?? 'link';

/** Reuse the group's and children's IDs, placement, styling and unknown fields. */
export function socialNode(base: PageNode, group: SocialGroup, taken: Set<string>): PageNode {
	const previous = isSocialGroup(base) ? base.children! : [base];
	let index = 0;
	function fresh() {
		let id: string;
		do {
			id = `social-${++index}`;
		} while (taken.has(id));
		taken.add(id);
		return id;
	}
	const children = group.links.map(({ id, href, platform }) => {
		const uri = toUri(href);
		if (!uri) throw new Error('Enter a valid address for each icon.');
		const old = previous.find((link) => link.id === id);
		const original = old?.content?.$type === 'page.atmo.content#link' ? old.content : undefined;
		const presentation =
			old?.presentation?.$type === 'page.atmo.presentation#icon' ? old.presentation : undefined;
		const name = platform || platformFor(uri);
		const title = platformsData[name]?.title ?? 'Link';
		const icon = { ...presentation, $type: 'page.atmo.presentation#icon' as const, platform: name };
		if (presentation && presentation.platform !== name) delete icon.color;
		const link: PageNode = {
			...(old && old !== base ? old : {}),
			id: old && old !== base ? old.id : fresh(),
			kind: 'leaf',
			content: {
				...original,
				$type: 'page.atmo.content#link',
				uri: uri as `${string}:${string}`,
				title:
					original?.uri === uri && presentation?.platform === name
						? (original.title ?? title)
						: title
			},
			presentation: icon
		};
		return link;
	});
	if (!children.length) throw new Error('Add at least one link.');
	const node: PageNode = {
		...base,
		kind: 'container',
		preset: SOCIAL_PRESET,
		layout: {
			...(base.layout?.$type === 'page.atmo.layout#flow' ? base.layout : {}),
			$type: 'page.atmo.layout#flow',
			direction: 'horizontal',
			wrap: true,
			align: 'center'
		},
		style: { ...base.style, align: group.align, verticalAlign: group.verticalAlign },
		children
	};
	delete node.content;
	delete node.presentation;
	return node;
}
