/**
 * `live` (spec §3.2) in a staged view: the type's browser read, after mount, only when the page
 * loaded nothing for the card. Never during SSR, never recorded.
 */
import { untrack } from 'svelte';
import type { PageNode, SourceReader } from '@atmo-dev/kit/page';
import type { PageViewHost } from '../context.ts';

export function useLive<T>(
	host: PageViewHost,
	read: (sources: SourceReader) => Promise<T | undefined>,
	skip: () => boolean,
	// Opt in when a mounted card can change its source without changing node identity.
	source?: () => string
): { readonly value: T | undefined; readonly ready: Promise<void>; readonly pending: boolean } {
	let value: T | undefined = $state();
	let pending = $state(true);
	let done: () => void = () => {};
	const ready = new Promise<void>((resolve) => (done = resolve));
	const key = $derived(source?.());
	$effect(() => {
		// Only source identity restarts a read. A look, label or layout edit must not.
		void key;
		let active = true;
		value = undefined;
		pending = true;
		async function load() {
			try {
				const sources = skip() ? undefined : host.liveSources?.();
				if (sources) {
					const result = await read(sources);
					if (active) value = result;
				}
			} catch {
				// No result, including when a source cannot be constructed.
			} finally {
				if (active) {
					pending = false;
					done();
				}
			}
		}
		void untrack(load);
		return () => {
			active = false;
		};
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
