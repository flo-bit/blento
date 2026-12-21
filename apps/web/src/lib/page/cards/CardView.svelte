<script lang="ts">
	import type { Component } from 'svelte';
	import type { CardSection } from '../sections.ts';
	import type { Item, Leaf } from '../types.ts';
	import { getPageHost } from '../context.ts';
	import { LOADED_KEYS, VIEWS } from './views.ts';

	// One card's inside: its staged view (step 4c), or the app's legacy component for a type that
	// is still bridged. The markup is the legacy `Card`'s, so a page renders the same bytes.
	let {
		item,
		media,
		editing = false,
		section,
		legacy
	}: {
		item: Item;
		media?: Leaf['media'];
		editing?: boolean;
		section: CardSection;
		/** The app's component for a bridged card type (Blento: `CardDefinitionsByType`). */
		legacy: (cardType: string) => Component<{ item: Item; isEditing?: boolean }> | undefined;
	} = $props();

	const host = getPageHost();
	type AnyView = Component<Record<string, unknown>>;
	const staged: AnyView | undefined = $derived(
		VIEWS[item.cardType] as unknown as AnyView | undefined
	);
	const View: AnyView | undefined = $derived(
		staged ?? (legacy(item.cardType) as AnyView | undefined)
	);
	const viewProps: Record<string, unknown> = $derived(
		staged !== undefined
			? {
					section,
					node: { id: item.id, kind: 'leaf' },
					data: {
						settings: item.cardData,
						color: item.color,
						media,
						loaded: LOADED_KEYS[item.cardType]
							? host.loaded?.(
									item.cardType,
									LOADED_KEYS[item.cardType](item.cardData, host.did, item.id)
								)
							: undefined
					},
					live: undefined,
					editing
				}
			: { isEditing: editing, item, section }
	);
</script>

{#if View}
	<svelte:boundary>
		<View {...viewProps} />
		{#snippet failed()}
			<div class="grid h-full place-items-center p-4 text-center text-sm opacity-75">
				Card unavailable
			</div>
		{/snippet}
	</svelte:boundary>
{:else}
	<div class="grid h-full place-items-center p-4 text-center text-sm wrap-anywhere opacity-75">
		{#if host.canEdit?.()}Unsupported card type: {item.cardType}{:else}Card unavailable{/if}
	</div>
{/if}
