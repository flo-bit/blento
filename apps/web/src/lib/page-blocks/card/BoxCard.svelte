<script lang="ts">
	// A sized card outside a grid: Grid's card, without cells, dragging or resizing.
	import { Icon } from '@atmo-dev/kit';
	import { Ellipsis, X } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import BaseCard from '#lib/cards/_base/BaseCard/BaseCard.svelte';
	import type { Leaf as LeafView } from '#lib/page/types.ts';
	import Leaf from '#lib/page-editor/canvas/Leaf.svelte';
	import TextScale from '#lib/page-editor/canvas/TextScale.svelte';
	import { controlsFor } from '#lib/page-editor/canvas/controls.ts';
	import type { EditorState } from '#lib/page-editor/editor.svelte.ts';

	let {
		ed,
		node,
		leaf,
		touch,
		onkey
	}: {
		ed: EditorState;
		node: PageNode;
		leaf: LeafView;
		touch: boolean;
		onkey: (event: KeyboardEvent, node: PageNode) => void;
	} = $props();
	const selected = $derived(ed.selected === node.id);
	const controls = $derived(controlsFor(ed.typeOf(node), true));
	let view = $state<Leaf>();
	const handle =
		'absolute z-10 grid size-8 place-items-center rounded-full border border-base-300 bg-base-50 text-base-950 dark:border-base-700 dark:bg-base-900 dark:text-base-50';
	// As on grid cards and rows: a finger reaches further outwards than the 32px drawn.
	const reach = $derived(
		touch
			? "before:absolute before:-top-2 before:bottom-0 before:place-self-stretch before:content-[''] "
			: ''
	);
	export function edit(event?: KeyboardEvent) {
		return view?.edit(event);
	}
	function keys(event: KeyboardEvent) {
		if (event.target !== event.currentTarget || event.isComposing || event.defaultPrevented) return;
		if (!edit(event)) onkey(event, node);
	}
</script>

<div
	data-node={node.id}
	data-sticker-card={node.id}
	role="button"
	tabindex="0"
	aria-pressed={selected}
	aria-label={ed.nameOf(node)}
	class={[
		'group/card rounded-card outline-accent-600 dark:outline-accent-400 relative size-full outline-offset-2 select-none focus-visible:outline-2',
		!touch && 'hover:outline-accent-500/60 hover:outline-2',
		selected && 'outline-2'
	]}
	onclick={(event) => {
		event.stopPropagation();
		ed.select(node.id);
	}}
	onkeydown={keys}
>
	<BaseCard
		item={{ ...leaf.item, cardData: { ...leaf.item.cardData, label: undefined } }}
		style={leaf.style}
	>
		<Leaf bind:this={view} {ed} {node} {leaf} section={{ kind: 'grid' }} />
	</BaseCard>
	{#if selected}
		{#if !ed.contentOnly}
			<button
				type="button"
				data-remove
				aria-label="Delete {ed.nameOf(node)}"
				class={[
					handle,
					'-top-3 -left-3 cursor-pointer hover:text-red-500',
					reach && [reach, 'before:right-0 before:-left-2']
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.remove(node.id);
				}}
			>
				<Icon img={X} size={16} />
			</button>
			{#if controls.text}
				<TextScale {ed} {node} preview={(size) => view?.previewSize(size)} />
			{/if}
		{/if}
		{#if ed.cardFeed(node) || (controls.settings && !controls.image)}
			<button
				type="button"
				aria-label="Settings"
				data-settings-button
				aria-expanded={ed.settingsOpen}
				class={[
					handle,
					'-top-3 -right-3 cursor-pointer',
					reach && [reach, 'before:-right-2 before:left-0']
				]}
				onclick={(event) => {
					event.stopPropagation();
					ed.settingsOpen = !ed.settingsOpen;
				}}
			>
				<Icon img={Ellipsis} size={15} />
			</button>
		{/if}
	{/if}
</div>
