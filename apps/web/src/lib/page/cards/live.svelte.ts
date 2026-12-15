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
): { readonly value: T | undefined; readonly ready: Promise<void>; readonly pending: boolean } {
	let value: T | undefined = $state();
	let pending = $state(true);
	let done: () => void = () => {};
	const ready = new Promise<void>((resolve) => (done = resolve));
	onMount(async () => {
		try {
			const sources = skip() ? undefined : host.liveSources?.();
			if (sources) value = await read(sources);
		} catch {
			// No result, including when a source cannot be constructed.
		} finally {
			pending = false;
			done();
		}
	});
	return {
		get pending() {
			return pending;
		},
		get value() {
			return value;
		},
		ready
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
