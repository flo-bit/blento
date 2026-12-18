<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Plus, Replace } from '@sketchyicons/svelte';
	import RowCard from '#lib/page-editor/canvas/RowCard.svelte';
	import type { EditorProps } from '../types.ts';
	import Adjust from '../adjust.svelte';
	import BoxCard from './BoxCard.svelte';
	import View from './View.svelte';
	import { appearance, MAX_HEIGHT, MIN_HEIGHT } from './model.ts';

	let { ed, section, leaves, kind, options, touch, onkey }: EditorProps = $props();
	let cards = $state<Record<string, BoxCard | RowCard>>({});
	export function editText(id: string, event?: KeyboardEvent) {
		return cards[id]?.edit(event);
	}
	const nodes = $derived(section.children ?? []);
	const items = $derived(nodes.flatMap((node) => leaves.get(node.id) ?? []));
	// Never hide what another app stored here, even when this build cannot draw it.
	const unread = $derived(nodes.filter((node) => !leaves.get(node.id)));
	const only = $derived(nodes.length === 1 ? nodes[0] : undefined);
	const look = $derived(appearance(options));
	let height = $state(0);
	let draft = $state<number>();
</script>

<div class="solo-edit">
	<div bind:clientHeight={height}>
		<View
			{items}
			{kind}
			id={section.id}
			isMobile={ed.arrangement === 'default'}
			options={draft === undefined ? options : { ...options, height: undefined, heightPx: draft }}
		>
			{#snippet card(leaf, box)}
				{@const node = nodes.find((child) => child.id === leaf.id)}
				{#if node}
					{#key `${node.id}:${box}`}
						{#if box}
							<BoxCard bind:this={cards[node.id]} {ed} {node} {leaf} {touch} {onkey} />
						{:else}
							<RowCard bind:this={cards[node.id]} {ed} {node} {leaf} {touch} {onkey} />
						{/if}
					{/key}
				{/if}
			{/snippet}
		</View>
		{#each unread as node (node.id)}
			<RowCard {ed} {node} leaf={null} {touch} {onkey} />
		{/each}
	</div>
	{#if !nodes.length}
		<button
			type="button"
			class="border-base-400/80 text-base-600 hover:border-accent-600 hover:text-accent-700 hover:bg-accent-500/5 dark:border-base-600 dark:text-base-400 dark:hover:border-accent-400 dark:hover:text-accent-300 focus-visible:outline-accent-500 flex min-h-24 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed text-sm font-medium transition-colors"
			onclick={(event) => {
				event.stopPropagation();
				ed.pickCard?.(section);
			}}
		>
			<Icon img={Plus} size={17} />Choose content
		</button>
	{:else if only}
		{#if ed.selected === only.id}
			<button
				type="button"
				class="card-action absolute -right-3 -bottom-3 z-10"
				title="Replace item"
				aria-label="Replace item"
				onclick={(event) => {
					event.stopPropagation();
					ed.pickCard?.(section);
				}}
			>
				<Icon img={Replace} size={15} />
			</button>
		{/if}
		<!-- Touch has no hover: keep the page quiet until the card is picked. -->
		{#if !touch || ed.selected === only.id}<div class="height">
				<Adjust
					vertical
					label="Height"
					unit="px"
					min={MIN_HEIGHT}
					max={MAX_HEIGHT}
					stops={[240, 320, 480, 640]}
					value={draft ?? look.custom ?? Math.max(MIN_HEIGHT, Math.round(height))}
					measure={() => {
						const start = look.custom ?? height;
						return (delta) => start + delta / ed.zoom;
					}}
					preview={(value) => (draft = value)}
					commit={(heightPx) => ed.setBlock(section, { height: undefined, heightPx }, 'height')}
				/>
			</div>{/if}
	{/if}
</div>

<style>
	.solo-edit {
		position: relative;
	}
	/* A short card's handles sit where the section's width grips are. */
	.solo-edit:has(:global([data-node][aria-pressed='true'])) {
		z-index: 11;
	}
	.height {
		position: absolute;
		/* Clear of the centered "New section" button below. */
		left: 25%;
		bottom: 0;
	}
	.solo-edit:hover .height :global(.adjust) {
		opacity: 1;
	}
</style>
