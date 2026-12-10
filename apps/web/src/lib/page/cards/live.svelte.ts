/**
 * `live` (spec §3.2) in a staged view: the type's browser read, after mount, only when the page
 * loaded nothing for the card. Never during SSR, never recorded.
 */
import { onMount } from 'svelte';
import type { PageNode, SourceReader } from '@atmo-dev/kit/page';
import type { PageViewHost } from '../context.ts';

export function useLive<T>(
	host: PageViewHost,
	read: (sources: SourceReader) => Promise<T | undefined>,
	skip: () => boolean
): { readonly value: T | undefined } {
	let value: T | undefined = $state();
	onMount(() => {
		if (skip()) return;
		const sources = host.liveSources?.();
		if (!sources) return;
		read(sources).then(
			(result) => (value = result),
			() => {}
		);
	});
	return {
		get value() {
			return value;
		}
	};
}

/** A node stand-in for a `load` called from a view that has only its settings (step 4c). */
export type NodeOf = (settings: Record<string, unknown>) => PageNode;

import { CARD_KINDS } from '../bridge/kinds.ts';

/** The node a card's settings stand for (its kind's `parts`), for a `live` read in the browser. */
export function nodeFor(kind: string, settings: Record<string, unknown>, did: string): PageNode {
	const parts = CARD_KINDS.get(kind)?.parts?.(structuredClone(settings), {
		did,
		page: '',
		node: 'live',
		todo: []
	});
	return { id: 'live', kind: 'leaf', ...(typeof parts === 'object' ? parts : {}) } as PageNode;
}
