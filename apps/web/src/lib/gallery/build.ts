/**
 * One card of the gallery as the published page reads it: the stored node the editor writes for
 * these settings, Look, colour and size, read back with the renderer's own `readNode`.
 */
import type { PageNode } from '@atmo-dev/kit/page';
import { writeColor } from '@atmo-dev/kit/page-editor/core';
import { previewTheme } from '#lib/atmo/theme.ts';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import type { ItemContext } from '#lib/page/bridge/item.ts';
import { CARD_KINDS } from '#lib/page/bridge/kinds.ts';
import { LOADED_KEYS } from '#lib/page/cards/views.ts';
import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
import type { Leaf } from '#lib/page/types.ts';
import { newPet } from '#lib/page-editor/atmochi.ts';
import { socialNode } from '#lib/page-editor/social.ts';
import { newTile } from '#lib/page-editor/webtile.ts';
import { withLook } from '#lib/page/look.ts';
import { presetTheme, STEPS, type PresetId } from '@atmo-dev/kit/page-theme';
import type { Entry, Size } from './catalog.ts';
import type { Example } from './examples.ts';

export const SCOPE = "[data-atmo-site='gallery']";

export interface Variant {
	size: Size;
	look: string;
	/** `base`, `accent`, `transparent` or the card's own default. */
	color?: string;
	phone: boolean;
}

const CONTENT = new Set(['social-icons', 'webtile', 'atmochiPet']);

function stored(entry: Entry, example: Example, did: string, todo: ItemContext['todo']): PageNode {
	const id = 'card';
	if (entry.id === 'social-icons') {
		const href = String(example.settings.href ?? 'https://bsky.app/profile/flo-bit.dev');
		return socialNode(
			{ id, kind: 'container' } as PageNode,
			{
				links: [href, 'https://github.com/flo-bit', 'https://instagram.com/atmo'].map((link) => ({
					href: link,
					platform: detectPlatform(link) ?? 'link'
				})) as never,
				align: 'center',
				verticalAlign: 'center'
			},
			new Set([id])
		);
	}
	if (entry.id === 'webtile') {
		const made = newTile(example.settings, id, undefined);
		if (!('error' in made)) return made.node;
	}
	if (entry.id === 'atmochiPet') return newPet(did, '', id, undefined).node;
	const parts = CARD_KINDS.get(entry.cardType)?.parts?.(structuredClone(example.settings), {
		did,
		page: '',
		node: id,
		todo
	});
	if (!parts || typeof parts === 'string') throw new Error(parts || `No kind ${entry.cardType}`);
	return { id, kind: 'leaf', ...parts } as PageNode;
}

/** The leaf and the page data for one variant, or the fixture's item for a type with no kind. */
export function variantLeaf(
	entry: Entry,
	example: Example,
	variant: Variant,
	did: string
): Leaf | null {
	const todo: ItemContext['todo'] = [];
	const { w, h } = variant.size;
	const narrow = { x: 0, y: 0, width: Math.min(8, w * 2), height: h * 2 };
	let node: PageNode;
	try {
		node = stored(entry, example, did, todo);
	} catch {
		if (CONTENT.has(entry.id)) return null;
		return legacyLeaf(entry, example, variant);
	}
	node = withLook(
		node,
		entry.id === 'social-icons' ? 'social-icons' : entry.cardType,
		variant.look === 'auto' ? undefined : variant.look
	);
	if (variant.color) writeColor(node as never, variant.color);
	else if (example.color || entry.element.type.defaultColor)
		writeColor(node as never, example.color ?? entry.element.type.defaultColor);
	node.placement = {
		$type: 'page.atmo.placement#gridCell',
		default: narrow,
		wide: { x: 0, y: 0, width: w, height: h }
	} as PageNode['placement'];
	const bridge = bridgeCards({
		did,
		todo,
		platformHex: (key) => platformsData[key]?.hex,
		detectPlatform,
		view: () => import('#lib/atmo/view/Bridged.svelte')
	});
	return bridge.leaf(node);
}

/** Types still drawn by a legacy component without a v3 kind: their item, as the fixture has it. */
function legacyLeaf(entry: Entry, example: Example, variant: Variant): Leaf {
	const { w, h } = variant.size;
	const cardData = { ...example.settings, ...(variant.look !== 'auto' && { look: variant.look }) };
	return {
		type: 'leaf',
		id: 'card',
		item: {
			id: 'card',
			cardType: entry.cardType,
			cardData,
			color: variant.color ?? example.color,
			x: 0,
			y: 0,
			w,
			h,
			mobileX: 0,
			mobileY: 0,
			mobileW: Math.min(8, w * 2),
			mobileH: h * 2
		},
		body: { kind: 'card' },
		span: { narrow: [Math.min(8, w * 2), h * 2], wide: [w, h] }
	} as Leaf;
}

/** `additionalData` holding the saved result where the view looks for it. */
export function savedData(leaf: Leaf, example: Example, did: string): Record<string, unknown> {
	if (example.saved === undefined) return {};
	const { cardType, cardData, id } = leaf.item;
	const key = LOADED_KEYS[cardType]?.(cardData, did, id);
	return { [cardType]: key === undefined ? example.saved : { [key]: example.saved } };
}

export interface ThemeChoice {
	preset: PresetId;
	scheme: 'light' | 'dark';
	accent: string;
	base: string;
}

/** The theme as a page with these choices would store it, scoped to the gallery. */
export function galleryTheme(choice: ThemeChoice) {
	const site = presetTheme(choice.preset, {
		accent: choice.accent as never,
		base: choice.base as never,
		scheme: choice.scheme
	});
	const theme = previewTheme(site, choice.preset, SCOPE);
	const tailwind = STEPS.map(
		(step) =>
			`--color-base-${step}: var(--base-${step}); --color-accent-${step}: var(--accent-${step});`
	).join('');
	return { ...theme, css: `${theme.css}\n${SCOPE} {${tailwind}}` };
}
