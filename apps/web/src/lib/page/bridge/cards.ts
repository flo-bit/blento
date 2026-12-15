/**
 * Every card type as a `CardType` drawn through the legacy `Item` bridge (spec §6.2, step 4a).
 *
 * Ported types (step 4c, `cards/views.ts`) take their view from `lib/page`; their `data` is a
 * `CardData`. The page itself still draws them through `CardView` from the leaf, so stored pages
 * stay byte-identical until `PageData` carries nodes (step 5a).
 *
 * One type per card kind (`kinds.ts`): it matches the nodes `readNode` reads as that kind, edits
 * them through the kind's `parts`, and draws the `Leaf` `readNode` builds, with the app's existing
 * card components (`view`, passed in: `lib/page` imports nothing of the app). Step 4c moves the
 * types off `Item` one by one; each then gets its own `load`, view and deps snapshot.
 *
 * Nodes `readNode` reads as their stored fallback, or not at all, match no type: the registry
 * gives `{ type: null, level: 'cell' }` and the page shows the fallback (spec §2.4).
 *
 * The types are built per render: what a node is read as depends on the page's pending tasks
 * (`todo`, an image still to upload shows as that image).
 */
import type { AnyCardType, CardViewProps, NodePatch, PageNode } from '@atmo-dev/kit/page';
import type { Component } from 'svelte';
import type { Leaf } from '../types.ts';
import { readNode, type AnyNode, type ItemContext } from './item.ts';
import { CARD_KINDS, type CardKind } from './kinds.ts';
import { LAZY_VIEWS } from '../cards/views.ts';

type Data = Record<string, unknown>;

/** What a bridged view gets as `data`: the leaf `readNode` built for the node. */
export type BridgeData = Leaf;

export interface BridgeEnv extends ItemContext {
	/** The view that draws a bridged leaf with the app's card components. */
	view: () => Promise<{ default: Component<CardViewProps<BridgeData>> }>;
	/** Name and icon of a card type, from the app's card definitions. */
	meta?: (cardType: string) => { name?: string; icon?: string } | undefined;
}

export interface Bridge {
	types: AnyCardType[];
	/**
	 * The leaf of a node, as `readNode` reads it: for a bridged type its card, for a node no type
	 * matches its stored fallback. Null when there is nothing to show.
	 */
	leaf(node: PageNode): Leaf | null;
}

/** Kinds that are no card type: content shown through its stored fallback. */
const NOT_TYPES = new Set(['fallback']);

const plain = (value: unknown) => JSON.parse(JSON.stringify(value ?? {})) as Data;

export function bridgeCards(env: BridgeEnv): Bridge {
	const ctx: ItemContext = {
		did: env.did,
		lookThemes: env.lookThemes,
		todo: env.todo,
		platformHex: env.platformHex,
		detectPlatform: env.detectPlatform
	};
	const read = new WeakMap<object, ReturnType<typeof readNode>>();
	const readOnce = (node: PageNode) => {
		if (!read.has(node)) read.set(node, readNode(node as unknown as AnyNode, ctx));
		return read.get(node)!;
	};

	const type = (kind: CardKind): AnyCardType => {
		const meta = env.meta?.(kind.cardType);
		return {
			type: kind.kind,
			level: kind.level,
			match: (node) => readOnce(node)?.kind === kind.kind,
			// Off `Item` (step 4c): the staged view of its legacy card type; else the bridge. The two
			// take different `data`: a staged view a `CardData`, a bridged one the `Leaf`. A caller of
			// `view` builds `CardData` as `cards/CardView.svelte` does; nothing calls `view` yet.
			view: (LAZY_VIEWS[kind.cardType] as unknown as BridgeEnv['view'] | undefined) ?? env.view,
			read(node) {
				const leaf = readOnce(node)?.leaf;
				const data = { ...plain(leaf?.item.cardData), ...plain(kind.read?.(node as never)) };
				for (const key of Object.keys(data)) if (data[key] === undefined) delete data[key];
				return data;
			},
			write(settings, { did, page, node }): NodePatch | { error: string } {
				if (!kind.parts) return {};
				const todo: ItemContext['todo'] = [];
				const parts = kind.parts(plain(settings), { did, page, node, todo });
				if (typeof parts === 'string') return { error: parts };
				return { ...parts, ...(todo.length ? { tasks: todo } : {}) } as NodePatch;
			},
			meta: {
				name: kind.panel?.name ?? meta?.name ?? kind.kind,
				icon: meta?.icon ?? ''
			}
		};
	};

	return {
		types: [...CARD_KINDS.values()].filter((kind) => !NOT_TYPES.has(kind.kind)).map(type),
		leaf: (node) => readOnce(node)?.leaf ?? null
	};
}
