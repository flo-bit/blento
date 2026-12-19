import { writeColor, type CoreCardType } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { CARD_KINDS } from '../page/bridge/kinds.ts';

const kind = CARD_KINDS.get('pinnedPost')!;
const BSKY = 'https://public.api.bsky.app';
const DID = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2048}$/;
const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function parts(
	settings: Record<string, unknown>,
	ctx: { did: string; page: string; node: string }
) {
	return kind.parts!(settings, { ...ctx, todo: [] }) as Pick<
		PageNode,
		'content' | 'inputs' | 'fallback'
	>;
}

/** The profile the node reads: the owner's (`undefined`), a DID, or null when it is no pin card. */
function actorOf(node: PageNode): string | undefined | null {
	const content = obj(node.content);
	if (content.$type !== 'page.atmo.content#view' || node.generatedChildren) return null;
	const input = (Array.isArray(node.inputs) ? node.inputs : []).find(
		(entry) => obj(entry).name === content.input
	);
	const source = obj(obj(input).source);
	if (
		source.$type !== 'page.atmo.source#query' ||
		source.method !== 'app.bsky.actor.getProfile' ||
		String(obj(source.target).uri ?? '').replace(/\/$/, '') !== BSKY
	)
		return null;
	const actor = obj(source.params).actor;
	if (obj(actor).$type === 'page.atmo.source#ownerDid') return undefined;
	return typeof actor === 'string' && DID.test(actor) ? actor : null;
}

// Kit's newCardNode only constructs members of its own card pack.
export function newPinned(
	settings: Record<string, unknown>,
	did: string,
	page: string,
	id: string,
	placement: PageNode['placement']
) {
	const node: PageNode = {
		id,
		kind: 'leaf',
		...parts(settings, { did, page, node: id }),
		...(placement && { placement })
	};
	const label = typeof settings.label === 'string' ? settings.label.trim() : '';
	if (label) node.label = label.slice(0, 300);
	writeColor(node, pinnedPost.defaultColor);
	return { node, tasks: [] };
}

/**
 * The post an account has pinned on Bluesky, whichever it is when the page is read: a
 * `page.atmo.content#view` of the account's profile (`app.bsky.actor.getProfile`). Nothing of the
 * post is stored, so a repin shows without an edit and other apps show the profile link.
 * `did`: another account than the page owner's.
 */
export const pinnedPost: CoreCardType = {
	type: 'pinnedPost',
	cardType: 'pinnedPost',
	level: 'content',
	priority: 50,
	meta: { name: 'Pinned post', icon: '' },
	size: {
		default: { width: 8, height: 8 },
		wide: { default: { width: 4, height: 4 }, min: { width: 4, height: 2 } }
	},
	match: (node) => actorOf(node) !== null,
	read(node) {
		const actor = actorOf(node);
		return actor ? { did: actor } : {};
	},
	write: (settings, ctx) => parts(settings, ctx),
	create: { blank: () => ({}) }
};
