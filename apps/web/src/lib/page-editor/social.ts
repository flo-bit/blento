import { toUri, type PageNode } from '@atmo-dev/kit/page';
import { detectPlatform, platformPatterns, platformsData } from '../page/platforms.ts';
import { isSocialGroup, SOCIAL_PRESET, type SocialGroup } from '../page/social.ts';
import { maxPastedLinks } from './paste-links.ts';

export const platformFor = (href: string) => detectPlatform(href) ?? 'link';

export function bigSocialSettings(href: string) {
	const platform = detectPlatform(href);
	return platform ? { href, platform, color: platformsData[platform].hex } : null;
}

/** Validate every destination before applying a single history entry. */
export function socialBatch(input: string): { error: string } | { links: SocialGroup['links'] } {
	const parts = input.trim().split(/\s+/);
	if (parts.length > maxPastedLinks)
		return { error: `Paste up to ${maxPastedLinks} links at once.` };
	const links = [];
	for (const part of parts) {
		const href = toUri(part);
		if (!href || part.includes('\\')) return { error: 'Enter a valid address for each icon.' };
		const url = new URL(href);
		if (url.username || url.password) return { error: 'Use links without a username or password.' };
		links.push({ href, platform: platformFor(href) });
	}
	return { links };
}

/** Single-line URL inputs would otherwise concatenate newline-separated destinations. */
export function pasteAddresses(event: ClipboardEvent & { currentTarget: HTMLInputElement }) {
	const raw = event.clipboardData?.getData('text/plain');
	if (!raw || !/[\r\n]/.test(raw)) return;
	event.preventDefault();
	const field = event.currentTarget;
	field.setRangeText(
		raw.trim().replace(/[\r\n]+/g, ' '),
		field.selectionStart ?? 0,
		field.selectionEnd ?? 0,
		'end'
	);
	field.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Reuse the group's and children's IDs, placement, styling and unknown fields. */
export function socialNode(base: PageNode, group: SocialGroup, taken: Set<string>): PageNode {
	const previous = isSocialGroup(base) ? base.children! : [];
	let index = 0;
	function fresh() {
		let id: string;
		do {
			id = `social-${++index}`;
		} while (taken.has(id));
		taken.add(id);
		return id;
	}
	const children = group.links.map(({ id, href, platform, title: caption }) => {
		const old = previous.find((link) => link.id === id);
		const original = old?.content?.$type === 'page.atmo.content#link' ? old.content : undefined;
		const presentation =
			old?.presentation?.$type === 'page.atmo.presentation#icon' ? old.presentation : undefined;
		// Reordering or changing alignment must not normalise an untouched imported URI,
		// add a title, or rewrite an unknown presentation. Image edits mutate this copy.
		if (
			old &&
			original &&
			original.uri === href &&
			(presentation?.platform ?? '') === platform &&
			original.title === caption
		)
			return { ...old, content: { ...original } };
		const uri = toUri(href);
		if (!uri) throw new Error('Enter a valid address for each icon.');
		const name = platform || platformFor(uri);
		const title = platformsData[name]?.title ?? 'Link';
		const automatic = platformsData[presentation?.platform ?? '']?.title ?? 'Link';
		const icon = { ...presentation, $type: 'page.atmo.presentation#icon' as const, platform: name };
		const link: PageNode = {
			...old,
			id: old?.id ?? fresh(),
			kind: 'leaf',
			content: {
				...original,
				$type: 'page.atmo.content#link',
				uri: uri as `${string}:${string}`,
				title:
					caption && caption !== automatic
						? caption
						: original?.uri === uri && presentation?.platform === name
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

/** The profile address a platform's icon starts from (instagram.com/), for a prefilled field. */
export function platformAddress(platform: string): string | undefined {
	const pattern = platformPatterns[platform];
	const host = pattern?.source.match(/^\(\?:([a-z0-9.\\-]+)/i)?.[1]?.replace(/\\/g, '');
	return host && platform !== 'mail' && Object.hasOwn(platformsData, platform)
		? `${host}/`
		: undefined;
}

/** A search for a platform by name (“instagram”, “Apple Podcasts”). */
export function platformQuery(text: string) {
	const query = text.trim().toLowerCase();
	if (!query) return;
	for (const [key, icon] of Object.entries(platformsData)) {
		if (key !== query && icon.title.toLowerCase() !== query) continue;
		const address = platformAddress(key);
		if (address) return { platform: key, title: icon.title, address };
	}
}
