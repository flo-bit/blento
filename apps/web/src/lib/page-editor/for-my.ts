import { writeColor, type CoreCardType } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { CARD_KINDS } from '../page/bridge/kinds.ts';
import { FOR_MY_COLLECTION } from '../page/cards/for-my/activity.ts';

const AT_URI = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/;
// for-my record keys are TIDs.
const TID = /^[2-7a-j][2-7a-z]{12}$/;
export const DID = /^did:[a-z]+:[a-zA-Z0-9._:%-]{1,2048}$/;
const CLUTTER = /^@|[?#].*$|\/+$/g;
const AT = /^at:\/\//;
const WEB = /^https?:\/\/[^/]+/;

/**
 * What was pasted in an activity card's field: an account (handle or DID, alone, in an AT URI or a
 * profile link) and an activity's record key, either of which may be missing. App links carry the
 * DID (Kimbia: `/{did}/activity/{rkey}`, Treeline: `/activity/{did}/{rkey}`).
 */
export function parseActivityInput(value: string): { account?: string; rkey?: string } {
	const text = value.trim().replace(CLUTTER, '');
	if (!text) return {};
	if (AT.test(text)) {
		const [account, collection, rkey] = text.replace(AT, '').split('/');
		return {
			account,
			rkey: collection === FOR_MY_COLLECTION && TID.test(rkey ?? '') ? rkey : undefined
		};
	}
	if (WEB.test(text)) {
		const path = text.replace(WEB, '').split('/').filter(Boolean);
		const profile = path.indexOf('profile');
		const last = path.at(-1);
		return {
			account:
				path.find((part) => DID.test(part)) ?? (profile >= 0 ? path[profile + 1] : undefined),
			rkey: last && TID.test(last) ? last : undefined
		};
	}
	return TID.test(text) ? { rkey: text } : { account: text };
}
const obj = (value: unknown): Record<string, unknown> =>
	value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

function parts(
	cardType: 'forMyActivity' | 'forMyWeek',
	settings: Record<string, unknown>,
	ctx: { did: string; page: string; node: string }
) {
	return CARD_KINDS.get(cardType)!.parts!(structuredClone(settings), {
		...ctx,
		todo: []
	}) as Partial<
		Pick<
			PageNode,
			'kind' | 'preset' | 'content' | 'fallback' | 'inputs' | 'generatedChildren' | 'layout'
		>
	>;
}

/**
 * One `space.for-my.activity` record: the newest of the owner or of `repo` (`latestRecord`), or
 * the one picked (`uri`, a record reference, any account's), such as a race.
 */
export const forMyActivity: CoreCardType = {
	type: 'forMyActivity',
	cardType: 'forMyActivity',
	level: 'content',
	priority: 50,
	meta: { name: 'Activity', icon: '' },
	size: {
		default: { width: 8, height: 8 },
		wide: { default: { width: 4, height: 4 }, min: { width: 2, height: 2 } }
	},
	match(node) {
		const content = obj(node.content);
		if (content.$type !== 'page.atmo.content#recordRef') return false;
		const context = obj(content.context);
		if (content.context)
			return (
				context.$type === 'page.atmo.source#latestRecord' &&
				context.collection === FOR_MY_COLLECTION
			);
		return (
			AT_URI.exec(typeof content.uri === 'string' ? content.uri : '')?.[2] === FOR_MY_COLLECTION
		);
	},
	read(node) {
		const content = obj(node.content);
		const repo = obj(content.context).repo;
		if (typeof content.uri === 'string') return { uri: content.uri };
		return typeof repo === 'string' ? { repo } : {};
	},
	write: (settings, ctx) => parts('forMyActivity', settings, ctx),
	create: { blank: () => ({}) }
};

/** Totals of the last 7 days of the owner or of `repo`, from their last 100 activities. */
export const forMyWeek: CoreCardType = {
	type: 'forMyWeek',
	cardType: 'forMyWeek',
	level: 'content',
	priority: 50,
	meta: { name: 'Last 7 days', icon: '' },
	size: {
		default: { width: 8, height: 5 },
		wide: { default: { width: 4, height: 3 }, min: { width: 2, height: 2 } }
	},
	match(node) {
		const generated = obj(node.generatedChildren);
		if (!node.generatedChildren || generated.maxItems !== undefined) return false;
		const input = (Array.isArray(node.inputs) ? node.inputs : []).find(
			(entry) => obj(entry).name === generated.input
		);
		const source = obj(obj(input).source);
		return (
			source.$type === 'page.atmo.source#repoRecords' &&
			source.collection === FOR_MY_COLLECTION &&
			obj(generated.binding).$type === 'page.atmo.binding#records'
		);
	},
	read(node) {
		const name = obj(node.generatedChildren).input;
		const input = (Array.isArray(node.inputs) ? node.inputs : []).find(
			(entry) => obj(entry).name === name
		);
		const repo = obj(obj(input).source).repo;
		return typeof repo === 'string' ? { repo } : {};
	},
	write: (settings, ctx) => parts('forMyWeek', settings, ctx),
	create: { blank: () => ({}) }
};

// Kit's newCardNode only constructs members of its own card pack.
export function newForMy(
	type: CoreCardType,
	settings: Record<string, unknown>,
	did: string,
	page: string,
	id: string,
	placement: PageNode['placement']
) {
	const cardType = type === forMyWeek ? 'forMyWeek' : 'forMyActivity';
	const node: PageNode = {
		id,
		kind: 'leaf',
		...parts(cardType, settings, { did, page, node: id }),
		...(placement && { placement })
	};
	const label = typeof settings.label === 'string' ? settings.label.trim() : '';
	if (label) node.label = label.slice(0, 300);
	if (type.defaultColor) writeColor(node, type.defaultColor);
	return { node, tasks: [] };
}
